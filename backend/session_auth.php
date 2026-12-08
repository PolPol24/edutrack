<?php
declare(strict_types=1);

require_once __DIR__ . '/database.php';
require_once __DIR__ . '/http.php';

const ATLAS_SESSION = 'edutrack_rebuild_session';
const ATLAS_SESSION_COOKIE_LIFETIME = 315360000; // 10 years (persistent across browser/mobile restarts)

const ATLAS_ACCOUNT_SELECT = "SELECT u.user_id, u.full_name, u.email, u.role, u.password_hash, u.must_change_password, u.password_version,
    a.request_status, a.revision_reasons, p.program_name AS enrolled_program,
    CONCAT(p.program_code, '-', s.year_level, s.section_letter) AS enrolled_section,
    (
        EXISTS (
            SELECT 1 FROM student_course_results result
            JOIN course_programs cp ON cp.course_id = result.course_id AND cp.program_id = u.program_id
            JOIN academic_terms rt ON rt.term_id = result.term_id
            JOIN academic_settings settings ON settings.settings_id = 1
            WHERE result.student_user_id = u.user_id AND result.result_status IN ('failed', 'incomplete', 'dropped')
                AND (settings.academic_year_start IS NULL OR settings.semester IS NULL
                    OR (rt.academic_year_start, rt.semester) <= (settings.academic_year_start, settings.semester))
                AND NOT EXISTS (
                    SELECT 1 FROM student_course_results completed JOIN academic_terms ct ON ct.term_id = completed.term_id
                    WHERE completed.student_user_id = u.user_id AND completed.course_id = result.course_id
                        AND completed.result_status = 'passed'
                        AND (settings.academic_year_start IS NULL OR settings.semester IS NULL
                            OR (ct.academic_year_start, ct.semester) <= (settings.academic_year_start, settings.semester))
                )
        )
        OR EXISTS (
            SELECT 1 FROM enrollment_dropped_courses dropped
            JOIN course_programs cp ON cp.course_id = dropped.course_id AND cp.program_id = u.program_id
            JOIN academic_terms dt ON dt.term_id = dropped.term_id
            JOIN academic_settings settings ON settings.settings_id = 1
            WHERE dropped.student_user_id = u.user_id
                AND (settings.academic_year_start IS NULL OR settings.semester IS NULL
                    OR (dt.academic_year_start, dt.semester) <= (settings.academic_year_start, settings.semester))
                AND NOT EXISTS (
                    SELECT 1 FROM student_course_results completed JOIN academic_terms ct ON ct.term_id = completed.term_id
                    WHERE completed.student_user_id = u.user_id AND completed.course_id = dropped.course_id
                        AND completed.result_status = 'passed'
                        AND (settings.academic_year_start IS NULL OR settings.semester IS NULL
                            OR (ct.academic_year_start, ct.semester) <= (settings.academic_year_start, settings.semester))
                )
        )
    ) AS is_irregular
    FROM users u LEFT JOIN student_applications a ON a.created_user_id = u.user_id
    LEFT JOIN programs p ON p.program_id = u.program_id
    LEFT JOIN student_sections ss ON ss.student_user_id = u.user_id
    LEFT JOIN sections s ON s.section_id = ss.section_id AND s.program_id = u.program_id AND s.year_level = u.year_level AND s.is_active = TRUE";

function start_atlas_session(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    ini_set('session.use_strict_mode', '1');
    ini_set('session.gc_probability', '0');
    $sessionDirectory = __DIR__ . '/.sessions';
    if (!is_dir($sessionDirectory) && !mkdir($sessionDirectory, 0700) && !is_dir($sessionDirectory)) {
        throw new RuntimeException('The Atlas session directory is unavailable.');
    }
    session_save_path($sessionDirectory);
    session_name(ATLAS_SESSION);
    session_set_cookie_params([
        'lifetime' => ATLAS_SESSION_COOKIE_LIFETIME,
        'path' => '/',
        'httponly' => true,
        'secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
        'samesite' => 'Lax',
    ]);
    if (!session_start()) {
        throw new RuntimeException('The Atlas session could not start.');
    }
}

function end_atlas_session(): void
{
    $_SESSION = [];
    session_destroy();
    setcookie(session_name(), '', [
        'expires' => time() - 3600,
        'path' => '/',
        'httponly' => true,
        'secure' => session_get_cookie_params()['secure'],
        'samesite' => 'Lax',
    ]);
}

function atlas_session_account(): ?array
{
    if (!isset($_COOKIE[ATLAS_SESSION])) {
        return null;
    }
    start_atlas_session();
    $userId = (int)($_SESSION['user_id'] ?? 0);
    if ($userId < 1) {
        end_atlas_session();
        return null;
    }
    $query = rebuild_database()->prepare(ATLAS_ACCOUNT_SELECT . " WHERE u.user_id = ? AND u.account_status = 'active'");
    $query->execute([$userId]);
    $account = $query->fetch();
    if (!$account || (int)$account['password_version'] !== (int)($_SESSION['password_version'] ?? 0)) {
        end_atlas_session();
        return null;
    }
    return $account;
}

function require_atlas_role(string|array $role, bool $allowApplicant = false): array
{
    $account = atlas_session_account();
    if (!$account) {
        throw new RequestFailure(401, 'Please sign in to continue.');
    }
    session_write_close();
    if (!in_array($account['role'], (array)$role, true) || (bool)$account['must_change_password'] ||
        (!$allowApplicant && $account['role'] === 'student' && !in_array($account['request_status'], [null, 'approved'], true))) {
        throw new RequestFailure(403, 'You do not have access to this page.');
    }
    return $account;
}

function set_atlas_viewer(array $account): void
{
    session_regenerate_id(true);
    $_SESSION = [
        'user_id' => (int)$account['user_id'],
        'password_version' => (int)$account['password_version'],
    ];
}

function public_viewer(array $account): array
{
    return [
        'id' => (int)$account['user_id'],
        'name' => $account['full_name'],
        'role' => $account['role'],
        'mustChangePassword' => (bool)$account['must_change_password'],
        'applicationStatus' => $account['request_status'],
        'enrolledProgram' => $account['enrolled_program'],
        'enrolledSection' => $account['enrolled_section'],
        'isIrregular' => (bool)$account['is_irregular'],
        'revisionReasons' => $account['request_status'] === 'revision_required'
            ? json_decode($account['revision_reasons'] ?? '[]', true, flags: JSON_THROW_ON_ERROR) : [],
    ];
}

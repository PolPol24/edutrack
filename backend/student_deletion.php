<?php
declare(strict_types=1);

require_once __DIR__ . '/application_uploads.php';
require_once __DIR__ . '/face_recognition.php';
require_once __DIR__ . '/otp.php';

/**
 * Permanently removes a student and all associated database records, including
 * enrollments, grades, attendance, face templates, submitted documents, and
 * email verification / OTP records.
 *
 * Caller must hold an active transaction. Returns cleanup metadata (disk paths
 * and CompreFace subject) to remove after committing the transaction.
 */
function permanently_delete_student(PDO $pdo, int $studentId): array
{
    $userStmt = $pdo->prepare(
        "SELECT user_id, full_name, email, student_number, role
         FROM users
         WHERE user_id = ? AND role = 'student'
         FOR UPDATE"
    );
    $userStmt->execute([$studentId]);
    $user = $userStmt->fetch();
    if (!$user) {
        throw new RequestFailure(404, 'This registered student could not be found.');
    }

    $appStmt = $pdo->prepare(
        'SELECT request_id, email FROM student_applications WHERE created_user_id = ? FOR UPDATE'
    );
    $appStmt->execute([$studentId]);
    $applications = $appStmt->fetchAll();
    $applicationIds = array_map(static fn(array $row): int => (int)$row['request_id'], $applications);

    $emails = [$user['email']];
    foreach ($applications as $app) {
        if (!empty($app['email'])) {
            $emails[] = $app['email'];
        }
    }
    $emails = array_values(array_unique(array_filter(array_map(
        static fn(string $email): string => strtolower(trim($email)),
        $emails
    ))));

    $storedFileNames = [];
    if ($applicationIds) {
        $appPlaceholders = implode(',', array_fill(0, count($applicationIds), '?'));
        $fileStmt = $pdo->prepare(
            "SELECT storage_name FROM student_application_files WHERE request_id IN ({$appPlaceholders}) FOR UPDATE"
        );
        $fileStmt->execute($applicationIds);
        $storedFileNames = $fileStmt->fetchAll(PDO::FETCH_COLUMN);
    }

    $faceStmt = $pdo->prepare(
        'SELECT compreface_subject FROM compreface_student_faces WHERE student_user_id = ? FOR UPDATE'
    );
    $faceStmt->execute([$studentId]);
    $comprefaceSubject = $faceStmt->fetchColumn() ?: null;

    // 1. Attendance & face recognition records
    $pdo->prepare(
        'DELETE al FROM attendance_audit_logs al
         JOIN attendance_records ar ON ar.attendance_id = al.attendance_id
         WHERE ar.student_user_id = ?'
    )->execute([$studentId]);
    $pdo->prepare('DELETE FROM attendance_audit_logs WHERE actor_user_id = ?')->execute([$studentId]);
    $pdo->prepare('DELETE FROM attendance_records WHERE student_user_id = ?')->execute([$studentId]);
    $pdo->prepare('DELETE FROM compreface_student_faces WHERE student_user_id = ?')->execute([$studentId]);

    // 2. Enrollments, dropped courses, grades, sections, and enrollment audits
    $pdo->prepare('DELETE FROM enrollment_dropped_courses WHERE student_user_id = ?')->execute([$studentId]);
    $pdo->prepare('DELETE FROM enrollments WHERE student_user_id = ?')->execute([$studentId]);
    $pdo->prepare('DELETE FROM enrollment_submissions WHERE student_user_id = ?')->execute([$studentId]);
    $pdo->prepare('DELETE FROM enrollment_previews WHERE student_user_id = ?')->execute([$studentId]);
    $pdo->prepare('DELETE FROM student_course_results WHERE student_user_id = ? OR recorded_by_user_id = ?')
        ->execute([$studentId, $studentId]);
    $pdo->prepare('DELETE FROM enrollment_audit WHERE student_user_id = ? OR actor_user_id = ?')
        ->execute([$studentId, $studentId]);
    $pdo->prepare('DELETE FROM student_sections WHERE student_user_id = ?')->execute([$studentId]);

    // 3. Notifications
    $pdo->prepare('DELETE FROM student_notifications WHERE user_id = ?')->execute([$studentId]);

    // 4. Email verification, OTPs, OTP audit logs, and OTP rate limits
    $tables = $pdo->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN);
    if (in_array('otp_audit_logs', $tables, true)) {
        $conditions = ['user_id = ?'];
        $params = [$studentId];
        if ($applicationIds) {
            $appPlaceholders = implode(',', array_fill(0, count($applicationIds), '?'));
            $conditions[] = "application_id IN ({$appPlaceholders})";
            array_push($params, ...$applicationIds);
        }
        if ($emails) {
            $emailPlaceholders = implode(',', array_fill(0, count($emails), '?'));
            $conditions[] = "LOWER(target_email) IN ({$emailPlaceholders})";
            array_push($params, ...$emails);
        }
        $pdo->prepare('DELETE FROM otp_audit_logs WHERE ' . implode(' OR ', $conditions))->execute($params);
    }
    if (in_array('email_otps', $tables, true)) {
        $conditions = ['user_id = ?'];
        $params = [$studentId];
        if ($emails) {
            $emailPlaceholders = implode(',', array_fill(0, count($emails), '?'));
            $conditions[] = "LOWER(target_email) IN ({$emailPlaceholders})";
            array_push($params, ...$emails);
        }
        $pdo->prepare('DELETE FROM email_otps WHERE ' . implode(' OR ', $conditions))->execute($params);
    }
    if (in_array('otp_rate_limits', $tables, true)) {
        $hashes = [otp_rate_limit_subject_hash(OTP_PURPOSE_PASSWORD_RESET, 'user:' . $studentId)];
        foreach ($emails as $email) {
            $hashes[] = otp_rate_limit_subject_hash(OTP_PURPOSE_APPLICATION, $email);
            $hashes[] = otp_rate_limit_subject_hash(OTP_PURPOSE_PASSWORD_RESET, 'id:' . $email);
        }
        if (!empty($user['student_number'])) {
            $hashes[] = otp_rate_limit_subject_hash(OTP_PURPOSE_PASSWORD_RESET, 'id:' . strtolower((string)$user['student_number']));
        }
        $hashes = array_values(array_unique($hashes));
        $hashPlaceholders = implode(',', array_fill(0, count($hashes), '?'));
        $pdo->prepare("DELETE FROM otp_rate_limits WHERE subject_hash IN ({$hashPlaceholders})")->execute($hashes);
    }

    // 5. Profile edit requests, submitted documents, and applications
    if ($applicationIds) {
        $appPlaceholders = implode(',', array_fill(0, count($applicationIds), '?'));
        $pdo->prepare("DELETE FROM profile_edit_requests WHERE application_id IN ({$appPlaceholders})")->execute($applicationIds);
        $pdo->prepare("DELETE FROM student_application_files WHERE request_id IN ({$appPlaceholders})")->execute($applicationIds);
        $pdo->prepare("DELETE FROM student_applications WHERE request_id IN ({$appPlaceholders})")->execute($applicationIds);
    }

    // 6. User account
    $pdo->prepare("DELETE FROM users WHERE user_id = ? AND role = 'student'")->execute([$studentId]);

    return [
        'stored_files' => $storedFileNames,
        'compreface_subject' => $comprefaceSubject,
    ];
}

/**
 * Removes stored document files from disk and best-effort removes the CompreFace
 * subject after the database transaction has committed.
 */
function finalize_student_deletion_cleanup(array $cleanup): void
{
    foreach ($cleanup['stored_files'] ?? [] as $storedName) {
        if (!is_string($storedName) || !preg_match('/^[a-f0-9]{32}\.(pdf|jpg|png)$/D', $storedName)) {
            continue;
        }
        foreach ([application_upload_directory(), legacy_application_upload_directory()] as $dir) {
            $path = $dir . '/' . $storedName;
            if (is_file($path) && !@unlink($path)) {
                error_log('Could not delete dropped student file: ' . $storedName);
            }
        }
    }

    if (!empty($cleanup['compreface_subject'])) {
        $configPath = __DIR__ . '/attendance_local_config.php';
        if (is_file($configPath)) {
            $localConfig = require $configPath;
            if (is_array($localConfig)) {
                try {
                    (new CompreFaceRecognition($localConfig))->remove((string)$cleanup['compreface_subject']);
                } catch (Throwable $error) {
                    error_log('Could not remove CompreFace subject during student deletion: ' . $error->getMessage());
                }
            }
        }
    }
}

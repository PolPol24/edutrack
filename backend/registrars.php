<?php
declare(strict_types=1);

require_once __DIR__ . '/http.php';

function validate_registrar_full_name(mixed $raw): string
{
    if (!is_string($raw)) {
        throw new RequestFailure(422, 'Enter the registrar’s full name.');
    }
    $name = trim(preg_replace('/\s+/', ' ', $raw) ?? '');
    if (
        $name === '' ||
        !mb_check_encoding($name, 'UTF-8') ||
        mb_strlen($name, 'UTF-8') > 160 ||
        !preg_match('/^[\p{L}\p{M} .\x27’\-]+$/uD', $name)
    ) {
        throw new RequestFailure(422, 'Enter a valid full name using alphabetical characters only (up to 160 characters).');
    }
    return $name;
}

function validate_registrar_email(mixed $raw): string
{
    if (!is_string($raw)) {
        throw new RequestFailure(422, 'Enter a valid email address.');
    }
    $email = strtolower(trim($raw));
    if ($email === '' || strlen($email) > 254 || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        throw new RequestFailure(422, 'Enter a valid email address.');
    }
    return $email;
}

function validate_registrar_password(mixed $raw): string
{
    if (
        !is_string($raw) ||
        mb_strlen($raw, 'UTF-8') < 12 ||
        strlen($raw) > 72 ||
        str_contains($raw, "\0") ||
        !preg_match('/[A-Z]/', $raw) ||
        !preg_match('/[a-z]/', $raw) ||
        !preg_match('/[0-9]/', $raw) ||
        !preg_match('/[^A-Za-z0-9]/', $raw)
    ) {
        throw new RequestFailure(
            422,
            'Choose a strong password of at least 12 characters (max 72 bytes) with uppercase, lowercase, a number, and a special character.'
        );
    }
    return $raw;
}

function validate_registrar_status(mixed $raw): string
{
    $status = is_string($raw) ? strtolower(trim($raw)) : 'active';
    if ($status === '') {
        return 'active';
    }
    if (!in_array($status, ['active', 'suspended'], true)) {
        throw new RequestFailure(422, 'Choose a valid account status (active or suspended).');
    }
    return $status;
}

function list_registrar_accounts(PDO $pdo): array
{
    $stmt = $pdo->query(
        "SELECT u.user_id, u.full_name, u.email, u.account_status, u.created_at,
                (SELECT COUNT(*) FROM student_applications a WHERE a.reviewed_by_user_id = u.user_id) AS applications_reviewed,
                (SELECT COUNT(*) FROM profile_edit_requests r WHERE r.reviewed_by_user_id = u.user_id) AS edits_reviewed
         FROM users u
         WHERE u.role = 'registrar'
         ORDER BY u.created_at DESC, u.user_id DESC"
    );
    $rows = $stmt->fetchAll();
    foreach ($rows as &$row) {
        $row['user_id'] = (int)$row['user_id'];
        $row['applications_reviewed'] = (int)$row['applications_reviewed'];
        $row['edits_reviewed'] = (int)$row['edits_reviewed'];
    }
    unset($row);
    return $rows;
}

function create_registrar_account(PDO $pdo, array $body): array
{
    $fullName = validate_registrar_full_name($body['full_name'] ?? null);
    $email = validate_registrar_email($body['email'] ?? null);
    $password = validate_registrar_password($body['password'] ?? null);
    $status = validate_registrar_status($body['account_status'] ?? 'active');

    $pdo->beginTransaction();
    $exists = $pdo->prepare('SELECT 1 FROM users WHERE LOWER(email) = ? FOR UPDATE');
    $exists->execute([$email]);
    if ($exists->fetchColumn()) {
        throw new RequestFailure(409, 'An account with this email address already exists.');
    }

    $insert = $pdo->prepare(
        "INSERT INTO users (full_name, email, password_hash, role, account_status, must_change_password)
         VALUES (?, ?, ?, 'registrar', ?, FALSE)"
    );
    $insert->execute([$fullName, $email, password_hash($password, PASSWORD_DEFAULT), $status]);
    $userId = (int)$pdo->lastInsertId();
    $pdo->commit();

    return [
        'user_id' => $userId,
        'full_name' => $fullName,
        'email' => $email,
        'account_status' => $status,
    ];
}

function update_registrar_account(PDO $pdo, array $body): array
{
    $userId = filter_var($body['user_id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    if (!$userId) {
        throw new RequestFailure(422, 'Choose a valid registrar account.');
    }
    $fullName = validate_registrar_full_name($body['full_name'] ?? null);
    $email = validate_registrar_email($body['email'] ?? null);
    $status = validate_registrar_status($body['account_status'] ?? 'active');
    $rawPassword = $body['password'] ?? '';
    $hasNewPassword = is_string($rawPassword) && $rawPassword !== '';
    $password = $hasNewPassword ? validate_registrar_password($rawPassword) : null;

    $pdo->beginTransaction();
    $lock = $pdo->prepare("SELECT user_id FROM users WHERE user_id = ? AND role = 'registrar' FOR UPDATE");
    $lock->execute([$userId]);
    if (!$lock->fetchColumn()) {
        throw new RequestFailure(404, 'This registrar account could not be found.');
    }

    $conflict = $pdo->prepare('SELECT 1 FROM users WHERE LOWER(email) = ? AND user_id <> ? FOR UPDATE');
    $conflict->execute([$email, $userId]);
    if ($conflict->fetchColumn()) {
        throw new RequestFailure(409, 'Another account already uses this email address.');
    }

    if ($password !== null) {
        $update = $pdo->prepare(
            "UPDATE users
             SET full_name = ?, email = ?, account_status = ?, password_hash = ?,
                 must_change_password = FALSE, password_version = password_version + 1
             WHERE user_id = ? AND role = 'registrar'"
        );
        $update->execute([$fullName, $email, $status, password_hash($password, PASSWORD_DEFAULT), $userId]);
    } else {
        $bumpVersion = $status === 'suspended' ? ', password_version = password_version + 1' : '';
        $update = $pdo->prepare(
            "UPDATE users
             SET full_name = ?, email = ?, account_status = ?{$bumpVersion}
             WHERE user_id = ? AND role = 'registrar'"
        );
        $update->execute([$fullName, $email, $status, $userId]);
    }

    $pdo->commit();

    return [
        'user_id' => (int)$userId,
        'full_name' => $fullName,
        'email' => $email,
        'account_status' => $status,
    ];
}

function delete_registrar_account(PDO $pdo, int $registrarId, int $actingAdminId): array
{
    $pdo->beginTransaction();
    $lock = $pdo->prepare("SELECT user_id, full_name, email FROM users WHERE user_id = ? AND role = 'registrar' FOR UPDATE");
    $lock->execute([$registrarId]);
    $registrar = $lock->fetch();
    if (!$registrar) {
        throw new RequestFailure(404, 'This registrar account could not be found.');
    }

    $tables = $pdo->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN);

    // Clear nullable references so historical records remain intact without FK errors
    $nullableRefs = [
        ['student_applications', 'reviewed_by_user_id'],
        ['profile_edit_requests', 'reviewed_by_user_id'],
        ['academic_settings', 'updated_by_user_id'],
        ['attendance_kiosks', 'created_by_user_id'],
        ['attendance_settings', 'updated_by_user_id'],
    ];
    foreach ($nullableRefs as [$table, $column]) {
        if (in_array($table, $tables, true)) {
            $pdo->prepare("UPDATE {$table} SET {$column} = NULL WHERE {$column} = ?")->execute([$registrarId]);
        }
    }

    // Reassign non-nullable audit/grade actor references to the acting administrator
    $nonNullableRefs = [
        ['student_course_results', 'recorded_by_user_id'],
        ['enrollment_audit', 'actor_user_id'],
        ['attendance_audit_logs', 'actor_user_id'],
        ['academic_year_promotions', 'promoted_by_user_id'],
    ];
    foreach ($nonNullableRefs as [$table, $column]) {
        if (in_array($table, $tables, true)) {
            $pdo->prepare("UPDATE {$table} SET {$column} = ? WHERE {$column} = ?")->execute([$actingAdminId, $registrarId]);
        }
    }

    $delete = $pdo->prepare("DELETE FROM users WHERE user_id = ? AND role = 'registrar'");
    $delete->execute([$registrarId]);
    if ($delete->rowCount() !== 1) {
        throw new RequestFailure(404, 'This registrar account could not be found.');
    }

    $pdo->commit();

    return [
        'deleted_user_id' => $registrarId,
        'full_name' => $registrar['full_name'],
    ];
}

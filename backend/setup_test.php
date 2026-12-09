<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once __DIR__ . '/database.php';
require_once __DIR__ . '/course_prerequisite_tables.php';

try {
    rebuild_database(false)->exec(
        'CREATE DATABASE IF NOT EXISTS `' . atlas_database_name() . '` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci'
    );
    $pdo = rebuild_database();
    foreach (['schema.sql', 'registrations.sql', 'courses.sql', 'sections.sql', 'notifications.sql', 'academic_settings.sql', 'otp.sql'] as $filename) {
        $schema = file_get_contents(__DIR__ . '/../database/' . $filename);
        if ($schema === false) {
            throw new RuntimeException("The rebuild schema file {$filename} is missing.");
        }
        foreach (preg_split('/;\s*(?:\r?\n|$)/', $schema, -1, PREG_SPLIT_NO_EMPTY) as $statement) {
            $clean = trim(preg_replace('/^\s*--.*$/m', '', $statement) ?? '');
            if ($clean !== '') {
                $pdo->exec($clean);
            }
        }
    }

    $previousPrerequisite = $pdo->query("SHOW COLUMNS FROM courses LIKE 'prerequisite_course_id'")->fetch();
    if ($previousPrerequisite) {
        $pdo->exec(
            'INSERT INTO course_prerequisites (course_id, prerequisite_course_id)
             SELECT course_id, prerequisite_course_id FROM courses WHERE prerequisite_course_id IS NOT NULL
             ON DUPLICATE KEY UPDATE course_id = VALUES(course_id)'
        );
        $pdo->exec('ALTER TABLE courses DROP FOREIGN KEY IF EXISTS fk_courses_prerequisite, DROP COLUMN prerequisite_course_id');
    }

    $hasLegacyReview = $pdo->query("SHOW COLUMNS FROM course_programs LIKE 'rules_reviewed'")->fetch();
    $legacyFilter = $hasLegacyReview ? 'WHERE cp.rules_reviewed IS NULL' : '';
    $pdo->beginTransaction();
    $pdo->exec(
        "INSERT INTO course_program_prerequisites (course_id, program_id, prerequisite_course_id)
         SELECT cp.course_id, cp.program_id, r.prerequisite_course_id
         FROM course_programs cp JOIN course_prerequisites r ON r.course_id = cp.course_id
         {$legacyFilter}
         ON DUPLICATE KEY UPDATE course_id = VALUES(course_id)"
    );
    foreach (COURSE_PREREQUISITE_TABLES as $programId => $table) {
        $move = $pdo->prepare(
            "INSERT INTO {$table} (course_id, program_id, prerequisite_course_id)
             SELECT r.course_id, r.program_id, r.prerequisite_course_id FROM course_program_prerequisites r
             WHERE r.program_id = ?
             ON DUPLICATE KEY UPDATE course_id = VALUES(course_id)"
        );
        $move->execute([$programId]);
        $clear = $pdo->prepare('DELETE FROM course_program_prerequisites WHERE program_id = ?');
        $clear->execute([$programId]);
    }
    $pdo->exec('DELETE FROM course_prerequisites');
    $pdo->commit();
    if ($hasLegacyReview) {
        $pdo->exec('ALTER TABLE course_programs DROP COLUMN rules_reviewed');
    }

    $accounts = [
        'student' => 'Alex Rivera',
        'registrar' => 'Jordan Santos',
        'admin' => 'Casey Reyes',
    ];
    $findAccount = $pdo->prepare(
        'SELECT user_id, full_name, email, role, student_number FROM users WHERE email IN (?, ?) FOR UPDATE'
    );
    $insertAccount = $pdo->prepare('INSERT INTO users (full_name, email, password_hash, role) VALUES (?, ?, ?, ?)');
    $upgradeAccount = $pdo->prepare(
        'UPDATE users SET email = ?, password_hash = ?, must_change_password = FALSE,
            password_version = password_version + 1 WHERE user_id = ?'
    );
    $pdo->beginTransaction();
    foreach ($accounts as $role => $name) {
        $email = $role . '@edutrack.edu';
        $legacyEmail = $role . '@edutrack.test';
        $findAccount->execute([$email, $legacyEmail]);
        $matches = $findAccount->fetchAll();
        $account = $matches[0] ?? null;
        if (count($matches) > 1 || ($account &&
            ($account['role'] !== $role || $account['full_name'] !== $name || $account['student_number'] !== null))) {
            throw new RuntimeException("An existing account conflicts with the {$role} demo account.");
        }
        if (!$account) {
            $insertAccount->execute([$name, $email, password_hash('password', PASSWORD_DEFAULT), $role]);
        } elseif ($account['email'] === $legacyEmail) {
            $upgradeAccount->execute([$email, password_hash('password', PASSWORD_DEFAULT), $account['user_id']]);
        }
    }
    $pdo->commit();
    require __DIR__ . '/setup_enrollment.php';
    require __DIR__ . '/setup_attendance.php';
    require __DIR__ . '/setup_room_constraints.php';
    fwrite(STDOUT, "Ready: " . atlas_database_name() . " with full schema and student, registrar, and admin demo accounts.\n");
} catch (Throwable $error) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    fwrite(STDERR, "Could not prepare the rebuild database. " . $error->getMessage() . PHP_EOL);
    exit(1);
}

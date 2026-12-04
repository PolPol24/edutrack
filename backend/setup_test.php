<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once __DIR__ . '/database.php';

try {
    rebuild_database(false)->exec(
        'CREATE DATABASE IF NOT EXISTS ' . REBUILD_DATABASE . ' CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci'
    );
    $pdo = rebuild_database();
    $schema = file_get_contents(__DIR__ . '/../database/schema.sql');
    if ($schema === false) {
        throw new RuntimeException('The rebuild schema file is missing.');
    }
    $pdo->exec($schema);

    $accounts = [
        ['Alex Rivera', 'student@edutrack.test', 'student'],
        ['Jordan Santos', 'registrar@edutrack.test', 'registrar'],
        ['Casey Reyes', 'admin@edutrack.test', 'admin'],
    ];
    $statement = $pdo->prepare(
        'INSERT INTO users (full_name, email, password_hash, role) VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE email = VALUES(email)'
    );
    $pdo->beginTransaction();
    foreach ($accounts as [$name, $email, $role]) {
        $statement->execute([$name, $email, password_hash('EduTrack-Demo-2026!', PASSWORD_DEFAULT), $role]);
    }
    $pdo->commit();
    fwrite(STDOUT, "Ready: " . REBUILD_DATABASE . " with student, registrar, and admin demo accounts.\n");
} catch (Throwable $error) {
    fwrite(STDERR, "Could not prepare the rebuild database. " . $error->getMessage() . PHP_EOL);
    exit(1);
}

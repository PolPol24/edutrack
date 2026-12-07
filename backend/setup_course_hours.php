<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require_once __DIR__ . '/course_contact_hours.php';
try {
    $pdo = rebuild_database(); // Atlas only.
    $pdo->exec(file_get_contents(__DIR__ . '/../database/course_contact_hours.sql'));
    $pdo->beginTransaction();
    enrollment_settings($pdo);
    $count = seed_course_contact_hours($pdo);
    $pdo->commit();
    echo "Atlas course hours ready; {$count} shared courses initialized. Existing hour edits preserved.\n";
} catch (Throwable $error) {
    if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack();
    fwrite(STDERR, $error->getMessage() . PHP_EOL); exit(1);
}

<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
require_once __DIR__ . '/database.php';

$pdo = rebuild_database();
$sql = file_get_contents(__DIR__ . '/../database/room_constraints.sql');
if ($sql === false) {
    fwrite(STDERR, "Missing database/room_constraints.sql\n");
    exit(1);
}
foreach (preg_split('/;\s*(?:\r?\n|$)/', $sql, -1, PREG_SPLIT_NO_EMPTY) as $statement) {
    $clean = trim(preg_replace('/^\s*--.*$/m', '', $statement) ?? '');
    if ($clean === '') {
        continue;
    }
    $pdo->exec($clean);
}
echo "Room assignment constraints and course categories are ready.\n";

<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require_once __DIR__.'/database.php';
$pdo = rebuild_database();
$pdo->exec('ALTER TABLE rooms ADD COLUMN IF NOT EXISTS room_name VARCHAR(160) NULL AFTER room_number');
try {
    $pdo->beginTransaction();
    $pdo->query('SELECT lock_id FROM scheduling_lock WHERE lock_id=1 FOR UPDATE')->fetch();
    // A pre-existing whole room cannot be assigned arbitrarily to its A/B half.
    $parents = ['314','322','323','333','334','341','342','343'];
    $check = $pdo->prepare('SELECT (SELECT COUNT(*) FROM class_meetings WHERE room=?) + (SELECT COUNT(*) FROM attendance_kiosks WHERE room=?)');
    foreach ($parents as $parent) {
        $check->execute([$parent,$parent]);
        if ((int)$check->fetchColumn() > 0) throw new RuntimeException("Room {$parent} has class or kiosk references. Assign those to A or B before splitting it.");
    }
    $sql = file_get_contents(__DIR__.'/../database/room_directory_20261208.sql');
    if ($sql === false) throw new RuntimeException('The room directory seed file is missing.');
    $pdo->exec($sql);
    $remove = $pdo->prepare('DELETE FROM rooms WHERE room_number=?');
    foreach ($parents as $parent) $remove->execute([$parent]);
    $pdo->commit();
    $summary = $pdo->query('SELECT COUNT(*) AS total_rooms,SUM(is_laboratory=1) AS laboratories,SUM(is_laboratory=0) AS lecture_rooms FROM rooms')->fetch();
    echo json_encode($summary,JSON_PRETTY_PRINT|JSON_THROW_ON_ERROR).PHP_EOL;
} catch (Throwable $error) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    fwrite(STDERR,$error->getMessage().PHP_EOL); exit(1);
}

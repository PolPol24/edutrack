<?php
declare(strict_types=1);

function create_student_notification(PDO $pdo, int $studentId, string $eventKey, string $title, string $message): void
{
    $query = $pdo->prepare('INSERT INTO student_notifications (user_id, event_key, title, message) VALUES (?, ?, ?, ?)');
    $query->execute([$studentId, $eventKey, $title, $message]);
}

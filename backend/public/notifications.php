<?php
declare(strict_types=1);
require_once __DIR__ . '/../session_auth.php';

try {
    $viewer = require_atlas_role('student', true);
    $pdo = rebuild_database();
    $method = $_SERVER['REQUEST_METHOD'] ?? '';
    if ($method === 'GET') {
        $query = $pdo->prepare('SELECT notification_id, title, message, created_at, seen_at FROM student_notifications WHERE user_id = ? ORDER BY notification_id DESC');
        $query->execute([(int)$viewer['user_id']]);
        respond(200, ['notifications' => $query->fetchAll()]);
    }
    if ($method === 'PATCH') {
        $body = request_json();
        if (($body['all'] ?? false) === true) {
            $query = $pdo->prepare('UPDATE student_notifications SET seen_at = NOW() WHERE user_id = ? AND seen_at IS NULL');
            $query->execute([(int)$viewer['user_id']]);
        } else {
            $id = filter_var($body['notification_id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
            if (!$id) throw new RequestFailure(422, 'Choose a notification.');
            $query = $pdo->prepare('SELECT notification_id FROM student_notifications WHERE notification_id = ? AND user_id = ?');
            $query->execute([$id, (int)$viewer['user_id']]);
            if (!$query->fetch()) throw new RequestFailure(404, 'Notification not found.');
            $query = $pdo->prepare('UPDATE student_notifications SET seen_at = COALESCE(seen_at, NOW()) WHERE notification_id = ? AND user_id = ?');
            $query->execute([$id, (int)$viewer['user_id']]);
        }
        respond(200, ['status' => 'seen']);
    }
    header('Allow: GET, PATCH');
    throw new RequestFailure(405, 'This request method is unavailable.');
} catch (Throwable $error) {
    if ($error instanceof RequestFailure) respond($error->status, ['error' => $error->getMessage()]);
    error_log($error->getMessage());
    respond(500, ['error' => 'Notifications are temporarily unavailable. Please try again.']);
}

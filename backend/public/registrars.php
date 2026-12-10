<?php
declare(strict_types=1);

require_once __DIR__ . '/../session_auth.php';
require_once __DIR__ . '/../registrars.php';

$method = $_SERVER['REQUEST_METHOD'] ?? '';
$pdo = null;
try {
    $admin = require_atlas_role('admin');
    $pdo = rebuild_database();

    if ($method === 'GET') {
        respond(200, ['registrars' => list_registrar_accounts($pdo)]);
    }

    if ($method === 'POST') {
        $body = request_json();
        respond(201, ['registrar' => create_registrar_account($pdo, $body)]);
    }

    if ($method === 'PATCH') {
        $body = request_json();
        respond(200, ['registrar' => update_registrar_account($pdo, $body)]);
    }

    if ($method === 'DELETE') {
        $body = request_json();
        $id = filter_var($body['user_id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
        if (!$id) {
            throw new RequestFailure(422, 'Choose a valid registrar account to delete.');
        }
        respond(200, delete_registrar_account($pdo, (int)$id, (int)$admin['user_id']));
    }

    header('Allow: GET, POST, PATCH, DELETE');
    throw new RequestFailure(405, 'This request method is unavailable.');
} catch (Throwable $error) {
    if ($pdo?->inTransaction()) {
        $pdo->rollBack();
    }
    if ($error instanceof RequestFailure) {
        respond($error->status, ['error' => $error->getMessage()]);
    }
    $databaseError = $error instanceof PDOException ? (int)($error->errorInfo[1] ?? 0) : 0;
    if ($databaseError === 1062) {
        respond(409, ['error' => 'An account with this email address already exists.']);
    }
    error_log('[edutrack-registrars] ' . $error->getMessage());
    respond(500, ['error' => 'Registrar accounts are temporarily unavailable.']);
}

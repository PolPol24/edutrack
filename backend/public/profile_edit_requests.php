<?php
declare(strict_types=1);

require_once __DIR__ . '/../session_auth.php';
require_once __DIR__ . '/../profile_edits.php';

$method = $_SERVER['REQUEST_METHOD'] ?? '';
$pdo = null;
try {
    if ($method === 'GET') {
        $studentView = ($_GET['view'] ?? '') === 'student';
        $viewer = require_atlas_role($studentView ? 'student' : 'registrar');
        $status = $studentView ? 'all' : (input_text($_GET, 'status') ?: 'pending');
        $before = filter_var($_GET['before'] ?? 0, FILTER_VALIDATE_INT, ['options' => ['min_range' => 0]]);
        if (!in_array($status, ['pending', 'granted', 'rejected', 'all'], true) || $before === false) {
            throw new RequestFailure(422, 'Choose a valid request filter.');
        }
        respond(200, profile_edit_requests(rebuild_database(), $status, $studentView ? (int)$viewer['user_id'] : null, $before));
    }

    if ($method === 'POST') {
        $student = require_atlas_role('student');
        $pdo = rebuild_database();
        $body = request_json();
        respond(201, ['edit_request_id' => submit_profile_edit($pdo, (int)$student['user_id'], $body['changes'] ?? null)]);
    }

    if ($method === 'PATCH') {
        $registrar = require_atlas_role('registrar');
        $body = request_json();
        $id = filter_var($body['edit_request_id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
        $status = $body['status'] ?? '';
        $rejectionReason = input_text($body, 'rejection_reason');
        if (!$id || !in_array($status, ['granted', 'rejected'], true)) {
            throw new RequestFailure(422, 'Choose an edit request and a valid decision.');
        }
        $pdo = rebuild_database();
        review_profile_edit($pdo, $id, $status, (int)$registrar['user_id'], $rejectionReason);
        respond(200, ['status' => $status]);
    }

    header('Allow: GET, POST, PATCH');
    throw new RequestFailure(405, 'This request method is unavailable.');
} catch (Throwable $error) {
    if ($pdo?->inTransaction()) {
        $pdo->rollBack();
    }
    if ($error instanceof RequestFailure) {
        respond($error->status, ['error' => $error->getMessage()]);
    }
    error_log($error->getMessage());
    respond(500, ['error' => 'The edit request could not be processed. Try again.']);
}

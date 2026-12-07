<?php
declare(strict_types=1);

require_once __DIR__ . '/../session_auth.php';
require_once __DIR__ . '/../registrations.php';

$method = $_SERVER['REQUEST_METHOD'] ?? '';
if (!in_array($method, ['GET', 'POST', 'PATCH'], true)) {
    header('Allow: GET, POST, PATCH');
    respond(405, ['error' => 'This request method is unavailable.']);
}

$pdo = null;
$savedPaths = [];
try {
    $view = $_GET['view'] ?? '';
    if ($method === 'GET' && $view === 'programs') {
        $programs = rebuild_database()->query(
            'SELECT program_id, program_code, program_name FROM programs WHERE is_active = TRUE ORDER BY program_code'
        )->fetchAll();
        respond(200, ['programs' => $programs]);
    }
    if ($method === 'POST') {
        $pdo = rebuild_database();
        if ($view === 'revision') {
            $student = require_atlas_role('student', true);
            respond(200, ['request_id' => resubmit_registration($pdo, (int)$student['user_id'], $savedPaths)]);
        }
        respond(201, submit_registration($pdo, $savedPaths));
    }

    if ($method === 'GET' && in_array($view, ['student', 'revision'], true)) {
        $revision = $view === 'revision';
        $student = require_atlas_role('student', $revision);
        if ($revision && $student['request_status'] !== 'revision_required') {
            throw new RequestFailure(403, 'This application is not open for revision.');
        }
        $status = $revision ? 'revision_required' : 'approved';
        $pdo = rebuild_database();
        if (isset($_GET['file_id'])) {
            send_application_file($pdo, requested_application_file(), (int)$student['user_id'], $status);
        }
        respond(200, ['application' => student_registration($pdo, (int)$student['user_id'], $status)]);
    }

    $registrar = require_atlas_role('registrar');
    $pdo = rebuild_database();
    if ($method === 'GET') {
        if (isset($_GET['file_id'])) {
            send_application_file($pdo, requested_application_file());
        }
        $page = filter_var($_GET['page'] ?? 1, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 40000000]]);
        if (!$page) {
            throw new RequestFailure(422, 'Choose a valid page.');
        }
        respond(200, registration_page($pdo, input_text($_GET, 'status') ?: 'pending', $page));
    }

    $body = request_json();
    $id = filter_var($body['request_id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    if (!$id) {
        throw new RequestFailure(422, 'Choose an application to review.');
    }
    $result = review_registration(
        $pdo, $id, (int)$registrar['user_id'], input_text($body, 'action'), input_text($body, 'review_note'),
        $body['revision_reasons'] ?? null, $body['revision_number'] ?? null, input_text($body, 'program_id')
    );
    respond(200, ['credentials' => $result ?: null]);
} catch (Throwable $error) {
    if ($pdo?->inTransaction()) {
        $pdo->rollBack();
        foreach ($savedPaths as $file) {
            if (is_file($file) && !unlink($file)) {
                error_log('Could not remove a failed application upload: ' . basename($file));
            }
        }
    }
    if ($error instanceof RequestFailure) {
        respond($error->status, ['error' => $error->getMessage()]);
    }
    error_log($error->__toString());
    respond(500, ['error' => 'The application could not be processed. Try again.']);
}

function requested_application_file(): int
{
    $fileId = filter_var($_GET['file_id'], FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    if (!$fileId) {
        throw new RequestFailure(404, 'This application file is unavailable.');
    }
    return $fileId;
}

<?php
declare(strict_types=1);
require_once __DIR__ . '/../session_auth.php';
require_once __DIR__ . '/../grades.php';
require_once __DIR__ . '/../admin_grade_history.php';

$pdo = null;
try {
    $method = $_SERVER['REQUEST_METHOD'] ?? '';
    if (!in_array($method, ['GET', 'POST'], true)) throw new RequestFailure(405, 'Use GET or POST.');
    $studentView = ($_GET['view'] ?? '') === 'student';
    $actor = require_atlas_role($studentView ? 'student' : ['registrar', 'admin']);
    $pdo = rebuild_database();
    if ($studentView) {
        if ($method !== 'GET') throw new RequestFailure(405, 'Student grade history is read only.');
        respond(200, ['results' => student_grade_history($pdo, (int)$actor['user_id'])]);
    }
    $pdo->beginTransaction();
    $settings = enrollment_settings($pdo);
    $isAdmin = $actor['role'] === 'admin';
    $historyView = ($_GET['view'] ?? '') === 'history';
    if ($historyView) {
        if (!$isAdmin) throw new RequestFailure(403, 'Only administrators can manage student grade history.');
        if ($method === 'GET') {
            $studentId = null;
            if (isset($_GET['student_id'])) {
                $studentId = filter_var($_GET['student_id'], FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
                if (!$studentId) throw new RequestFailure(422, 'Choose a valid student.');
            }
            $result = admin_grade_history($pdo, $settings, $studentId);
        } else {
            $result = save_admin_grade_history($pdo, $settings, (int)$actor['user_id'], request_json());
        }
    } elseif ($method === 'GET') {
        $termId = null;
        if (isset($_GET['term_id'])) {
            if (!$isAdmin) throw new RequestFailure(403, 'Only administrators can open historical grade rosters.');
            $termId = filter_var($_GET['term_id'], FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
            if (!$termId) throw new RequestFailure(422, 'Choose a valid term.');
        }
        $result = registrar_grade_roster($pdo, $settings, $isAdmin, $termId);
    } else {
        $body = request_json();
        if (!$isAdmin && ($body['action'] ?? 'submit') !== 'submit') {
            throw new RequestFailure(403, 'Only administrators can edit or remove submitted grades.');
        }
        $result = $isAdmin
            ? correct_enrollment_grade($pdo, (int)$actor['user_id'], $body)
            : save_registrar_grade($pdo, $settings, (int)$actor['user_id'], $body);
    }
    $pdo->commit();
    respond(200, $result);
} catch (Throwable $error) {
    if ($pdo?->inTransaction()) $pdo->rollBack();
    if ($error instanceof RequestFailure) respond($error->status, ['error' => $error->getMessage()]);
    error_log($error->getMessage());
    respond(500, ['error' => 'Grades are temporarily unavailable. Please retry.']);
}

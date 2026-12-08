<?php
declare(strict_types=1);
require_once __DIR__ . '/../session_auth.php';
require_once __DIR__ . '/../enrollment.php';
$pdo=null;
try {
    $student=require_atlas_role('student'); $pdo=rebuild_database();
    $method=$_SERVER['REQUEST_METHOD'] ?? '';
    if (!in_array($method,['GET','POST'],true)) throw new RequestFailure(405,'Use GET to view enrollment or POST to preview and confirm.');
    $pdo->beginTransaction(); $settings=enrollment_settings($pdo); $id=(int)$student['user_id'];
    if ($method==='GET') {
        $result=enrollment_context($pdo,$id,$settings);
        $result['conditional'] = review_conditional_courses($pdo, $id, $settings, $result);
    } else {
        $body=request_json();
        $result=match ($body['action'] ?? '') {
            'preview'=>create_enrollment_preview($pdo,$id,$settings,$body['advance_course_id'] ?? null,$body['dropped_course_ids'] ?? []),
            'confirm'=>['receipt'=>confirm_enrollment($pdo,$id,$settings,$body)],
            'confirm_conditional'=>['receipt'=>confirm_conditional_courses($pdo,$id,$settings,$body)],
            default=>throw new RequestFailure(422,'Choose preview or confirm.'),
        };
    }
    $pdo->commit(); respond(200,$result);
} catch (Throwable $error) {
    if ($pdo?->inTransaction()) $pdo->rollBack();
    if ($error instanceof RequestFailure) respond($error->status,['error'=>$error->getMessage()]);
    if ($error instanceof PDOException && in_array((int)($error->errorInfo[1] ?? 0),[1062,1205,1213],true)) respond(409,['error'=>'Enrollment changed while saving. Refresh to view your confirmation or generate a new preview.']);
    error_log($error->getMessage()); respond(500,['error'=>'Enrollment is temporarily unavailable. Please retry.']);
}

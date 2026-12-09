<?php
declare(strict_types=1);

require_once __DIR__ . '/../session_auth.php';
require_once __DIR__ . '/../otp.php';

$method = $_SERVER['REQUEST_METHOD'] ?? '';
if ($method !== 'POST') {
    header('Allow: POST');
    respond(405, ['error' => 'This request method is unavailable.']);
}

try {
    $body = request_json();
    $action = input_text($body, 'action');
    $pdo = rebuild_database();

    switch ($action) {
        case 'request_application_otp': {
            $ownerUserId = null;
            if (!empty($body['revision'])) {
                $student = require_atlas_role('student', true);
                $ownerUserId = (int)$student['user_id'];
            }
            respond(200, request_application_email_otp($pdo, input_text($body, 'email'), $ownerUserId));
        }

        case 'verify_application_otp':
            respond(200, verify_application_email_otp($pdo, input_text($body, 'email'), $body['otp'] ?? null));

        case 'request_password_reset_otp':
            respond(200, request_password_reset_otp($pdo, $body['identifier'] ?? null));

        case 'verify_password_reset_otp':
            respond(200, verify_password_reset_otp($pdo, $body['identifier'] ?? null, $body['otp'] ?? null));

        case 'reset_password': {
            $result = complete_password_reset($pdo, $body['reset_token'] ?? null, $body['new_password'] ?? null);
            if (isset($_COOKIE[ATLAS_SESSION])) {
                start_atlas_session();
                end_atlas_session();
            }
            respond(200, $result);
        }

        default:
            throw new RequestFailure(422, 'Choose a valid verification action.');
    }
} catch (RequestFailure $error) {
    respond($error->status, ['error' => $error->getMessage()]);
} catch (Throwable $error) {
    error_log('[edutrack-otp] ' . $error->__toString());
    respond(503, ['error' => 'Email verification is temporarily unavailable. Please try again later.']);
}

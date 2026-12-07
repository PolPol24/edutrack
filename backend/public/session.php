<?php
declare(strict_types=1);

require_once __DIR__ . '/../session_auth.php';

$method = $_SERVER['REQUEST_METHOD'] ?? '';
if (!in_array($method, ['GET', 'POST', 'PATCH', 'DELETE'], true)) {
    header('Allow: GET, POST, PATCH, DELETE');
    respond(405, ['error' => 'This request method is unavailable.']);
}

try {
    if ($method === 'DELETE') {
        if (isset($_COOKIE[ATLAS_SESSION])) {
            start_atlas_session();
            end_atlas_session();
        }
        respond(200, ['user' => null]);
    }

    if ($method === 'POST') {
        $body = request_json();
        $email = strtolower(input_text($body, 'email'));
        $password = $body['password'] ?? null;
        if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 254 ||
            !is_string($password) || $password === '' || strlen($password) > 200) {
            throw new RequestFailure(422, 'Enter a valid email and password.');
        }

        $query = rebuild_database()->prepare(ATLAS_ACCOUNT_SELECT . " WHERE u.email = ? AND u.account_status = 'active'");
        $query->execute([$email]);
        $account = $query->fetch();
        if (!$account || !password_verify($password, $account['password_hash'])) {
            throw new RequestFailure(401, 'The email or password is incorrect.');
        }

        start_atlas_session();
        set_atlas_viewer($account);
        respond(200, ['user' => public_viewer($account)]);
    }

    $account = atlas_session_account();
    if (!$account) {
        respond(401, ['user' => null]);
    }
    if ($method === 'GET') {
        respond(200, ['user' => public_viewer($account)]);
    }

    $body = request_json();
    $current = $body['current_password'] ?? null;
    $new = $body['new_password'] ?? null;
    if (!is_string($current) || strlen($current) > 200 || !password_verify($current, $account['password_hash'])) {
        throw new RequestFailure(422, 'Your current password is incorrect.');
    }
    if (!is_string($new) || mb_strlen($new, 'UTF-8') < 8 || str_contains($new, "\0") ||
        password_verify($new, $account['password_hash'])) {
        throw new RequestFailure(422, 'Choose a different password with at least 8 characters.');
    }
    if (strlen($new) > 72) {
        throw new RequestFailure(422, 'Your new password is too long. Use fewer characters.');
    }
    $update = rebuild_database()->prepare(
        "UPDATE users SET password_hash = ?, must_change_password = FALSE, password_version = password_version + 1
         WHERE user_id = ? AND password_version = ? AND account_status = 'active'"
    );
    $update->execute([password_hash($new, PASSWORD_DEFAULT), $account['user_id'], $account['password_version']]);
    if ($update->rowCount() !== 1) {
        end_atlas_session();
        throw new RequestFailure(401, 'Your account credentials changed. Sign in again.');
    }
    $account['password_version']++;
    $account['must_change_password'] = false;
    set_atlas_viewer($account);
    respond(200, ['user' => public_viewer($account)]);
} catch (RequestFailure $error) {
    respond($error->status, ['error' => $error->getMessage()]);
} catch (Throwable $error) {
    error_log($error->getMessage());
    respond(503, ['error' => 'Sign-in is temporarily unavailable.']);
}

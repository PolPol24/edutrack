<?php
declare(strict_types=1);

require_once __DIR__ . '/../database.php';

function respond(int $status, array $payload): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($payload, JSON_THROW_ON_ERROR | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

function viewer(array $account): array
{
    return [
        'id' => (int)$account['user_id'],
        'name' => $account['full_name'],
        'role' => $account['role'],
    ];
}

$method = $_SERVER['REQUEST_METHOD'] ?? '';
if (!in_array($method, ['GET', 'POST', 'DELETE'], true)) {
    header('Allow: GET, POST, DELETE');
    respond(405, ['error' => 'This request method is unavailable.']);
}

$sessionName = 'edutrack_rebuild_session';
if ($method !== 'POST' && !isset($_COOKIE[$sessionName])) {
    respond($method === 'DELETE' ? 200 : 401, ['user' => null]);
}

ini_set('session.use_strict_mode', '1');
ini_set('session.gc_maxlifetime', '1800');
$sessionDirectory = dirname(__DIR__) . '/.sessions';
if (!is_dir($sessionDirectory) && !mkdir($sessionDirectory, 0700) && !is_dir($sessionDirectory)) {
    respond(503, ['error' => 'Sign-in is temporarily unavailable.']);
}
session_save_path($sessionDirectory);
session_name($sessionName);
session_set_cookie_params([
    'lifetime' => 0,
    'path' => '/',
    'httponly' => true,
    'secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
    'samesite' => 'Lax',
]);
session_start();

function end_rebuild_session(): void
{
    $_SESSION = [];
    session_destroy();
    setcookie(session_name(), '', [
        'expires' => time() - 3600,
        'path' => '/',
        'httponly' => true,
        'secure' => session_get_cookie_params()['secure'],
        'samesite' => 'Lax',
    ]);
}

try {
    if ($method === 'DELETE') {
        end_rebuild_session();
        respond(200, ['user' => null]);
    }

    if ($method === 'POST') {
        $contentType = strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0]));
        if ($contentType !== 'application/json') {
            respond(415, ['error' => 'Send sign-in details as JSON.']);
        }
        $body = json_decode(file_get_contents('php://input'), true);
        $email = is_string($body['email'] ?? null) ? strtolower(trim($body['email'])) : '';
        $password = is_string($body['password'] ?? null) ? $body['password'] : '';
        if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 254 || $password === '' || strlen($password) > 200) {
            respond(422, ['error' => 'Enter a valid email and password.']);
        }

        $query = rebuild_database()->prepare(
            "SELECT user_id, full_name, role, password_hash FROM users WHERE email = ? AND account_status = 'active'"
        );
        $query->execute([$email]);
        $account = $query->fetch();
        if (!$account || !password_verify($password, $account['password_hash'])) {
            respond(401, ['error' => 'The email or password is incorrect.']);
        }

        session_regenerate_id(true);
        $_SESSION = ['user_id' => (int)$account['user_id'], 'last_activity' => time()];
        respond(200, ['user' => viewer($account)]);
    }

    $userId = (int)($_SESSION['user_id'] ?? 0);
    $lastActivity = (int)($_SESSION['last_activity'] ?? 0);
    if ($userId < 1 || time() - $lastActivity >= 1800) {
        end_rebuild_session();
        respond(401, ['user' => null]);
    }

    $query = rebuild_database()->prepare(
        "SELECT user_id, full_name, role FROM users WHERE user_id = ? AND account_status = 'active'"
    );
    $query->execute([$userId]);
    $account = $query->fetch();
    if (!$account) {
        end_rebuild_session();
        respond(401, ['user' => null]);
    }

    $_SESSION['last_activity'] = time();
    respond(200, ['user' => viewer($account)]);
} catch (Throwable $error) {
    error_log($error->getMessage());
    respond(503, ['error' => 'Sign-in is temporarily unavailable.']);
}

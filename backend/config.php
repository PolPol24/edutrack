<?php
declare(strict_types=1);

function send_json(int $status, array $payload): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    try {
        $json = json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE | JSON_THROW_ON_ERROR);
    } catch (JsonException $error) {
        error_log('Unable to encode API response: ' . $error->getMessage());
        http_response_code(500);
        echo '{"error":"The API response could not be encoded."}';
        exit;
    }
    echo $json;
    exit;
}

$localConfigPath = __DIR__ . '/local_config.php';
$localConfig = is_file($localConfigPath) ? require $localConfigPath : [];
$localConfig = is_array($localConfig) ? $localConfig : [];

$allowedOrigins = array_filter(array_map(
    'trim',
    explode(
        ',',
        getenv('EDUTRACK_ALLOWED_ORIGINS')
            ?: implode(',', $localConfig['allowed_origins'] ?? [
                'http://localhost:3000',
                'http://127.0.0.1:3000',
                'http://localhost:3001',
                'http://127.0.0.1:3001',
            ])
    )
));
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';

if ($origin !== '' && !in_array($origin, $allowedOrigins, true)) {
    send_json(403, ['error' => 'This origin is not allowed to access the EduTrack API.']);
}

if ($origin !== '') {
    header("Access-Control-Allow-Origin: {$origin}");
    header('Access-Control-Allow-Credentials: true');
    header('Vary: Origin');
}

header('Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

if (PHP_SAPI !== 'cli' && session_status() !== PHP_SESSION_ACTIVE) {
    $sessionLifetime = 60 * 60 * 24 * 30;
    ini_set('session.gc_maxlifetime', (string)$sessionLifetime);
    session_set_cookie_params([
        'lifetime' => $sessionLifetime,
        'httponly' => true,
        'secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
        'samesite' => 'Lax',
        'path' => '/',
    ]);
    session_start();
}

function database(): PDO
{
    static $pdo = null;

    if ($pdo instanceof PDO) {
        return $pdo;
    }

    global $localConfig;
    $host = getenv('EDUTRACK_DB_HOST') ?: ($localConfig['host'] ?? '127.0.0.1');
    $port = getenv('EDUTRACK_DB_PORT') ?: ($localConfig['port'] ?? '3306');
    $name = getenv('EDUTRACK_DB_NAME') ?: ($localConfig['database'] ?? 'edutrack_db');
    $user = getenv('EDUTRACK_DB_USER') ?: ($localConfig['username'] ?? 'root');
    $password = getenv('EDUTRACK_DB_PASSWORD') ?: ($localConfig['password'] ?? '');

    $dsn = "mysql:host={$host};port={$port};dbname={$name};charset=utf8mb4";
    $pdo = new PDO($dsn, $user, $password, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
        PDO::MYSQL_ATTR_MULTI_STATEMENTS => false,
    ]);

    return $pdo;
}

function request_body(): array
{
    $body = json_decode(file_get_contents('php://input'), true);
    return is_array($body) ? $body : [];
}

function require_user(?string $role = null): array
{
    $user = $_SESSION['edutrack_user'] ?? null;
    if (!is_array($user)) {
        send_json(401, ['error' => 'Please sign in to continue.']);
    }

    $statement = database()->prepare(
        'SELECT full_name, email, role, account_status, must_change_password
         FROM users
         WHERE user_id = :user_id
         LIMIT 1'
    );
    $statement->execute(['user_id' => $user['user_id']]);
    $currentUser = $statement->fetch();

    if (!$currentUser || $currentUser['account_status'] !== 'active') {
        $_SESSION = [];
        session_regenerate_id(true);
        send_json(401, ['error' => 'This account is unavailable. Please sign in with an active account.']);
    }

    if ($currentUser['role'] !== 'admin') {
        $timeoutValue = database()->query(
            "SELECT JSON_UNQUOTE(setting_value) FROM system_settings WHERE setting_key = 'session_timeout_minutes' LIMIT 1"
        )->fetchColumn();
        $timeoutMinutes = $timeoutValue === false ? 30 : max(0, (int)$timeoutValue);
        $lastActivity = (int)($_SESSION['edutrack_last_activity'] ?? time());
        if ($timeoutMinutes > 0 && time() - $lastActivity >= $timeoutMinutes * 60) {
            $_SESSION = [];
            session_regenerate_id(true);
            send_json(401, ['error' => 'Your session expired after being inactive. Please sign in again.']);
        }
        $_SESSION['edutrack_last_activity'] = time();
    }

    $action = (string)($_GET['action'] ?? '');
    if ((bool)$currentUser['must_change_password']
        && !in_array($action, ['me', 'change_password', 'logout'], true)) {
        send_json(403, ['error' => 'You must change your temporary password before continuing.', 'must_change_password' => true]);
    }

    $user = [
        'user_id' => (int)$user['user_id'],
        'full_name' => $currentUser['full_name'],
        'email' => $currentUser['email'],
        'role' => $currentUser['role'],
        'must_change_password' => (bool)$currentUser['must_change_password'],
    ];
    $_SESSION['edutrack_user'] = $user;

    if ($role !== null && $user['role'] !== $role) {
        send_json(403, [
            'error' => sprintf(
                'This action requires a %s account. The current session is signed in as %s (%s). Log out, then sign in with a %s account.',
                $role,
                $user['role'],
                $user['email'],
                $role
            ),
        ]);
    }

    // Persist the refreshed user/last-activity values and release PHP's session
    // file lock before the endpoint performs slower database work. This lets
    // parallel browser requests from the same signed-in user run concurrently.
    if (session_status() === PHP_SESSION_ACTIVE) {
        session_write_close();
    }

    return $user;
}

function request_method(string $expected): void
{
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== $expected) {
        header('Allow: GET, POST, PUT, PATCH, DELETE, OPTIONS');
        send_json(405, ['error' => 'This request method is not supported for this action.']);
    }
}

function handle_api_error(Throwable $error): never
{
    error_log($error->__toString());

    if (class_exists('CompreFaceFaceQualityException', false)
        && $error instanceof CompreFaceFaceQualityException) {
        send_json(422, ['error' => $error->getMessage()]);
    }

    if ($error instanceof RuntimeException
        && str_starts_with($error->getMessage(), 'Configure a local CompreFace URL and service API key')) {
        send_json(503, ['error' => 'Face enrollment is not configured. Start the local CompreFace service and add its Recognition service API key to XAMPP local_config.php.']);
    }

    if ($error instanceof RuntimeException
        && str_starts_with($error->getMessage(), 'The local CompreFace service could not be reached:')) {
        send_json(503, ['error' => 'The local face recognition service is unavailable. Start the CompreFace Docker stack and try again.']);
    }

    if ($error instanceof PDOException && $error->getCode() === '23000') {
        send_json(409, ['error' => 'This record conflicts with an existing database record.']);
    }

    send_json(500, ['error' => 'The request could not be completed. Check the PHP server log for details.']);
}

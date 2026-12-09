<?php
declare(strict_types=1);

const REBUILD_DATABASE = 'edutrack_db';

function atlas_db_env(array $keys, string $default): string
{
    foreach ($keys as $key) {
        $val = getenv($key);
        if ($val !== false && trim($val) !== '') {
            return trim($val);
        }
        if (isset($_ENV[$key]) && is_string($_ENV[$key]) && trim($_ENV[$key]) !== '') {
            return trim($_ENV[$key]);
        }
    }

    static $dotenv = null;
    if ($dotenv === null) {
        $dotenv = [];
        $root = dirname(__DIR__);
        foreach ([$root . '/.env', $root . '/.env.local'] as $path) {
            if (!is_file($path) || !is_readable($path)) {
                continue;
            }
            $lines = file($path, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
            if ($lines === false) {
                continue;
            }
            foreach ($lines as $line) {
                $trimmed = trim($line);
                if ($trimmed === '' || str_starts_with($trimmed, '#')) {
                    continue;
                }
                $pos = strpos($trimmed, '=');
                if ($pos === false) {
                    continue;
                }
                $k = trim(substr($trimmed, 0, $pos));
                $v = trim(substr($trimmed, $pos + 1));
                if ($k === '') {
                    continue;
                }
                if (strlen($v) >= 2 && (
                    ($v[0] === '"' && $v[strlen($v) - 1] === '"') ||
                    ($v[0] === "'" && $v[strlen($v) - 1] === "'")
                )) {
                    $v = substr($v, 1, -1);
                }
                $dotenv[$k] = $v;
            }
        }
    }

    foreach ($keys as $key) {
        if (isset($dotenv[$key]) && trim($dotenv[$key]) !== '') {
            return trim($dotenv[$key]);
        }
    }
    return $default;
}

function atlas_database_name(): string
{
    $name = atlas_db_env(['EDUTRACK_DB_NAME', 'EDUTRACK_REBUILD_DB_NAME'], REBUILD_DATABASE);
    if (!preg_match('/^[A-Za-z0-9_]{1,64}$/', $name)) {
        throw new RuntimeException('Invalid MariaDB database name.');
    }
    return $name;
}

function rebuild_database(bool $selectDatabase = true): PDO
{
    $host = atlas_db_env(['EDUTRACK_REBUILD_DB_HOST', 'EDUTRACK_DB_HOST'], '127.0.0.1');
    $port = atlas_db_env(['EDUTRACK_REBUILD_DB_PORT', 'EDUTRACK_DB_PORT'], '3306');
    if (!filter_var($port, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 65535]])) {
        throw new RuntimeException('Invalid MariaDB port.');
    }

    $user = atlas_db_env(['EDUTRACK_REBUILD_DB_USER', 'EDUTRACK_DB_USER'], 'root');
    $password = atlas_db_env(['EDUTRACK_REBUILD_DB_PASSWORD', 'EDUTRACK_DB_PASSWORD'], '');
    $database = $selectDatabase ? ';dbname=' . atlas_database_name() : '';

    return new PDO(
        "mysql:host={$host};port={$port}{$database};charset=utf8mb4",
        $user,
        $password,
        [
            PDO::ATTR_TIMEOUT => 2,
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
            PDO::MYSQL_ATTR_MULTI_STATEMENTS => false,
        ],
    );
}

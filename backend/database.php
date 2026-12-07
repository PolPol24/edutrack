<?php
declare(strict_types=1);

const REBUILD_DATABASE = 'edutrack_rebuild_test';

function rebuild_database(bool $selectDatabase = true): PDO
{
    $port = getenv('EDUTRACK_REBUILD_DB_PORT') ?: '3306';
    if (!filter_var($port, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 65535]])) {
        throw new RuntimeException('Invalid MariaDB port.');
    }

    $database = $selectDatabase ? ';dbname=' . REBUILD_DATABASE : '';
    return new PDO(
        "mysql:host=127.0.0.1;port={$port}{$database};charset=utf8mb4",
        getenv('EDUTRACK_REBUILD_DB_USER') ?: 'root',
        getenv('EDUTRACK_REBUILD_DB_PASSWORD') ?: '',
        [
            PDO::ATTR_TIMEOUT => 2,
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
            PDO::MYSQL_ATTR_MULTI_STATEMENTS => false,
        ],
    );
}

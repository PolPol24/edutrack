<?php
declare(strict_types=1);

require_once __DIR__ . '/../session_auth.php';
require_once __DIR__ . '/../programs.php';

$method = $_SERVER['REQUEST_METHOD'] ?? '';
try {
    require_atlas_role('admin');
    $pdo = rebuild_database();
    if ($method === 'GET') {
        respond(200, ['programs' => catalog_programs($pdo)]);
    }
    if (!in_array($method, ['POST', 'PATCH'], true)) {
        header('Allow: GET, POST, PATCH');
        throw new RequestFailure(405, 'This request method is unavailable.');
    }

    $body = request_json();
    $name = input_text($body, 'program_name');
    $code = input_text($body, 'program_code');
    if ($name === '' || mb_strlen($name, 'UTF-8') > 120 || preg_match('/[\x00-\x1f\x7f]/', $name)) {
        throw new RequestFailure(422, 'Enter a program name of up to 120 characters on one line.');
    }
    if (!preg_match('/^[A-Za-z][A-Za-z0-9-]{0,11}$/D', $code)) {
        throw new RequestFailure(422, 'Enter an acronym of up to 12 characters. Start with a letter and use letters, numbers, or hyphens.');
    }

    if ($method === 'POST') {
        $id = bin2hex(random_bytes(5));
        $insert = $pdo->prepare('INSERT INTO programs (program_id, program_name, program_code) VALUES (?, ?, ?)');
        $insert->execute([$id, $name, $code]);
    } else {
        $id = input_text($body, 'program_id');
        if ($id === '' || mb_strlen($id, 'UTF-8') > 10) {
            throw new RequestFailure(422, 'Choose a program to edit.');
        }
        $find = $pdo->prepare('SELECT program_id FROM programs WHERE program_id = ?');
        $find->execute([$id]);
        $id = $find->fetchColumn();
        if ($id === false) {
            throw new RequestFailure(404, 'This program could not be found.');
        }
        $update = $pdo->prepare('UPDATE programs SET program_name = ?, program_code = ? WHERE program_id = ?');
        $update->execute([$name, $code, $id]);
    }

    respond($method === 'POST' ? 201 : 200, ['program' => ['program_id' => $id, 'program_name' => $name, 'program_code' => $code]]);
} catch (Throwable $error) {
    if ($error instanceof RequestFailure) {
        respond($error->status, ['error' => $error->getMessage()]);
    }
    if ($error instanceof PDOException && (int)($error->errorInfo[1] ?? 0) === 1062) {
        respond(409, ['error' => 'A program with that acronym already exists.']);
    }
    error_log($error->getMessage());
    respond(500, ['error' => 'Programs are temporarily unavailable.']);
}

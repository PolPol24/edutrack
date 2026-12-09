<?php
declare(strict_types=1);

require_once __DIR__ . '/registration_input.php';

function registration_uploads(array $existing = []): array
{
    $files = [];
    $mime = new finfo(FILEINFO_MIME_TYPE);
    foreach (registration_config()['files'] as $field) {
        $file = $_FILES[$field['key']] ?? null;
        if (($file['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_NO_FILE &&
            application_file_path($existing[$field['key']] ?? '')) {
            continue;
        }
        $path = $file['tmp_name'] ?? null;
        if (($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK || !is_string($path) || !is_uploaded_file($path)) {
            throw new RequestFailure(422, "Upload {$field['label']}.");
        }
        $size = filesize($path);
        if (!$size || $size > $field['maxMb'] * 1024 * 1024) {
            throw new RequestFailure(422, "{$field['label']} must be {$field['maxMb']} MB or smaller.");
        }
        $type = $mime->file($path);
        if ($field['format'] === 'pdf') {
            if ($type !== 'application/pdf') {
                throw new RequestFailure(422, "{$field['label']} must be a PDF file.");
            }
            $extension = '.pdf';
        } else {
            $dimensions = @getimagesize($path);
            if (!in_array($type, ['image/jpeg', 'image/png'], true) || !$dimensions || $dimensions['mime'] !== $type) {
                throw new RequestFailure(422, "{$field['label']} must be a JPEG or PNG image.");
            }
            $minimum = $field['minPhotoPixels'] ?? 1;
            if ($dimensions[0] < $minimum || $dimensions[1] < $minimum) {
                throw new RequestFailure(422, "{$field['label']} must be at least {$minimum}×{$minimum} pixels.");
            }
            $extension = $type === 'image/jpeg' ? '.jpg' : '.png';
        }
        $originalName = basename(str_replace('\\', '/', input_text($file, 'name')));
        if ($originalName === '' || !mb_check_encoding($originalName, 'UTF-8') ||
            preg_match('/[\x00-\x1f\x7f]/', $originalName) || mb_strlen($originalName, 'UTF-8') > 255) {
            throw new RequestFailure(422, 'Use a shorter file name with ordinary characters.');
        }
        $files[] = [
            'file_kind' => $field['key'],
            'mime_type' => $type,
            'size_bytes' => $size,
            'original_name' => $originalName,
            'storage_name' => bin2hex(random_bytes(16)) . $extension,
            'upload_path' => $path,
        ];
    }
    return $files;
}

function application_upload_directory(): string
{
    return __DIR__ . '/storage/application-uploads';
}

function legacy_application_upload_directory(): string
{
    return __DIR__ . '/.application-uploads';
}

function store_application_files(PDO $pdo, int $id, array $files, array &$savedPaths): void
{
    $directory = application_upload_directory();
    if (!is_dir($directory) && !mkdir($directory, 0755, true) && !is_dir($directory)) {
        throw new RuntimeException('The application upload directory is unavailable.');
    }

    $insert = $pdo->prepare(
        'INSERT INTO student_application_files (request_id, file_kind, original_name, storage_name, mime_type, size_bytes)
         VALUES (?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE original_name = VALUES(original_name), storage_name = VALUES(storage_name),
            mime_type = VALUES(mime_type), size_bytes = VALUES(size_bytes)'
    );
    foreach ($files as $file) {
        $destination = $directory . '/' . $file['storage_name'];
        if (!move_uploaded_file($file['upload_path'], $destination)) {
            throw new RuntimeException('An application upload could not be stored.');
        }
        $savedPaths[] = $destination;
        $insert->execute([
            $id, $file['file_kind'], $file['original_name'], $file['storage_name'], $file['mime_type'], $file['size_bytes'],
        ]);
    }
}

function application_file_path(string $storedName): ?string
{
    if (!preg_match('/^[a-f0-9]{32}\.(pdf|jpg|png)$/D', $storedName)) {
        return null;
    }
    $path = application_upload_directory() . '/' . $storedName;
    if (is_file($path)) {
        return $path;
    }
    $legacyPath = legacy_application_upload_directory() . '/' . $storedName;
    return is_file($legacyPath) ? $legacyPath : null;
}

function send_application_file(PDO $pdo, int $fileId, ?int $studentId = null, string $status = 'approved'): never
{
    $sql = 'SELECT f.original_name, f.storage_name, f.mime_type
            FROM student_application_files f JOIN student_applications a ON a.request_id = f.request_id
            WHERE f.file_id = ?';
    $parameters = [$fileId];
    if ($studentId !== null) {
        $sql .= ' AND a.created_user_id = ? AND a.request_status = ?';
        $parameters[] = $studentId;
        $parameters[] = $status;
    }
    $query = $pdo->prepare($sql);
    $query->execute($parameters);
    $file = $query->fetch();
    $path = $file ? application_file_path($file['storage_name']) : null;
    if (!$path) {
        throw new RequestFailure(404, 'This application file is unavailable.');
    }

    $attachment = $file['mime_type'] === 'application/pdf' || ($_GET['download'] ?? '') === '1';
    $mode = $attachment ? 'attachment' : 'inline';
    header('Content-Type: ' . $file['mime_type']);
    header('Content-Length: ' . filesize($path));
    header('Cache-Control: private, no-store');
    header('X-Content-Type-Options: nosniff');
    header('Content-Disposition: ' . $mode . "; filename*=UTF-8''" . rawurlencode($file['original_name']));
    readfile($path);
    exit;
}

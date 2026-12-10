<?php
declare(strict_types=1);
require_once __DIR__ . '/notifications.php';
require_once __DIR__ . '/academic_periods.php';

require_once __DIR__ . '/application_uploads.php';
require_once __DIR__ . '/programs.php';
require_once __DIR__ . '/otp.php';

function registration_record(): array
{
    if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0) > 44 * 1024 * 1024) {
        throw new RequestFailure(413, 'The combined application files are too large.');
    }
    return registration_record_from_values(validated_registration());
}

function registration_record_from_values(array $input): array
{
    $record = array_intersect_key($input, array_flip(['first_name', 'last_name', 'date_of_birth', 'email', 'phone', 'program_id']));
    $record['application_details'] = json_encode(array_diff_key($input, $record), JSON_THROW_ON_ERROR);
    return $record;
}

function registration_program_id(PDO $pdo, string $programId): string
{
    $program = $pdo->prepare('SELECT program_id FROM programs WHERE program_id = ? AND is_active = TRUE');
    $program->execute([$programId]);
    $canonicalId = $program->fetchColumn();
    if ($canonicalId === false) {
        throw new RequestFailure(422, 'Select an available program.');
    }
    return $canonicalId;
}

function validate_program_choices(PDO $pdo, array $record): array
{
    $details = json_decode($record['application_details'], true, flags: JSON_THROW_ON_ERROR);
    $record['program_id'] = registration_program_id($pdo, $record['program_id']);
    if (isset($details['third_program_id']) && !isset($details['second_program_id'])) {
        throw new RequestFailure(422, 'Select a second choice before choosing a third program.');
    }
    $ids = [$record['program_id']];
    foreach (['second_program_id', 'third_program_id'] as $key) {
        if (isset($details[$key])) {
            $ids[] = $details[$key] = registration_program_id($pdo, $details[$key]);
        }
    }
    if (count($ids) !== count(array_unique($ids))) {
        throw new RequestFailure(422, 'Choose a different program for each preference.');
    }
    $record['application_details'] = json_encode($details, JSON_THROW_ON_ERROR);
    return $record;
}

function require_available_contact_email(PDO $pdo, string $email, ?int $ownerId = null): void
{
    $lookup = $pdo->prepare('SELECT user_id FROM users WHERE email = ?');
    $lookup->execute([$email]);
    $userId = $lookup->fetchColumn();
    if ($userId !== false && (int)$userId !== $ownerId) {
        throw new RequestFailure(409, 'This contact email is already used to sign in to another account.');
    }
}

function registration_name(array $request): string
{
    $details = json_decode($request['application_details'], true, flags: JSON_THROW_ON_ERROR);
    return registration_full_name(array_replace($details, $request));
}

function login_name_ascii(string $name): string
{
    if (!preg_match('/[^\x00-\x7f]/', $name)) {
        return strtolower($name);
    }
    $latin = function_exists('transliterator_transliterate')
        ? transliterator_transliterate('Any-Latin; Latin-ASCII', $name) : false;
    $ascii = $latin === false ? iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $name) : $latin;
    return $ascii === false ? '' : strtolower($ascii);
}

function atlas_login_name_parts(string $firstName, string $middleName, string $lastName): array
{
    $givenNames = preg_split('/[\s.-]+/', login_name_ascii($firstName), -1, PREG_SPLIT_NO_EMPTY);
    $middleName = trim(login_name_ascii($middleName));
    $firstMiddleName = preg_split('/[\s.-]+/', $middleName, 2)[0];
    $initials = '';
    $secondLetter = '';
    foreach ($givenNames as $givenName) {
        $letters = preg_replace('/[^a-z]/', '', $givenName);
        if ($letters === '') {
            continue;
        }
        if ($initials === '') {
            $secondLetter = $letters[1] ?? '';
        }
        $initials .= $letters[0];
    }
    if (preg_match('/[a-z]/', $firstMiddleName, $letter)) {
        $initials .= $letter[0];
    }
    $surname = preg_replace('/[^a-z]/', '', login_name_ascii($lastName));
    return [
        'initials' => $initials . ($surname[0] ?? ''),
        'username' => $initials . $surname ?: 'student',
        'secondLetter' => $secondLetter,
    ];
}

function atlas_student_initials_exist(PDO $pdo, string $initials): bool
{
    if ($initials === '') {
        return false;
    }
    $students = $pdo->query(
        "SELECT u.full_name, a.first_name, a.last_name,
                JSON_VALUE(a.application_details, '$.middle_name') AS middle_name
         FROM users u LEFT JOIN student_applications a ON a.created_user_id = u.user_id
         WHERE u.role = 'student'"
    );
    foreach ($students as $student) {
        $first = $student['first_name'];
        $last = $student['last_name'];
        if ($first === null) {
            // Older records can have only the full name rather than separate name fields.
            $names = preg_split('/\s+/u', trim($student['full_name']), -1, PREG_SPLIT_NO_EMPTY);
            $last = array_pop($names) ?? '';
            $first = implode(' ', $names);
        }
        $parts = atlas_login_name_parts($first, $student['middle_name'] ?? '', $last);
        if ($parts['initials'] === $initials) {
            return true;
        }
    }
    return false;
}

function atlas_student_usernames(string $base): Generator
{
    yield substr($base, 0, 64);
    for ($number = 2; ; $number++) {
        $suffix = (string)$number;
        yield substr($base, 0, 64 - strlen($suffix)) . $suffix;
    }
}

function create_applicant_account(PDO $pdo, array $record, string $password, bool $temporary = false): array
{
    $details = json_decode($record['application_details'], true, flags: JSON_THROW_ON_ERROR);
    $parts = atlas_login_name_parts($record['first_name'], $details['middle_name'] ?? '', $record['last_name']);
    $base = $parts['username'];
    if ($parts['secondLetter'] !== '' && atlas_student_initials_exist($pdo, $parts['initials'])) {
        $base = substr_replace($base, $parts['secondLetter'], 1, 0);
    }
    $name = registration_name($record);
    $hash = password_hash($password, PASSWORD_DEFAULT);
    $account = $pdo->prepare(
        "INSERT INTO users (full_name, email, password_hash, role, must_change_password) VALUES (?, ?, ?, 'student', ?)"
    );
    foreach (atlas_student_usernames($base) as $username) {
        $email = $username . '@edutrack.edu';
        try {
            $account->execute([$name, $email, $hash, (int)$temporary]);
            return ['userId' => (int)$pdo->lastInsertId(), 'schoolEmail' => $email];
        } catch (PDOException $error) {
            if ((int)($error->errorInfo[1] ?? 0) !== 1062) {
                throw $error;
            }
            // The unique email index also handles simultaneous account creation.
        }
    }
}

function submit_registration(PDO $pdo, array &$savedPaths): array
{
    require_open_admission($pdo);
    $record = registration_record();
    $password = $_POST['password'] ?? null;
    if (
        !is_string($password) ||
        mb_strlen($password, 'UTF-8') < 12 ||
        strlen($password) > 72 ||
        str_contains($password, "\0") ||
        !preg_match('/[A-Z]/', $password) ||
        !preg_match('/[a-z]/', $password) ||
        !preg_match('/[0-9]/', $password) ||
        !preg_match('/[^A-Za-z0-9]/', $password)
    ) {
        throw new RequestFailure(
            422,
            'Choose a strong password of at least 12 characters (max 72 bytes) with uppercase, lowercase, a number, and a special character.'
        );
    }
    $files = registration_uploads();
    $record = validate_program_choices($pdo, $record);
    require_available_contact_email($pdo, $record['email']);

    $pdo->beginTransaction();
    require_open_admission($pdo, true);
    $verifiedOtpId = consume_application_email_verification($pdo, $record['email'], $_POST['email_verification_token'] ?? null);
    $save = $pdo->prepare(
        'INSERT INTO student_applications (first_name, last_name, date_of_birth, email, email_verified_at, phone, program_id, application_details, created_user_id)
         VALUES (:first_name, :last_name, :date_of_birth, :email, NOW(), :phone, :program_id, :application_details, :created_user_id)'
    );
    $account = create_applicant_account($pdo, $record, $password);
    try {
        $save->execute($record + ['created_user_id' => $account['userId']]);
    } catch (PDOException $error) {
        if ((int)($error->errorInfo[1] ?? 0) === 1062) {
            throw new RequestFailure(409, 'This contact email already has an open application.');
        }
        throw $error;
    }
    $id = (int)$pdo->lastInsertId();
    $pdo->prepare('UPDATE otp_audit_logs SET application_id = ?, user_id = ? WHERE otp_id = ?')
        ->execute([$id, $account['userId'], $verifiedOtpId]);
    store_application_files($pdo, $id, $files, $savedPaths);
    $pdo->commit();
    return ['request_id' => $id, 'school_email' => $account['schoolEmail']];
}

function stored_application_files(PDO $pdo, int $id): array
{
    $uploads = $pdo->prepare('SELECT file_kind, storage_name FROM student_application_files WHERE request_id = ?');
    $uploads->execute([$id]);
    return array_column($uploads->fetchAll(), 'storage_name', 'file_kind');
}

function resubmit_registration(PDO $pdo, int $studentId, array &$savedPaths): int
{
    $record = registration_record();
    $record = validate_program_choices($pdo, $record);
    $revision = filter_var($_POST['revision_number'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);

    $pdo->beginTransaction();
    $query = $pdo->prepare('SELECT request_id, request_status, revision_number, email FROM student_applications WHERE created_user_id = ? FOR UPDATE');
    $query->execute([$studentId]);
    $application = $query->fetch();
    if (!$application || $application['request_status'] !== 'revision_required' || (int)$application['revision_number'] !== $revision) {
        throw new RequestFailure(409, 'This application has changed. Return to your dashboard and open the latest revision.');
    }
    require_available_contact_email($pdo, $record['email'], $studentId);
    $emailChanged = strtolower($record['email']) !== strtolower((string)$application['email']);
    $verifiedOtpId = $emailChanged
        ? consume_application_email_verification($pdo, $record['email'], $_POST['email_verification_token'] ?? null)
        : null;
    $id = (int)$application['request_id'];
    $existing = stored_application_files($pdo, $id);
    $files = registration_uploads($existing);
    $emailVerifiedSql = $emailChanged ? ', email_verified_at = NOW()' : '';
    $update = $pdo->prepare(
        "UPDATE student_applications SET first_name = :first_name, last_name = :last_name, date_of_birth = :date_of_birth,
            email = :email{$emailVerifiedSql}, phone = :phone, program_id = :program_id, application_details = :application_details,
            request_status = 'pending', revision_reasons = NULL, reviewed_at = NULL, reviewed_by_user_id = NULL
         WHERE request_id = :request_id"
    );
    try {
        $update->execute($record + ['request_id' => $id]);
    } catch (PDOException $error) {
        if ((int)($error->errorInfo[1] ?? 0) === 1062) {
            throw new RequestFailure(409, 'Another open application already uses this contact email.');
        }
        throw $error;
    }
    if ($verifiedOtpId !== null) {
        $pdo->prepare('UPDATE otp_audit_logs SET application_id = ?, user_id = ? WHERE otp_id = ?')
            ->execute([$id, $studentId, $verifiedOtpId]);
    }
    $name = $pdo->prepare('UPDATE users SET full_name = ? WHERE user_id = ?');
    $name->execute([registration_name($record), $studentId]);
    store_application_files($pdo, $id, $files, $savedPaths);
    $pdo->commit();

    foreach ($files as $file) {
        $path = application_file_path($existing[$file['file_kind']] ?? '');
        if ($path && !unlink($path)) {
            error_log('Could not remove a replaced application file: ' . basename($path));
        }
    }
    return $id;
}

function registration_page(PDO $pdo, string $status, int $page): array
{
    if (!in_array($status, ['pending', 'approved', 'rejected', 'revision_required', 'all'], true)) {
        throw new RequestFailure(422, 'Choose a valid application status.');
    }
    $limit = 25;
    $filter = $status === 'all' ? '' : 'WHERE a.request_status = :status';
    $query = $pdo->prepare(
        "SELECT a.request_id, a.first_name, a.last_name, a.date_of_birth, a.email, a.phone,
                a.application_details, a.request_status, a.review_note, a.revision_reasons, a.revision_number, a.created_at, a.reviewed_at,
                a.program_id AS first_program_id, p.program_id, p.program_code, p.program_name, COALESCE(IF(a.request_status = 'approved', u.year_level, NULL), a.year_level) AS year_level, u.student_number, u.email AS school_email,
                u.must_change_password, u.account_status
         FROM student_applications a LEFT JOIN users u ON u.user_id = a.created_user_id
         JOIN programs p ON p.program_id = COALESCE(IF(a.request_status = 'approved', u.program_id, NULL), a.program_id)
         {$filter}
         ORDER BY a.created_at DESC, a.request_id DESC LIMIT :limit OFFSET :offset"
    );
    if ($status !== 'all') {
        $query->bindValue(':status', $status);
    }
    $query->bindValue(':limit', $limit + 1, PDO::PARAM_INT);
    $query->bindValue(':offset', ($page - 1) * $limit, PDO::PARAM_INT);
    $query->execute();
    $rows = $query->fetchAll();
    $applications = with_registration_files($pdo, array_slice($rows, 0, $limit));
    foreach ($applications as &$application) {
        $application['can_reset_password'] = in_array($application['request_status'], ['approved', 'revision_required'], true) &&
            (bool)$application['must_change_password'] && $application['account_status'] === 'active';
        unset($application['must_change_password'], $application['account_status']);
    }
    unset($application);
    return ['applications' => $applications, 'hasMore' => count($rows) > $limit];
}

function student_registration(PDO $pdo, int $studentId, string $status = 'approved'): ?array
{
    $query = $pdo->prepare(
        "SELECT a.request_id, a.first_name, a.last_name, a.date_of_birth, a.email, a.phone,
                a.application_details, a.request_status, a.created_at, a.reviewed_at,
                a.revision_number, a.revision_reasons, a.program_id AS first_program_id, p.program_id, p.program_code, p.program_name, COALESCE(IF(a.request_status = 'approved', u.year_level, NULL), a.year_level) AS year_level,
                u.student_number, u.email AS school_email
         FROM student_applications a JOIN users u ON u.user_id = a.created_user_id
         JOIN programs p ON p.program_id = COALESCE(IF(a.request_status = 'approved', u.program_id, NULL), a.program_id)
         WHERE a.created_user_id = ? AND a.request_status = ?"
    );
    $query->execute([$studentId, $status]);
    $application = with_registration_files($pdo, $query->fetchAll())[0] ?? null;
    if ($status === 'revision_required' && $application) {
        $existing = stored_application_files($pdo, (int)$application['request_id']);
        $application['files'] = array_values(array_filter($application['files'], static fn ($file) =>
            application_file_path($existing[$file['file_kind']] ?? '') !== null
        ));
    }
    if ($application && $status !== 'revision_required') {
        unset($application['revision_reasons']);
    }
    return $application;
}

function with_registration_files(PDO $pdo, array $applications): array
{
    $filesByRequest = [];
    $programs = [];
    if ($applications) {
        $programs = array_column(catalog_programs($pdo), null, 'program_id');
        $parameters = implode(',', array_fill(0, count($applications), '?'));
        $files = $pdo->prepare(
            "SELECT file_id, request_id, file_kind, original_name, mime_type
             FROM student_application_files WHERE request_id IN ({$parameters}) ORDER BY file_id"
        );
        $files->execute(array_column($applications, 'request_id'));
        foreach ($files as $file) {
            $filesByRequest[$file['request_id']][] = $file;
        }
    }
    foreach ($applications as &$application) {
        $application['application_details'] = json_decode($application['application_details'], true, flags: JSON_THROW_ON_ERROR);
        $choices = registration_choice_ids($application['first_program_id'], $application['application_details']);
        $application['program_choices'] = array_values(array_filter(array_map(static fn(string $id) => $programs[$id] ?? null, $choices)));
        unset($application['first_program_id']);
        $application['revision_reasons'] = json_decode($application['revision_reasons'] ?? '[]', true, flags: JSON_THROW_ON_ERROR);
        $application['files'] = $filesByRequest[$application['request_id']] ?? [];
    }
    unset($application);
    return $applications;
}

function next_atlas_student_number(PDO $pdo): string
{
    $year = (new DateTimeImmutable('now', new DateTimeZone('Asia/Taipei')))->format('Y');
    $initialize = $pdo->prepare('INSERT IGNORE INTO student_number_sequences (school_year, last_number) VALUES (?, 0)');
    $initialize->execute([$year]);
    $lock = $pdo->prepare('SELECT last_number FROM student_number_sequences WHERE school_year = ? FOR UPDATE');
    $lock->execute([$year]);
    $next = (int)$lock->fetchColumn() + 1;
    if ($next > 99999) {
        throw new RequestFailure(409, 'The student number sequence for this year is full.');
    }
    $update = $pdo->prepare('UPDATE student_number_sequences SET last_number = ? WHERE school_year = ?');
    $update->execute([$next, $year]);
    return $year . str_pad((string)$next, 5, '0', STR_PAD_LEFT);
}

function registration_choice_ids(string $first, array $details): array
{
    return array_values(array_filter([$first, $details['second_program_id'] ?? null, $details['third_program_id'] ?? null], 'is_string'));
}

function approve_registration(PDO $pdo, array $request, string $program): array
{
    $stored = stored_application_files($pdo, (int)$request['request_id']);
    foreach (registration_config()['files'] as $file) {
        $name = $stored[$file['key']] ?? '';
        if (!application_file_path($name)) {
            throw new RequestFailure(409, 'All required application files must be available before approval.');
        }
    }
    $number = next_atlas_student_number($pdo);
    $credentials = [];
    if (!$request['created_user_id']) {
        $password = bin2hex(random_bytes(12));
        $credentials = create_applicant_account($pdo, $request, $password, true) + [
            'studentNumber' => $number, 'temporaryPassword' => $password,
        ];
    }
    $update = $pdo->prepare('UPDATE users SET student_number = ?, program_id = ?, year_level = ? WHERE user_id = ?');
    $update->execute([$number, $program, $request['year_level'], $request['created_user_id'] ?? $credentials['userId']]);
    return $credentials;
}

function validated_revision_reasons(mixed $input): array
{
    if (!is_array($input) || !array_is_list($input) || count($input) < 1 || count($input) > 30) {
        throw new RequestFailure(422, 'Enter between 1 and 30 revision reasons.');
    }
    $reasons = [];
    foreach ($input as $reason) {
        if (!is_string($reason) || trim($reason) === '' || mb_strlen($reason, 'UTF-8') > 500 || str_contains($reason, "\0")) {
            throw new RequestFailure(422, 'Enter up to 500 characters for each revision reason.');
        }
        $reasons[] = trim($reason);
    }
    return $reasons;
}

function review_registration(PDO $pdo, int $id, int $reviewer, string $action, string $note, mixed $reasons, mixed $revisionNumber, string $program = ''): array
{
    if (!in_array($action, ['approve', 'reject', 'request_revision', 'reset_credentials'], true) || mb_strlen($note, 'UTF-8') > 500) {
        throw new RequestFailure(422, 'Choose an action and keep the review note within 500 characters.');
    }
    $pdo->beginTransaction();
    $query = $pdo->prepare(
        'SELECT * FROM student_applications WHERE request_id = ? FOR UPDATE'
    );
    $query->execute([$id]);
    $request = $query->fetch();
    if (!$request) {
        throw new RequestFailure(404, 'The application could not be found.');
    }
    if ($revisionNumber !== null && (!is_int($revisionNumber) || $revisionNumber !== (int)$request['revision_number'])) {
        throw new RequestFailure(409, 'This application has changed. Refresh the list and review the latest submission.');
    }

    if ($action === 'reset_credentials') {
        if (!in_array($request['request_status'], ['approved', 'revision_required'], true)) {
            throw new RequestFailure(409, 'Temporary credentials are unavailable for this application.');
        }
        $password = bin2hex(random_bytes(12));
        $reset = $pdo->prepare(
            "UPDATE users SET password_hash = ?, password_version = password_version + 1
             WHERE user_id = ? AND must_change_password = TRUE AND account_status = 'active'"
        );
        $reset->execute([password_hash($password, PASSWORD_DEFAULT), $request['created_user_id']]);
        if ($reset->rowCount() !== 1) {
            throw new RequestFailure(409, 'A temporary password is unavailable for this account.');
        }
        $account = $pdo->prepare('SELECT student_number, email FROM users WHERE user_id = ?');
        $account->execute([$request['created_user_id']]);
        $student = $account->fetch();
        $pdo->commit();
        return [
            'studentNumber' => $student['student_number'],
            'schoolEmail' => $student['email'],
            'temporaryPassword' => $password,
        ];
    }

    if ($request['request_status'] !== 'pending') {
        throw new RequestFailure(409, 'This application has already been reviewed.');
    }
    $status = match ($action) {
        'approve' => 'approved',
        'reject' => 'rejected',
        'request_revision' => 'revision_required',
    };
    $revision = $status === 'revision_required';
    $revisionReasons = $revision ? json_encode(validated_revision_reasons($reasons), JSON_THROW_ON_ERROR) : null;
    $credentials = [];
    if ($action === 'approve') {
        $details = json_decode($request['application_details'], true, flags: JSON_THROW_ON_ERROR);
        $choices = registration_choice_ids($request['program_id'], $details);
        $program = $program === '' && count($choices) === 1 ? $choices[0] : $program;
        if (!in_array($program, $choices, true)) {
            throw new RequestFailure(422, 'Select one of the applicant’s program choices.');
        }
        $credentials = approve_registration($pdo, $request, registration_program_id($pdo, $program));
    }
    if ($revision && !$request['created_user_id']) {
        $password = bin2hex(random_bytes(12));
        $credentials = create_applicant_account($pdo, $request, $password, true) + [
            'studentNumber' => null, 'temporaryPassword' => $password,
        ];
    }
    $update = $pdo->prepare(
        'UPDATE student_applications SET request_status = ?, reviewed_by_user_id = ?, reviewed_at = NOW(),
                review_note = ?, created_user_id = ?, revision_reasons = ?, revision_number = revision_number + ?
         WHERE request_id = ?'
    );
    $update->execute([$status, $reviewer, $note ?: null, $credentials['userId'] ?? $request['created_user_id'], $revisionReasons, (int)$revision, $id]);
    if ($action === 'approve') {
        $reviewerQuery = $pdo->prepare('SELECT full_name FROM users WHERE user_id = ?');
        $reviewerQuery->execute([$reviewer]);
        $reviewerName = trim((string)($reviewerQuery->fetchColumn() ?: ''));
        $approvalMessage = $reviewerName !== ''
            ? "Your student profile and overall admission have been approved by Registrar {$reviewerName}. You can now access your student profile."
            : 'Your student profile and overall admission have been approved. You can now access your student profile.';
        create_student_notification(
            $pdo,
            (int)($credentials['userId'] ?? $request['created_user_id']),
            'application_approved:' . $id,
            'Application approved',
            $approvalMessage
        );
    }
    $pdo->commit();
    unset($credentials['userId']);
    return $credentials;
}

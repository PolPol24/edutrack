<?php
declare(strict_types=1);

require_once __DIR__ . '/../session_auth.php';
require_once __DIR__ . '/../profile_edits.php';
require_once __DIR__ . '/../enrollment.php';

function roster_name(array $student): array
{
    return [
        'first_name' => $student['first_name'],
        'middle_name' => $student['middle_name'] ?? '',
        'last_name' => $student['last_name'],
        'name_suffix' => $student['name_suffix'] ?? '',
    ];
}

function roster_entry(int $id, array $name): array
{
    $initial = preg_match('/\p{L}\p{M}*/u', $name['middle_name'], $matches) ? mb_strtoupper($matches[0], 'UTF-8') . '.' : '';
    $givenNames = implode(' ', array_filter([$name['first_name'], $initial, $name['name_suffix']]));
    return ['id' => $id, 'fullName' => $name['last_name'] . ', ' . $givenNames];
}

function registered_student_id(mixed $value): int
{
    $id = filter_var($value, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    if (!$id) {
        throw new RequestFailure(422, 'Choose a registered student.');
    }
    return $id;
}

$method = $_SERVER['REQUEST_METHOD'] ?? '';
$pdo = null;
try {
    require_atlas_role('admin');
    $pdo = rebuild_database();
    if ($method === 'GET' && isset($_GET['id'])) {
        $query = $pdo->prepare(
            "SELECT a.*, u.program_id AS enrolled_program, u.year_level AS enrolled_year, u.student_number
             FROM users u JOIN student_applications a ON a.created_user_id = u.user_id
             WHERE u.user_id = ? AND u.role = 'student' AND u.student_number IS NOT NULL
               AND u.account_status = 'active' AND a.request_status = 'approved'"
        );
        $query->execute([registered_student_id($_GET['id'])]);
        $student = $query->fetch();
        if (!$student) throw new RequestFailure(404, 'This registered student could not be found.');
        respond(200, [
            'values' => profile_edit_values($student),
            'programId' => $student['enrolled_program'] ?? $student['program_id'],
            'yearLevel' => (int)($student['enrolled_year'] ?? $student['year_level']),
            'studentNumber' => $student['student_number'],
            'programs' => catalog_programs($pdo),
        ]);
    }
    if ($method === 'GET') {
        $query = $pdo->query(
            "SELECT u.user_id, a.first_name, a.last_name, p.program_name,
                    JSON_VALUE(a.application_details, '$.middle_name') AS middle_name,
                    JSON_VALUE(a.application_details, '$.name_suffix') AS name_suffix
             FROM users u JOIN student_applications a ON a.created_user_id = u.user_id
             LEFT JOIN programs p ON p.program_id = u.program_id
             WHERE u.role = 'student' AND u.student_number IS NOT NULL AND u.account_status = 'active'
               AND a.request_status = 'approved'"
        );
        respond(200, ['students' => array_map(static fn(array $student) =>
            roster_entry((int)$student['user_id'], roster_name($student)) + [
                'program' => $student['program_name'] ?? '',
            ], $query->fetchAll())]);
    }

    if ($method !== 'PATCH') {
        header('Allow: GET, PATCH');
        throw new RequestFailure(405, 'This request method is unavailable.');
    }
    $body = request_json();
    $id = registered_student_id($body['id'] ?? null);
    $action = $body['action'] ?? '';
    if (!in_array($action, ['edit', 'drop'], true)) {
        throw new RequestFailure(422, 'Choose a student and an action.');
    }

    $pdo->beginTransaction();
    $enrollmentSettings=enrollment_settings($pdo);
    // Match registrar profile edits by locking the application before the account.
    $application = approved_profile_for_edit($pdo, $id);
    $lookup = $pdo->prepare("SELECT account_status, program_id, year_level FROM users WHERE user_id = ? AND role = 'student' AND student_number IS NOT NULL FOR UPDATE");
    $lookup->execute([$id]);
    $account = $lookup->fetch();
    if (!$account) {
        throw new RequestFailure(404, 'This registered student could not be found.');
    }
    if ($account['account_status'] !== 'active') {
        throw new RequestFailure(409, 'This student is already off the roster.');
    }

    if ($action === 'drop') {
        $update = $pdo->prepare("UPDATE users SET account_status = 'suspended', password_version = password_version + 1 WHERE user_id = ?");
        $update->execute([$id]);
        $pdo->commit();
        respond(200, ['id' => $id]);
    }

    $proposed = $body['changes'] ?? null;
    $fields = profile_edit_fields();
    $fields['middle_name']['required'] = false;
    if (!is_array($proposed) || count($proposed) > count($fields)) {
        throw new RequestFailure(422, 'Choose student information to edit.');
    }
    $current = profile_edit_values($application);
    $changes = [];
    foreach ($proposed as $field => $raw) {
        if (!isset($fields[$field])) throw new RequestFailure(422, 'This field cannot be edited here.');
        $value = validated_registration_value($fields[$field], $raw);
        $before = $current[$field] ?? '';
        if ($value !== $before) {
            $changes[] = ['field' => $field, 'before' => $before, 'after' => $value];
        }
    }
    if ($changes) {
        apply_profile_edit($pdo, $application, $changes);
    }
    if (array_key_exists('programId', $body) || array_key_exists('yearLevel', $body)) {
        $program = array_key_exists('programId', $body)
            ? registration_program_id($pdo, input_text($body, 'programId')) : $account['program_id'];
        $year = array_key_exists('yearLevel', $body)
            ? filter_var($body['yearLevel'], FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 4]])
            : $account['year_level'];
        if ($year === false) throw new RequestFailure(422, 'Choose a year level from 1 to 4.');
        $activeTerm=enrollment_term($pdo,$enrollmentSettings);
        if (($program!==$account['program_id'] || (int)$year!==(int)$account['year_level']) && $activeTerm && enrollment_receipt($pdo,$id,(int)$activeTerm['term_id'])) {
            throw new RequestFailure(409,'The student has confirmed enrollment in the active term. Change their program or year when preparing the next term.');
        }
        $pdo->prepare('UPDATE users SET program_id = ?, year_level = ? WHERE user_id = ?')->execute([$program, $year, $id]);
    }
    $pdo->commit();
    respond(200, ['id' => $id]);
} catch (Throwable $error) {
    if ($pdo?->inTransaction()) {
        $pdo->rollBack();
    }
    if ($error instanceof RequestFailure) {
        respond($error->status, ['error' => $error->getMessage()]);
    }
    error_log($error->getMessage());
    respond(500, ['error' => 'The student roster could not be updated. Try again.']);
}

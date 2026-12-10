<?php
declare(strict_types=1);

require_once __DIR__ . '/../session_auth.php';
require_once __DIR__ . '/../course_prerequisite_tables.php';
require_once __DIR__ . '/../programs.php';
require_once __DIR__ . '/../enrollment.php';
require_once __DIR__ . '/../course_instructors.php';
require_once __DIR__ . '/../course_contact_hours.php';
require_once __DIR__ . '/../room_constraints.php';

function course_catalog(PDO $pdo): array
{
    $courses = $pdo->query(
        'SELECT c.course_id, c.course_code, c.course_name, c.course_description, c.credits,
            c.lecture_hours, c.laboratory_hours, c.course_type, c.course_category,
            GROUP_CONCAT(p.program_id ORDER BY p.program_code) AS assigned_programs
         FROM courses c LEFT JOIN course_programs cp ON cp.course_id = c.course_id
         LEFT JOIN programs p ON p.program_id = cp.program_id
         GROUP BY c.course_id, c.course_code, c.course_name, c.course_description, c.credits,
            c.lecture_hours, c.laboratory_hours, c.course_type, c.course_category
         ORDER BY c.course_code'
    )->fetchAll();
    $prerequisites = [];
    $linkQueries = [];
    foreach ([DEFAULT_COURSE_PREREQUISITE_TABLE, ...array_values(COURSE_PREREQUISITE_TABLES)] as $table) {
        $linkQueries[] = "SELECT course_id, program_id, prerequisite_course_id FROM {$table}";
    }
    $links = $pdo->query(implode(' UNION ALL ', $linkQueries) . ' ORDER BY prerequisite_course_id');
    foreach ($links as $link) {
        $prerequisites[$link['course_id']][$link['program_id']][] = (int)$link['prerequisite_course_id'];
    }
    $rules = [];
    foreach ($pdo->query('SELECT course_id, program_id, minimum_year, minimum_credit_percent FROM course_programs') as $rule) {
        $rules[$rule['course_id']][$rule['program_id']] = [
            'minimum_year' => $rule['minimum_year'],
            'minimum_credit_percent' => $rule['minimum_credit_percent'],
            'prerequisite_course_ids' => $prerequisites[$rule['course_id']][$rule['program_id']] ?? [],
        ];
    }
    $instructors = course_instructor_names($pdo);
    foreach ($courses as &$course) {
        $course['credits'] = (float)$course['credits'];
        $course['lecture_hours'] = (float)$course['lecture_hours'];
        $course['laboratory_hours'] = (float)$course['laboratory_hours'];
        $course['program_rules'] = $rules[$course['course_id']] ?? (object)[];
        $course['program_ids'] = $course['assigned_programs'] === null ? [] : explode(',', $course['assigned_programs']);
        $course['instructors'] = $instructors[$course['course_id']] ?? [];
        unset($course['assigned_programs']);
    }
    unset($course);
    return ['courses' => $courses, 'programs' => catalog_programs($pdo)];
}

function validated_course(PDO $pdo, array $body): array
{
    $code = strtoupper(preg_replace('/\\s+/', ' ', input_text($body, 'course_code')));
    if (!preg_match('/^[A-Z0-9][A-Z0-9 -]{0,23}$/D', $code)) {
        throw new RequestFailure(422, 'Enter a course code up to 24 characters using letters, numbers, spaces, or hyphens.');
    }
    $name = input_text($body, 'course_name');
    if ($name === '' || mb_strlen($name, 'UTF-8') > 160 || preg_match('/[\x00-\x1f\x7f]/', $name)) {
        throw new RequestFailure(422, 'Enter a course name of up to 160 characters on one line.');
    }
    $description = str_replace(["\r\n", "\r"], "\n", input_text($body, 'course_description'));
    if (mb_strlen($description, 'UTF-8') > 10000 || preg_match('/[\x00-\x08\x0b-\x1f\x7f]/', $description)) {
        throw new RequestFailure(422, 'Enter a course description of up to 10,000 characters.');
    }
    $programIds = $body['program_ids'] ?? null;
    if (!is_array($programIds) || !array_is_list($programIds) || !$programIds) {
        throw new RequestFailure(422, 'Choose at least one program.');
    }
    $allowed = array_fill_keys(array_column(catalog_programs($pdo), 'program_id'), true);
    foreach ($programIds as $id) {
        if (!is_string($id) || !isset($allowed[$id])) {
            throw new RequestFailure(422, 'Choose programs from the program list.');
        }
    }
    $credits = $body['credits'] ?? null;
    $creditsText = is_int($credits) ? (string)$credits : (is_string($credits) ? trim($credits) : '');
    if ($creditsText === '' || !preg_match('/^\d{1,3}$/D', $creditsText)) {
        throw new RequestFailure(422, 'Enter credits as a whole number from 0 to 999 (decimals are not allowed).');
    }
    return [[$code, $name, $description, $creditsText], array_unique($programIds)];
}

function rule_threshold(array $body, string $key, int $maximum, string $label): ?int
{
    $value = $body[$key] ?? null;
    if ($value === null || $value === '') return null;
    $number = filter_var($value, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => $maximum]]);
    if ($number === false) throw new RequestFailure(422, "Enter a valid {$label}.");
    return $number;
}

function save_course_prerequisites(PDO $pdo, int $id, array $body): void
{
    $program = input_text($body, 'program_id');
    $year = rule_threshold($body, 'minimum_year', 4, 'year level from 1 to 4');
    $percent = rule_threshold($body, 'minimum_credit_percent', 100, 'credit percentage from 1 to 100');
    $requested = $body['prerequisite_course_ids'] ?? null;
    if (!is_array($requested) || !array_is_list($requested)) {
        throw new RequestFailure(422, 'Choose prerequisites from the course catalog.');
    }
    $selected = [];
    foreach ($requested as $value) {
        $prerequisite = filter_var($value, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 4294967295]]);
        if ($prerequisite === false) {
            throw new RequestFailure(422, 'Choose prerequisites from the course catalog.');
        }
        $selected[$prerequisite] = $prerequisite;
    }
    lock_course($pdo, $id);
    $assignment = $pdo->prepare(
        'SELECT program_id FROM course_programs WHERE course_id = ? AND program_id = ? FOR UPDATE'
    );
    $assignment->execute([$id, $program]);
    $programId = $assignment->fetchColumn();
    if ($programId === false) {
        throw new RequestFailure(422, 'Choose a program assigned to this course.');
    }
    $program = $programId;
    $table = COURSE_PREREQUISITE_TABLES[$program] ?? DEFAULT_COURSE_PREREQUISITE_TABLE;
    $pending = array_values($selected);
    $visited = [];
    $lookup = $pdo->prepare("SELECT prerequisite_course_id FROM {$table} WHERE course_id = ? AND program_id = ? FOR UPDATE");
    while ($pending) {
        $prerequisite = (int)array_pop($pending);
        if ($prerequisite === $id) {
            throw new RequestFailure(422, 'This prerequisite would create a circular dependency.');
        }
        if (isset($visited[$prerequisite])) {
            continue;
        }
        $visited[$prerequisite] = true;
        lock_course($pdo, $prerequisite, true);
        $lookup->execute([$prerequisite, $program]);
        array_push($pending, ...$lookup->fetchAll(PDO::FETCH_COLUMN));
    }
    $pdo->prepare("DELETE FROM {$table} WHERE course_id = ? AND program_id = ?")->execute([$id, $program]);
    $insert = $pdo->prepare("INSERT INTO {$table} (course_id, program_id, prerequisite_course_id) VALUES (?, ?, ?)");
    foreach ($selected as $prerequisite) {
        $insert->execute([$id, $program, $prerequisite]);
    }
    $pdo->prepare('UPDATE course_programs SET minimum_year = ?, minimum_credit_percent = ? WHERE course_id = ? AND program_id = ?')
        ->execute([$year, $percent, $id, $program]);
}

function lock_course(PDO $pdo, int $id, bool $isPrerequisite = false): void
{
    $query = $pdo->prepare('SELECT 1 FROM courses WHERE course_id = ? FOR UPDATE');
    $query->execute([$id]);
    if (!$query->fetchColumn()) {
        throw $isPrerequisite
            ? new RequestFailure(422, 'A selected prerequisite is no longer in the course catalog.')
            : new RequestFailure(404, 'This course is no longer in the catalog.');
    }
}

function save_course(PDO $pdo, array $body, ?int $id): int
{
    [$values, $programs] = validated_course($pdo, $body);
    $hours = validated_course_contact_hours($body);
    $category = array_key_exists('course_category', $body)
        ? normalize_course_category((string)$body['course_category'], $values[0])
        : ($id === null ? infer_course_category($values[0]) : null);
    $pdo->beginTransaction();
    enrollment_settings($pdo);
    if ($id === null) {
        $insert = $pdo->prepare('INSERT INTO courses (course_code, course_name, course_description, credits, course_category) VALUES (?, ?, ?, ?, ?)');
        $insert->execute([...$values, $category ?? infer_course_category($values[0])]);
        $id = (int)$pdo->lastInsertId();
    } else {
        lock_course($pdo, $id);
        $update = $pdo->prepare('UPDATE courses SET course_code = ?, course_name = ?, course_description = ?, credits = ?, course_category = COALESCE(?, course_category) WHERE course_id = ?');
        $update->execute([...$values, $category, $id]);
        $placeholders = implode(', ', array_fill(0, count($programs), '?'));
        $required=$pdo->prepare("SELECT 1 FROM checklist_courses cc JOIN reference_checklists rc USING(checklist_id) WHERE cc.course_id=? AND rc.program_id NOT IN ({$placeholders}) LIMIT 1");
        $required->execute([$id,...$programs]);
        if ($required->fetchColumn()) throw new RequestFailure(409,'This program assignment is required by a reference checklist and cannot be removed.');
        $clear = $pdo->prepare("DELETE FROM course_programs WHERE course_id = ? AND program_id NOT IN ({$placeholders})");
        $clear->execute([$id, ...$programs]);
    }
    $assign = $pdo->prepare(
        'INSERT INTO course_programs (course_id, program_id) VALUES (?, ?)
         ON DUPLICATE KEY UPDATE program_id = VALUES(program_id)'
    );
    foreach ($programs as $program) {
        $assign->execute([$id, $program]);
    }
    if (array_key_exists('instructors', $body)) replace_course_instructors($pdo, $id, $body['instructors']);
    if ($hours !== null) {
        $pdo->prepare("UPDATE courses SET lecture_hours = ?, laboratory_hours = ?, contact_hours_source = 'manual' WHERE course_id = ?")
            ->execute([...$hours, $id]);
    }
    $pdo->commit();
    return $id;
}

$method = $_SERVER['REQUEST_METHOD'] ?? '';
$pdo = null;
try {
    $registrarView = ($_GET['view'] ?? '') === 'registrar';
    require_atlas_role($registrarView ? 'registrar' : 'admin');
    if ($registrarView && !in_array($method, ['GET', 'PATCH'], true)) {
        header('Allow: GET, PATCH');
        throw new RequestFailure(405, 'Registrars can only view courses and edit their prerequisites.');
    }
    $pdo = rebuild_database();
    if ($method === 'GET') {
        respond(200, course_catalog($pdo));
    }
    if (!in_array($method, ['POST', 'PATCH', 'DELETE'], true)) {
        header('Allow: GET, POST, PATCH, DELETE');
        throw new RequestFailure(405, 'This request method is unavailable.');
    }

    $body = request_json();
    if ($method === 'POST') {
        respond(201, ['course_id' => save_course($pdo, $body, null)]);
    }

    $id = filter_var($body['course_id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 4294967295]]);
    if (!$id) {
        throw new RequestFailure(422, 'Choose a course.');
    }
    if ($method === 'PATCH' && ($registrarView || ($_GET['view'] ?? '') === 'rules')) {
        $pdo->beginTransaction();
        enrollment_settings($pdo);
        save_course_prerequisites($pdo, $id, $body);
        $pdo->commit();
        respond(200, ['course_id' => $id]);
    }
    if ($method === 'DELETE') {
        $pdo->beginTransaction();
        enrollment_settings($pdo);
        $delete = $pdo->prepare('DELETE FROM courses WHERE course_id = ?');
        $delete->execute([$id]);
        if (!$delete->rowCount()) {
            throw new RequestFailure(404, 'This course is no longer in the catalog.');
        }
        $pdo->commit();
        respond(200, ['course_id' => $id]);
    }

    respond(200, ['course_id' => save_course($pdo, $body, $id)]);
} catch (Throwable $error) {
    if ($pdo?->inTransaction()) {
        $pdo->rollBack();
    }
    if ($error instanceof RequestFailure) {
        respond($error->status, ['error' => $error->getMessage()]);
    }
    $databaseError = $error instanceof PDOException ? (int)($error->errorInfo[1] ?? 0) : 0;
    if ($databaseError === 1062) {
        respond(409, ['error' => 'A course with that code already exists. Edit its program assignments to share it.']);
    }
    if ($databaseError === 1451) {
        respond(409, ['error' => 'This course is referenced by prerequisites, a checklist, or enrollment history and cannot be deleted.']);
    }
    if (in_array($databaseError, [1205, 1213], true)) {
        respond(409, ['error' => 'The catalog changed while saving. Please try again.']);
    }
    error_log($error->getMessage());
    respond(500, ['error' => 'The course catalog is temporarily unavailable.']);
}

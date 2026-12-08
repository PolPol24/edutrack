<?php
declare(strict_types=1);
require_once __DIR__ . '/../session_auth.php';
require_once __DIR__ . '/../programs.php';
require_once __DIR__ . '/../enrollment.php';
require_once __DIR__ . '/../masterlist.php';
require_once __DIR__ . '/../section_deletion.php';

$pdo = null;
try {
    $viewer = atlas_session_account();
    if (!$viewer) throw new RequestFailure(401, 'Please sign in to continue.');
    require_atlas_role($viewer['role'] === 'registrar' ? 'registrar' : 'admin');
    $pdo = rebuild_database();
    $method = $_SERVER['REQUEST_METHOD'] ?? '';
    if ($method === 'GET') {
        $activeTerm = enrollment_term($pdo, $pdo->query('SELECT * FROM academic_settings WHERE settings_id = 1')->fetch());
        $activeTermId = $activeTerm ? (int)$activeTerm['term_id'] : 0;
        $sections = $pdo->query("SELECT s.*, CONCAT(p.program_code, '-', s.year_level, s.section_letter) AS name,
            (SELECT COUNT(*) FROM student_sections ss WHERE ss.section_id = s.section_id) AS students
            FROM sections s JOIN programs p ON p.program_id = s.program_id WHERE s.is_active = TRUE ORDER BY p.program_code, s.year_level, s.section_letter")->fetchAll();
        $studentQuery = $pdo->prepare("SELECT u.user_id, u.full_name, u.student_number, u.program_id, u.year_level, ss.section_id,
                a.first_name, a.last_name, JSON_VALUE(a.application_details, '$.middle_name') AS middle_name,
                JSON_VALUE(a.application_details, '$.name_suffix') AS name_suffix,
                EXISTS (SELECT 1 FROM enrollment_submissions es WHERE es.student_user_id = u.user_id AND es.term_id = ?) AS has_confirmed_enrollment
            FROM users u LEFT JOIN student_sections ss ON ss.student_user_id = u.user_id
            LEFT JOIN student_applications a ON a.created_user_id = u.user_id
            WHERE u.role = 'student' AND u.account_status = 'active' AND u.student_number IS NOT NULL
            ORDER BY u.full_name");
        $studentQuery->execute([$activeTermId]);
        $students = $studentQuery->fetchAll();
        foreach ($students as &$student) {
            $student['masterlist_name'] = masterlist_student_name($student);
            $student['has_confirmed_enrollment'] = (bool)$student['has_confirmed_enrollment'];
            unset($student['first_name'], $student['last_name'], $student['middle_name'], $student['name_suffix']);
        }
        unset($student);
        respond(200, ['sections' => $sections, 'programs' => catalog_programs($pdo), 'students' => $students]);
    }
    if (!in_array($method, ['POST', 'PATCH', 'DELETE'], true)) throw new RequestFailure(405, 'This request method is unavailable.');
    $body = request_json();
    $id = filter_var($body['section_id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    $pdo->beginTransaction();
    $enrollmentSettings=enrollment_settings($pdo);
    if ($method !== 'POST') {
        $query = $pdo->prepare('SELECT * FROM sections WHERE section_id = ? AND is_active = TRUE FOR UPDATE');
        $query->execute([$id ?: 0]);
        $section = $query->fetch();
        if (!$section) throw new RequestFailure(404, 'This section could not be found.');
    }
    $dropResult = null;
    if ($method === 'DELETE') {
        delete_atlas_section($pdo, $section, (int)$viewer['user_id']);
    } elseif (($body['action'] ?? '') === 'drop' && $method === 'PATCH') {
        $studentId = filter_var($body['student_user_id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
        if (!$studentId) throw new RequestFailure(422, 'Choose a student from this masterlist.');
        $activeTerm = enrollment_term($pdo, $enrollmentSettings);
        $dropResult = drop_student_from_section($pdo, $section, (int)$studentId, $activeTerm, (int)$viewer['user_id']);
    } elseif (($body['action'] ?? '') === 'assign' && $method === 'PATCH') {
        $studentId = filter_var($body['student_user_id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
        $query = $pdo->prepare("SELECT program_id, year_level FROM users WHERE user_id = ? AND role = 'student'
            AND account_status = 'active' AND student_number IS NOT NULL FOR UPDATE");
        $query->execute([$studentId ?: 0]);
        $student = $query->fetch();
        if (!$student || $student['program_id'] !== $section['program_id'] || (int)$student['year_level'] !== (int)$section['year_level']) {
            throw new RequestFailure(422, 'Choose a student in this program and year level.');
        }
        $activeTerm=enrollment_term($pdo,$enrollmentSettings);
        $receipt=$activeTerm ? enrollment_receipt($pdo,(int)$studentId,(int)$activeTerm['term_id']) : null;
        if ($receipt && (int)$receipt['plan']['section_id']!==(int)$id) throw new RequestFailure(409,'This student has confirmed enrollment for the current term. Their section assignment is locked.');
        $pdo->prepare('INSERT INTO student_sections(student_user_id, section_id) VALUES (?, ?)
            ON DUPLICATE KEY UPDATE section_id = VALUES(section_id)')->execute([$studentId, $id]);
    } else {
        $program = input_text($body, 'program_id');
        $year = filter_var($body['year_level'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 4]]);
        $letter = strtoupper(input_text($body, 'section_letter'));
        if (!$year || !preg_match('/^[A-Z]$/D', $letter)) throw new RequestFailure(422, 'Choose a year from 1 to 4 and a section letter from A to Z.');
        $query = $pdo->prepare('SELECT program_id FROM programs WHERE program_id = ?');
        $query->execute([$program]);
        $program = $query->fetchColumn();
        if ($program === false) throw new RequestFailure(422, 'Choose an available program.');
        if ($method === 'POST') {
            $pdo->prepare('INSERT INTO sections(program_id, year_level, section_letter) VALUES (?, ?, ?)')->execute([$program, $year, $letter]);
        } else {
            $query = $pdo->prepare('SELECT COUNT(*) FROM student_sections WHERE section_id = ?');
            $query->execute([$id]);
            if ($query->fetchColumn() && ($section['program_id'] !== $program || (int)$section['year_level'] !== $year)) {
                throw new RequestFailure(409, 'Move assigned students before changing this section’s program or year level.');
            }
            if ($section['program_id'] !== $program || (int)$section['year_level'] !== $year || $section['section_letter'] !== $letter) {
                $history = $pdo->prepare('SELECT EXISTS (SELECT 1 FROM enrollment_submissions WHERE section_id = ?)
                    OR EXISTS (SELECT 1 FROM enrollments e JOIN course_offerings co ON co.offering_id = e.offering_id WHERE co.section_id = ?)');
                $history->execute([$id, $id]);
                if ($history->fetchColumn()) throw new RequestFailure(409, 'This section has enrollment history. Create a new section to use a different program, year, or letter.');
            }
            $pdo->prepare('UPDATE sections SET program_id = ?, year_level = ?, section_letter = ? WHERE section_id = ?')->execute([$program, $year, $letter, $id]);
        }
    }
    $pdo->commit();
    respond(200, array_merge(['message' => 'Section saved.'], $dropResult ?? []));
} catch (Throwable $error) {
    if ($pdo?->inTransaction()) $pdo->rollBack();
    if ($error instanceof RequestFailure) respond($error->status, ['error' => $error->getMessage()]);
    if ($error instanceof PDOException && (int)($error->errorInfo[1] ?? 0) === 1062) respond(409, ['error' => 'This section already exists.']);
    error_log($error->getMessage());
    respond(500, ['error' => 'Unable to update sections.']);
}

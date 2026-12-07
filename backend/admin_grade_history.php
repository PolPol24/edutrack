<?php
declare(strict_types=1);
require_once __DIR__ . '/grades.php';

function admin_grade_history(PDO $pdo, array $settings, ?int $studentId): array
{
    $students = $pdo->query("SELECT u.user_id AS student_id, u.full_name AS name, u.student_number,
        p.program_code, CONCAT(p.program_code, '-', s.year_level, s.section_letter) AS section_name
        FROM users u LEFT JOIN programs p ON p.program_id = u.program_id
        LEFT JOIN student_sections ss ON ss.student_user_id = u.user_id
        LEFT JOIN sections s ON s.section_id = ss.section_id AND s.is_active = TRUE
        WHERE u.role = 'student' AND u.student_number IS NOT NULL ORDER BY u.full_name, u.student_number")->fetchAll();
    $student = null;
    if ($studentId !== null) {
        $student = array_column($students, null, 'student_id')[$studentId] ?? null;
        if (!$student) throw new RequestFailure(404, 'This student record could not be found.');
    }
    $terms = $pdo->prepare('SELECT * FROM academic_terms WHERE (academic_year_start, semester) <= (?, ?)
        ORDER BY academic_year_start DESC, semester DESC');
    $terms->execute([$settings['academic_year_start'] ?? 0, $settings['semester'] ?? 0]);
    $courses = [];
    if ($student) {
        $query = $pdo->prepare('SELECT c.course_id, COALESCE(cc.display_code, c.course_code) AS course_code,
            COALESCE(cc.display_title, c.course_name) AS course_name FROM courses c
            JOIN course_programs cp ON cp.course_id = c.course_id JOIN users u ON u.program_id = cp.program_id
            LEFT JOIN reference_checklists rc ON rc.program_id = u.program_id
            LEFT JOIN checklist_courses cc ON cc.checklist_id = rc.checklist_id AND cc.course_id = c.course_id
            WHERE u.user_id = ? ORDER BY course_code');
        $query->execute([$studentId]);
        $courses = $query->fetchAll();
    }
    return ['students' => $students, 'student' => $student, 'terms' => $terms->fetchAll(),
        'courses' => $courses, 'grades' => ATLAS_GRADE_REMARKS,
        'results' => $student ? student_grade_history($pdo, $studentId) : []];
}

function save_admin_grade_history(PDO $pdo, array $settings, int $adminId, array $body): array
{
    $action = $body['action'] ?? '';
    $studentId = filter_var($body['student_id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    $grade = $action === 'history_remove' ? null : input_text($body, 'grade');
    if (!$studentId || !in_array($action, ['history_add', 'history_edit', 'history_remove'], true)
        || ($grade !== null && !isset(ATLAS_GRADE_REMARKS[$grade]))) {
        throw new RequestFailure(422, 'Choose a student and a grade from the grading scale.');
    }
    $query = $pdo->prepare("SELECT user_id, program_id FROM users WHERE user_id = ? AND role = 'student'
        AND student_number IS NOT NULL FOR UPDATE");
    $query->execute([$studentId]);
    $student = $query->fetch();
    if (!$student) throw new RequestFailure(404, 'This student record could not be found.');
    if ($action === 'history_add') {
        $courseId = filter_var($body['course_id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
        $termId = filter_var($body['term_id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
        if (!$courseId || !$termId) throw new RequestFailure(422, 'Choose a course and academic term.');
        $query = $pdo->prepare('SELECT 1 FROM course_programs WHERE course_id = ? AND program_id = ?');
        $query->execute([$courseId, $student['program_id']]);
        if (!$query->fetchColumn()) throw new RequestFailure(422, 'Choose a course in this student’s program.');
        $query = $pdo->prepare('SELECT 1 FROM academic_terms WHERE term_id = ? AND (academic_year_start, semester) <= (?, ?)');
        $query->execute([$termId, $settings['academic_year_start'] ?? 0, $settings['semester'] ?? 0]);
        if (!$query->fetchColumn()) throw new RequestFailure(422, 'Choose the current term or an earlier academic term.');
        $query = $pdo->prepare('SELECT * FROM student_course_results WHERE student_user_id = ? AND course_id = ? AND term_id = ? FOR UPDATE');
        $query->execute([$studentId, $courseId, $termId]);
        if ($query->fetch()) throw new RequestFailure(409, 'A grade already exists for this course and term. Edit the existing result.');
        $result = ['final_grade' => null, 'result_status' => null, 'recorded_by_user_id' => null, 'recorded_at' => null];
    } else {
        $resultId = filter_var($body['result_id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
        if (!$resultId) throw new RequestFailure(422, 'Choose a grade history record.');
        $query = $pdo->prepare('SELECT * FROM student_course_results WHERE result_id = ? AND student_user_id = ? FOR UPDATE');
        $query->execute([$resultId, $studentId]);
        $result = $query->fetch();
        if (!$result) throw new RequestFailure(404, 'This grade history record could not be found. Refresh the history.');
        foreach (['final_grade' => 'expected_grade', 'result_status' => 'expected_remark', 'recorded_at' => 'expected_recorded_at'] as $column => $expected) {
            if (!array_key_exists($expected, $body) || $result[$column] !== $body[$expected]) {
                throw new RequestFailure(409, 'The grade changed. Refresh the history and review the current result.');
            }
        }
        $courseId = (int)$result['course_id'];
        $termId = (int)$result['term_id'];
    }
    $query = $pdo->prepare('SELECT enrollment_id FROM enrollments WHERE student_user_id = ? AND course_id = ? AND term_id = ? FOR UPDATE');
    $query->execute([$studentId, $courseId, $termId]);
    $enrollmentId = $query->fetchColumn();
    if ($enrollmentId) {
        return write_enrollment_grade($pdo, $adminId, lock_grade_enrollment($pdo, (int)$enrollmentId), $grade, $action);
    }
    $remark = $grade === null ? null : ATLAS_GRADE_REMARKS[$grade];
    if ($grade === null) {
        $pdo->prepare('DELETE FROM student_course_results WHERE result_id = ?')->execute([$result['result_id']]);
    } else {
        $pdo->prepare('INSERT INTO student_course_results
            (student_user_id, course_id, term_id, final_grade, result_status, recorded_by_user_id)
            VALUES (?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE final_grade = VALUES(final_grade),
            result_status = VALUES(result_status), recorded_by_user_id = VALUES(recorded_by_user_id), recorded_at = NOW()')
            ->execute([$studentId, $courseId, $termId, $grade, $remark, $adminId]);
    }
    enrollment_audit($pdo, $adminId, $studentId, $action, [
        'course_id' => $courseId, 'term_id' => $termId, 'previous_grade' => $result['final_grade'],
        'previous_remark' => $result['result_status'], 'previous_recorded_by' => $result['recorded_by_user_id'],
        'previous_recorded_at' => $result['recorded_at'], 'grade' => $grade, 'remark' => $remark,
    ]);
    return ['grade' => $grade, 'remark' => $remark];
}

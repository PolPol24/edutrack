<?php
declare(strict_types=1);

require_once __DIR__ . '/enrollment.php';
require_once __DIR__ . '/masterlist.php';
require_once __DIR__ . '/academic_promotion.php';

const ATLAS_GRADE_REMARKS = [
    '1.00' => 'passed', '1.25' => 'passed', '1.50' => 'passed', '1.75' => 'passed',
    '2.00' => 'passed', '2.50' => 'passed', '2.75' => 'passed', '3.00' => 'passed',
    '5.00' => 'failed', 'INC' => 'incomplete', 'D' => 'dropped',
];

function prepare_academic_term_advance(PDO $pdo, array $current, int $adminId, array $body): array
{
    $term = enrollment_term($pdo, $current);
    if (!$term) throw new RequestFailure(409, 'Save an initial academic year and semester before advancing.');
    $year = (int)$term['academic_year_start'];
    $semester = (int)$term['semester'];
    if (($body['expected_year'] ?? null) !== $year || ($body['expected_semester'] ?? null) !== $semester) {
        throw new RequestFailure(409, 'The academic term has changed. Reload the configuration before advancing.');
    }
    $nextYear = $year + (int)($semester === 3);
    if ($nextYear > 9998) throw new RequestFailure(422, 'The academic year cannot exceed 9998.');

    // The caller holds the academic settings lock through the term change and grade write.
    $insert = $pdo->prepare("INSERT INTO student_course_results
        (student_user_id, course_id, term_id, result_status, final_grade, recorded_by_user_id)
        SELECT e.student_user_id, e.course_id, e.term_id, 'incomplete', 'INC', ?
        FROM enrollments e LEFT JOIN student_course_results r ON r.student_user_id = e.student_user_id
            AND r.course_id = e.course_id AND r.term_id = e.term_id
        WHERE e.term_id = ? AND e.status = 'approved' AND r.result_id IS NULL");
    $insert->execute([$adminId, $term['term_id']]);
    $count = $insert->rowCount();
    if ($count > 0) {
        enrollment_audit($pdo, $adminId, null, 'ungraded_courses_marked_inc', [
            'term_id' => (int)$term['term_id'], 'count' => $count,
        ]);
    }
    $advance = [
        'year' => $nextYear, 'semester' => $semester % 3 + 1, 'incomplete_grades_created' => $count,
        'course_enrollment_status' => 'ongoing', 'admission_status' => 'ongoing', 'grade_submission_open' => false,
    ];
    if ($semester === 3) $advance += promote_atlas_academic_year($pdo, $term, $adminId);
    return $advance;
}

function registrar_grade_roster(PDO $pdo, array $settings, bool $isAdmin = false, ?int $termId = null): array
{
    $activeTerm = enrollment_term($pdo, $settings);
    $term = $activeTerm;
    $terms = [];
    if ($isAdmin) {
        $terms = $pdo->query('SELECT t.* FROM academic_terms t WHERE EXISTS (
            SELECT 1 FROM enrollment_submissions es WHERE es.term_id = t.term_id)
            ORDER BY t.academic_year_start DESC, t.semester DESC')->fetchAll();
        if ($activeTerm && !in_array($activeTerm['term_id'], array_column($terms, 'term_id'), true)) array_unshift($terms, $activeTerm);
        if ($termId !== null) {
            $term = array_column($terms, null, 'term_id')[$termId] ?? null;
            if (!$term) throw new RequestFailure(404, 'No grade roster is available for this term.');
        }
        $term ??= $terms[0] ?? null;
    }
    $sections = $pdo->query("SELECT s.section_id, s.year_level, s.is_active, p.program_id, p.program_code, p.program_name,
        CONCAT(p.program_code, '-', s.year_level, s.section_letter) AS section_name
        FROM sections s JOIN programs p ON p.program_id = s.program_id
        ORDER BY p.program_code, s.year_level, s.section_letter")->fetchAll();
    $currentRoster = !$term || ($activeTerm && (int)$term['term_id'] === (int)$activeTerm['term_id']);
    $nameColumns = "u.user_id AS student_id, u.full_name, u.student_number, a.first_name, a.last_name,
        JSON_VALUE(a.application_details, '$.middle_name') AS middle_name,
        JSON_VALUE(a.application_details, '$.name_suffix') AS name_suffix";
    $students = [];
    if ($currentRoster) {
        $assigned = $pdo->prepare("SELECT ss.section_id, {$nameColumns}
            FROM student_sections ss JOIN users u ON u.user_id = ss.student_user_id
            LEFT JOIN student_applications a ON a.created_user_id = u.user_id
            WHERE u.role = 'student' AND u.account_status = 'active' AND u.student_number IS NOT NULL
                AND (a.request_status IS NULL OR a.request_status = 'approved')
                AND NOT EXISTS (SELECT 1 FROM enrollment_submissions es WHERE es.student_user_id = u.user_id AND es.term_id = ?)");
        $assigned->execute([$term['term_id'] ?? null]);
        foreach ($assigned as $student) {
            $students[$student['section_id']][$student['student_id']] = grade_masterlist_entry($student);
        }
    }
    $rows = [];
    if ($term) {
        $includeIncomplete = $isAdmin ? '' : "OR (e.status = 'approved' AND r.final_grade = 'INC'
            AND (t.academic_year_start < ? OR (t.academic_year_start = ? AND t.semester < ?)))";
        $query = $pdo->prepare("SELECT e.enrollment_id, e.status, es.section_id, {$nameColumns},
            COALESCE(cc.display_code, c.course_code) AS course_code,
            COALESCE(cc.display_title, c.course_name) AS course_name,
            CONCAT(p.program_code, '-', teaching.year_level, teaching.section_letter) AS teaching_section,
            r.final_grade, r.result_status, t.academic_year_start, t.semester, i.full_name AS instructor_name
            FROM enrollments e JOIN course_offerings co USING(offering_id)
            JOIN enrollment_submissions es ON es.submission_id = e.submission_id
            JOIN sections teaching ON teaching.section_id = co.section_id
            JOIN programs p ON p.program_id = teaching.program_id
            JOIN users u ON u.user_id = e.student_user_id JOIN courses c ON c.course_id = e.course_id
            JOIN academic_terms t ON t.term_id = e.term_id
            LEFT JOIN instructors i ON i.instructor_id = co.instructor_id
            LEFT JOIN student_applications a ON a.created_user_id = u.user_id
            LEFT JOIN reference_checklists rc ON rc.program_id = teaching.program_id
            LEFT JOIN checklist_courses cc ON cc.checklist_id = rc.checklist_id AND cc.course_id = e.course_id
            LEFT JOIN student_course_results r ON r.student_user_id = e.student_user_id
                AND r.course_id = e.course_id AND r.term_id = e.term_id
            WHERE (e.term_id = ? AND e.status IN ('approved', 'graded'))
              {$includeIncomplete}
            ORDER BY es.section_id, u.user_id, t.academic_year_start DESC, t.semester DESC, course_code");
        $query->execute($isAdmin ? [$term['term_id']] : [$term['term_id'], $term['academic_year_start'], $term['academic_year_start'], $term['semester']]);
        $rows = $query->fetchAll();
        foreach ($rows as &$row) {
            $students[$row['section_id']][$row['student_id']] = grade_masterlist_entry($row);
            unset($row['first_name'], $row['last_name'], $row['middle_name'], $row['name_suffix'], $row['full_name'], $row['student_number']);
        }
        unset($row);
    }
    foreach ($sections as &$section) {
        $section['students'] = array_values($students[$section['section_id']] ?? []);
        usort($section['students'], static fn(array $a, array $b): int => [$a['name'], $a['student_number']] <=> [$b['name'], $b['student_number']]);
    }
    unset($section);
    $sections = array_values(array_filter($sections, static fn(array $section): bool => (bool)$section['students']
        || ($currentRoster && (bool)$section['is_active'])));
    return ['open' => (bool)$settings['grade_submission_open'], 'term' => $term, 'terms' => $terms,
        'grades' => ATLAS_GRADE_REMARKS, 'sections' => $sections, 'rows' => $rows];
}

function grade_masterlist_entry(array $student): array
{
    return ['student_id' => (int)$student['student_id'], 'student_number' => $student['student_number'],
        'name' => masterlist_student_name($student)];
}

function save_registrar_grade(PDO $pdo, array $settings, int $registrarId, array $body): array
{
    if (!(bool)$settings['grade_submission_open']) throw new RequestFailure(409, 'Grade submission is closed.');
    $term = enrollment_term($pdo, $settings);
    if (!$term) throw new RequestFailure(409, 'Configure the current academic term before submitting grades.');
    $enrollmentId = filter_var($body['enrollment_id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    $grade = input_text($body, 'grade');
    $remark = ATLAS_GRADE_REMARKS[$grade] ?? null;
    if (!$enrollmentId || !$remark) throw new RequestFailure(422, 'Choose an enrolled course and a grade from the grading scale.');

    $enrollment = lock_grade_enrollment($pdo, $enrollmentId);
    $isCurrentTerm = (int)$enrollment['term_id'] === (int)$term['term_id'];
    $isEarlierTerm = [(int)$enrollment['academic_year_start'], (int)$enrollment['semester']]
        < [(int)$term['academic_year_start'], (int)$term['semester']];
    if (!$isCurrentTerm && !($isEarlierTerm && $enrollment['final_grade'] === 'INC')) {
        throw new RequestFailure(409, 'Only current enrollments and unresolved prior incomplete grades can be graded.');
    }
    if ($enrollment['status'] === 'graded' && $enrollment['final_grade'] === $grade) {
        return ['grade' => $grade, 'remark' => $remark, 'status' => 'graded'];
    }
    if ($enrollment['status'] !== 'approved') throw new RequestFailure(409, 'This enrollment is no longer active for grade submission.');
    if ($enrollment['final_grade'] === $grade) return ['grade' => $grade, 'remark' => $remark, 'status' => 'approved'];
    return write_enrollment_grade($pdo, $registrarId, $enrollment, $grade, 'grade_submitted');
}

function correct_enrollment_grade(PDO $pdo, int $adminId, array $body): array
{
    $action = $body['action'] ?? '';
    $enrollmentId = filter_var($body['enrollment_id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    $grade = $action === 'edit' ? input_text($body, 'grade') : null;
    if (!$enrollmentId || !in_array($action, ['edit', 'remove'], true) || ($grade !== null && !isset(ATLAS_GRADE_REMARKS[$grade]))) {
        throw new RequestFailure(422, 'Choose an enrollment and a valid grade correction.');
    }
    $enrollment = lock_grade_enrollment($pdo, $enrollmentId);
    if ($enrollment['final_grade'] === null || $enrollment['status'] === 'cancelled') {
        throw new RequestFailure(409, 'There is no submitted grade to correct for this enrollment.');
    }
    if ($enrollment['final_grade'] !== ($body['expected_grade'] ?? null)) {
        throw new RequestFailure(409, 'The grade changed. Refresh the roster and review the current grade.');
    }
    if ($grade === $enrollment['final_grade']) {
        return ['grade' => $grade, 'remark' => $enrollment['result_status'], 'status' => $enrollment['status']];
    }
    return write_enrollment_grade($pdo, $adminId, $enrollment, $grade, $grade === null ? 'grade_removed' : 'grade_corrected');
}

function lock_grade_enrollment(PDO $pdo, int $enrollmentId): array
{
    $query = $pdo->prepare('SELECT e.*, t.academic_year_start, t.semester, r.final_grade, r.result_status,
        r.recorded_by_user_id, r.recorded_at
        FROM enrollments e JOIN academic_terms t USING(term_id)
        LEFT JOIN student_course_results r ON r.student_user_id = e.student_user_id
            AND r.course_id = e.course_id AND r.term_id = e.term_id
        WHERE e.enrollment_id = ? FOR UPDATE');
    $query->execute([$enrollmentId]);
    $enrollment = $query->fetch();
    if (!$enrollment) throw new RequestFailure(404, 'This enrollment could not be found.');
    return $enrollment;
}

function write_enrollment_grade(PDO $pdo, int $actorId, array $enrollment, ?string $grade, string $action): array
{
    $remark = $grade === null ? null : ATLAS_GRADE_REMARKS[$grade];
    $enrollmentId = (int)$enrollment['enrollment_id'];
    $studentId = (int)$enrollment['student_user_id'];
    if ($grade === null) {
        $pdo->prepare('DELETE FROM student_course_results WHERE student_user_id = ? AND course_id = ? AND term_id = ?')
            ->execute([$studentId, $enrollment['course_id'], $enrollment['term_id']]);
    } else {
        $pdo->prepare('INSERT INTO student_course_results
            (student_user_id, course_id, term_id, result_status, final_grade, recorded_by_user_id)
            VALUES (?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE result_status = VALUES(result_status),
            final_grade = VALUES(final_grade), recorded_by_user_id = VALUES(recorded_by_user_id), recorded_at = NOW()')
            ->execute([$studentId, $enrollment['course_id'], $enrollment['term_id'], $remark, $grade, $actorId]);
    }
    $status = $enrollment['status'] === 'cancelled' ? 'cancelled'
        : ($remark === null || $remark === 'incomplete' ? 'approved' : 'graded');
    if ($status !== $enrollment['status']) {
        $pdo->prepare('UPDATE enrollments SET status = ? WHERE enrollment_id = ?')->execute([$status, $enrollmentId]);
    }
    enrollment_audit($pdo, $actorId, $studentId, $action, [
        'enrollment_id' => $enrollmentId, 'term_id' => (int)$enrollment['term_id'],
        'course_id' => (int)$enrollment['course_id'], 'previous_grade' => $enrollment['final_grade'],
        'previous_remark' => $enrollment['result_status'], 'grade' => $grade, 'remark' => $remark,
        'previous_recorded_by' => $enrollment['recorded_by_user_id'], 'previous_recorded_at' => $enrollment['recorded_at'],
        'previous_enrollment_status' => $enrollment['status'], 'enrollment_status' => $status,
    ]);
    return ['grade' => $grade, 'remark' => $remark, 'status' => $status];
}

function student_grade_history(PDO $pdo, int $studentId): array
{
    $query = $pdo->prepare('SELECT r.result_id, r.course_id, r.term_id, r.recorded_at, COALESCE(cc.display_code, c.course_code) AS course_code,
        COALESCE(cc.display_title, c.course_name) AS course_name, r.final_grade, r.result_status,
        COALESCE(home.year_level, cc.year_level) AS year_level, t.academic_year_start, t.semester, i.full_name AS instructor_name
        FROM student_course_results r JOIN users u ON u.user_id = r.student_user_id
        JOIN courses c USING(course_id) JOIN academic_terms t USING(term_id)
        LEFT JOIN enrollments e ON e.student_user_id = r.student_user_id AND e.course_id = r.course_id AND e.term_id = r.term_id
        LEFT JOIN enrollment_submissions es ON es.student_user_id = r.student_user_id AND es.term_id = r.term_id
        LEFT JOIN sections home ON home.section_id = es.section_id
        LEFT JOIN course_offerings co ON co.offering_id = e.offering_id LEFT JOIN sections s ON s.section_id = co.section_id
        LEFT JOIN instructors i ON i.instructor_id = co.instructor_id
        LEFT JOIN reference_checklists rc ON rc.program_id = COALESCE(s.program_id, u.program_id)
        LEFT JOIN checklist_courses cc ON cc.checklist_id = rc.checklist_id AND cc.course_id = r.course_id
        WHERE r.student_user_id = ? ORDER BY t.academic_year_start DESC, t.semester DESC, course_code');
    $query->execute([$studentId]);
    return $query->fetchAll();
}

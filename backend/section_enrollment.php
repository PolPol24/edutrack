<?php
declare(strict_types=1);

function section_enrollment_plan(PDO $pdo, array $term, string $programId, int $yearLevel, string $section): array
{
    $termId = (int)$term['term_id'];
    $sectionCode = $term['program_code'] . '-' . $yearLevel . '-' . $section;
    $semester = $term['term_name'] === '1st semester' ? 1 : 2;
    $curriculum = $pdo->prepare(
        'SELECT c.course_id, c.course_code, c.units, co.offering_id, co.offering_status, co.capacity
         FROM program_courses pc
         JOIN courses c ON c.course_id = pc.course_id AND c.course_status = \'active\'
         LEFT JOIN course_offerings co ON co.course_id = c.course_id AND co.term_id = :term_id
           AND co.section_code = :section_code
         WHERE pc.program_id = :program_id AND pc.recommended_year = :year_level
           AND pc.recommended_semester = :semester AND pc.is_required = 1
         ORDER BY c.course_code'
    );
    $curriculum->execute([
        'term_id' => $termId,
        'section_code' => $sectionCode,
        'program_id' => $programId,
        'year_level' => $yearLevel,
        'semester' => $semester,
    ]);
    $courses = $curriculum->fetchAll();
    $curriculumReady = array_sum(array_column($courses, 'units')) >= 21;

    $roster = $pdo->prepare(
        'SELECT u.user_id, u.full_name, u.student_number, u.email
         FROM student_section_assignments a JOIN users u ON u.user_id = a.student_user_id
         WHERE a.term_id = :term_id AND a.section_code = :section
           AND u.program_id = :program_id AND u.year_level = :year_level
           AND u.role = \'student\' AND u.student_status = \'active\' AND u.account_status = \'active\'
         ORDER BY u.student_number, u.user_id'
    );
    $roster->execute(['term_id' => $termId, 'section' => $section, 'program_id' => $programId, 'year_level' => $yearLevel]);

    $previousRequests = $pdo->prepare(
        'SELECT co.course_id, e.enrollment_status
         FROM enrollments e JOIN course_offerings co ON co.offering_id = e.offering_id
         WHERE e.student_user_id = :student_user_id AND co.term_id = :term_id
           AND (co.section_code = :section_code OR e.enrollment_status IN (\'pending\', \'approved\'))
         ORDER BY FIELD(e.enrollment_status, \'approved\', \'pending\', \'rejected\', \'cancelled\'), e.enrollment_id'
    );
    $seatsLeft = [];
    foreach ($courses as $course) {
        if ($course['offering_status'] === 'open') {
            $id = (int)$course['offering_id'];
            $seatsLeft[$id] = (int)$course['capacity'] - reserved_enrollment_seats($pdo, $id);
        }
    }

    $rows = [];
    foreach ($roster->fetchAll() as $student) {
        $studentId = (int)$student['user_id'];
        $hasDocuments = $yearLevel !== 1 || is_demo_student_account((string)$student['email'])
            || student_has_enrollment_documents($pdo, $studentId);
        $previousRequests->execute(['student_user_id' => $studentId, 'term_id' => $termId, 'section_code' => $sectionCode]);
        $previousByCourse = [];
        foreach ($previousRequests->fetchAll() as $request) {
            $previousByCourse[$request['course_id']] ??= $request['enrollment_status'];
        }
        foreach ($courses as $course) {
            $offeringId = (int)$course['offering_id'];
            $reason = match (true) {
                isset($previousByCourse[$course['course_id']]) => 'Existing request is ' . $previousByCourse[$course['course_id']] . '.',
                !$curriculumReady => 'The curriculum has fewer than 21 units.',
                !$hasDocuments => 'Registration documents are missing.',
                $course['offering_status'] !== 'open' => 'No open offering for this section.',
                $seatsLeft[$offeringId] <= 0 => 'The offering is full.',
                default => null,
            };
            if ($reason === null) {
                $seatsLeft[$offeringId]--;
            }
            $rows[] = [
                'student_user_id' => $studentId,
                'student_number' => $student['student_number'],
                'student_name' => $student['full_name'],
                'offering_id' => $offeringId,
                'course_code' => $course['course_code'],
                'skip_reason' => $reason,
            ];
        }
    }
    return $rows;
}

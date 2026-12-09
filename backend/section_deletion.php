<?php
declare(strict_types=1);
require_once __DIR__ . '/enrollment.php';

// The caller holds the academic settings and section locks for this transaction.
function delete_atlas_section(PDO $pdo, array $section, int $actorId): void
{
    $id = (int)$section['section_id'];
    $query = $pdo->prepare('SELECT offering_id FROM course_offerings WHERE section_id = ? FOR UPDATE');
    $query->execute([$id]);
    $offeringIds = array_fill_keys(array_map('intval', $query->fetchAll(PDO::FETCH_COLUMN)), true);

    // A retake can be taught here while its student belongs to a different section.
    $query = $pdo->prepare('SELECT es.* FROM enrollment_submissions es WHERE es.section_id <> ?
        AND EXISTS (SELECT 1 FROM enrollments e JOIN course_offerings co USING(offering_id)
            WHERE e.submission_id = es.submission_id AND co.section_id = ?) FOR UPDATE');
    $query->execute([$id, $id]);
    $otherSubmissions = $query->fetchAll();

    $query = $pdo->prepare('DELETE e FROM enrollments e
        JOIN enrollment_submissions es ON es.submission_id = e.submission_id
        JOIN course_offerings co ON co.offering_id = e.offering_id
        WHERE es.section_id = ? OR co.section_id = ?');
    $query->execute([$id, $id]);
    $removedEnrollments = $query->rowCount();
    $query = $pdo->prepare('DELETE FROM enrollment_submissions WHERE section_id = ?');
    $query->execute([$id]);
    $removedSubmissions = $query->rowCount();

    // Keep the other section's confirmation and remaining courses consistent.
    $remaining = $pdo->prepare('SELECT offering_id, credits FROM enrollments WHERE submission_id = ?');
    $update = $pdo->prepare('UPDATE enrollment_submissions SET plan_json = ?, total_credits = ? WHERE submission_id = ?');
    foreach ($otherSubmissions as $submission) {
        $remaining->execute([$submission['submission_id']]);
        $courses = $remaining->fetchAll();
        $retained = array_fill_keys(array_map('intval', array_column($courses, 'offering_id')), true);
        $plan = json_decode($submission['plan_json'], true, flags: JSON_THROW_ON_ERROR);
        foreach (['approved', 'retakes'] as $group) {
            $plan[$group] = array_values(array_filter($plan[$group] ?? [],
                static fn(array $course): bool => isset($retained[(int)($course['offering_id'] ?? 0)])));
        }
        if (!isset($retained[(int)($plan['advance_course']['offering_id'] ?? 0)])) $plan['advance_course'] = null;
        $plan['total_credits'] = round(array_sum(array_column($courses, 'credits')), 2);
        unset($plan['conditional_plan_hash']);
        $update->execute([json_encode($plan, JSON_THROW_ON_ERROR), $plan['total_credits'], $submission['submission_id']]);
    }

    // Delete abandoned previews, and invalidate ones retained by another confirmation.
    // This also prevents an old confirmation retry from recreating removed enrollment.
    $previews = $pdo->query('SELECT preview_id, plan_json FROM enrollment_previews FOR UPDATE')->fetchAll();
    $removePreview = $pdo->prepare('DELETE p FROM enrollment_previews p
        LEFT JOIN enrollment_submissions es ON es.preview_id = p.preview_id
        WHERE p.preview_id = ? AND es.submission_id IS NULL');
    $invalidatePreview = $pdo->prepare('UPDATE enrollment_previews SET expires_at = DATE_SUB(NOW(), INTERVAL 1 SECOND),
        plan_hash = ? WHERE preview_id = ?');
    $invalidatedPreviews = 0;
    foreach ($previews as $preview) {
        $plan = json_decode($preview['plan_json'], true, flags: JSON_THROW_ON_ERROR);
        $referencesSection = (int)($plan['section_id'] ?? 0) === $id;
        foreach (['approved', 'retakes', 'blocked', 'dropped', 'advance_options'] as $group) {
            foreach ($plan[$group] ?? [] as $course) {
                if (isset($offeringIds[(int)($course['offering_id'] ?? 0)])) $referencesSection = true;
            }
        }
        if (isset($offeringIds[(int)($plan['advance_course']['offering_id'] ?? 0)])) $referencesSection = true;
        if (!$referencesSection) continue;
        $removePreview->execute([$preview['preview_id']]);
        if (!$removePreview->rowCount()) {
            $invalidatePreview->execute([hash('sha256', random_bytes(32)), $preview['preview_id']]);
        }
        $invalidatedPreviews++;
    }
    // Remove attendance audit logs, attendance records, sessions, and class meetings
    // belonging to this section's offerings so FK RESTRICT constraints do not block deletion.
    $removedMeetings = 0;
    if ($offeringIds) {
        $pdo->prepare('DELETE al FROM attendance_audit_logs al
            JOIN attendance_records ar ON ar.attendance_id = al.attendance_id
            JOIN attendance_sessions s ON s.session_id = ar.session_id
            JOIN class_meetings cm ON cm.meeting_id = s.meeting_id
            JOIN course_offerings co ON co.offering_id = cm.offering_id
            WHERE co.section_id = ?')->execute([$id]);
        $pdo->prepare('DELETE ar FROM attendance_records ar
            JOIN attendance_sessions s ON s.session_id = ar.session_id
            JOIN class_meetings cm ON cm.meeting_id = s.meeting_id
            JOIN course_offerings co ON co.offering_id = cm.offering_id
            WHERE co.section_id = ?')->execute([$id]);
        $pdo->prepare('DELETE s FROM attendance_sessions s
            JOIN class_meetings cm ON cm.meeting_id = s.meeting_id
            JOIN course_offerings co ON co.offering_id = cm.offering_id
            WHERE co.section_id = ?')->execute([$id]);
        $deleteMeetings = $pdo->prepare('DELETE cm FROM class_meetings cm
            JOIN course_offerings co ON co.offering_id = cm.offering_id
            WHERE co.section_id = ?');
        $deleteMeetings->execute([$id]);
        $removedMeetings = $deleteMeetings->rowCount();
    }
    $query = $pdo->prepare('DELETE FROM course_offerings WHERE section_id = ?');
    $query->execute([$id]);
    $removedOfferings = $query->rowCount();
    $query = $pdo->prepare('DELETE FROM student_sections WHERE section_id = ?');
    $query->execute([$id]);
    $removedAssignments = $query->rowCount();
    $pdo->prepare('DELETE FROM sections WHERE section_id = ?')->execute([$id]);
    enrollment_audit($pdo, $actorId, null, 'section_deleted', [
        'section_id' => $id, 'program_id' => $section['program_id'],
        'year_level' => (int)$section['year_level'], 'section_letter' => $section['section_letter'],
        'removed_offerings' => $removedOfferings, 'removed_meetings' => $removedMeetings,
        'removed_enrollments' => $removedEnrollments,
        'removed_submissions' => $removedSubmissions, 'removed_assignments' => $removedAssignments,
        'invalidated_previews' => $invalidatedPreviews, 'updated_other_submissions' => count($otherSubmissions),
    ]);
}

// Drops a student from a section. If they have a confirmed enrollment in the active term,
// cancels that current-term enrollment atomically as long as no grades or attendance exist yet.
// The caller holds the academic settings and section locks for this transaction.
function drop_student_from_section(PDO $pdo, array $section, int $studentId, ?array $activeTerm, int $actorId): array
{
    $sectionId = (int)$section['section_id'];
    $assigned = $pdo->prepare('SELECT 1 FROM student_sections WHERE section_id = ? AND student_user_id = ? FOR UPDATE');
    $assigned->execute([$sectionId, $studentId]);
    if (!$assigned->fetchColumn()) {
        throw new RequestFailure(409, 'This student is no longer assigned to this section. Refresh the masterlist.');
    }

    $cancelledSubmissionId = null;
    $removedEnrollments = 0;
    $removedDroppedCourses = 0;
    $removedPreviews = 0;
    $termId = $activeTerm ? (int)$activeTerm['term_id'] : null;

    if ($termId !== null) {
        $subQuery = $pdo->prepare('SELECT submission_id FROM enrollment_submissions WHERE student_user_id = ? AND term_id = ? FOR UPDATE');
        $subQuery->execute([$studentId, $termId]);
        $submissionId = $subQuery->fetchColumn();
        if ($submissionId !== false) {
            $submissionId = (int)$submissionId;
            $hasGrades = $pdo->prepare("SELECT EXISTS (
                    SELECT 1 FROM enrollments WHERE submission_id = ? AND status = 'graded'
                ) OR EXISTS (
                    SELECT 1 FROM student_course_results WHERE student_user_id = ? AND term_id = ?
                )");
            $hasGrades->execute([$submissionId, $studentId, $termId]);
            if ($hasGrades->fetchColumn()) {
                throw new RequestFailure(409, 'This student already has recorded grades for the current term and cannot be dropped from the section.');
            }

            $hasAttendance = $pdo->prepare('SELECT EXISTS (
                    SELECT 1 FROM attendance_records ar
                    JOIN attendance_sessions s ON s.session_id = ar.session_id
                    JOIN class_meetings cm ON cm.meeting_id = s.meeting_id
                    JOIN course_offerings co ON co.offering_id = cm.offering_id
                    WHERE ar.student_user_id = ? AND co.term_id = ?
                )');
            $hasAttendance->execute([$studentId, $termId]);
            if ($hasAttendance->fetchColumn()) {
                throw new RequestFailure(409, 'This student already has attendance records for the current term and cannot be dropped from the section.');
            }

            $deleteEnrollments = $pdo->prepare('DELETE FROM enrollments WHERE submission_id = ?');
            $deleteEnrollments->execute([$submissionId]);
            $removedEnrollments = $deleteEnrollments->rowCount();

            $deleteDropped = $pdo->prepare('DELETE FROM enrollment_dropped_courses WHERE submission_id = ?');
            $deleteDropped->execute([$submissionId]);
            $removedDroppedCourses = $deleteDropped->rowCount();

            $pdo->prepare('DELETE FROM enrollment_submissions WHERE submission_id = ?')->execute([$submissionId]);
            $cancelledSubmissionId = $submissionId;
        }

        // Remove any unconfirmed or previously used previews for this student in the active term
        // so stale previews tied to the old section cannot be replayed.
        $deletePreviews = $pdo->prepare('DELETE p FROM enrollment_previews p
            LEFT JOIN enrollment_submissions es ON es.preview_id = p.preview_id
            WHERE p.student_user_id = ? AND p.term_id = ? AND es.submission_id IS NULL');
        $deletePreviews->execute([$studentId, $termId]);
        $removedPreviews = $deletePreviews->rowCount();
    }

    $pdo->prepare('DELETE FROM student_sections WHERE section_id = ? AND student_user_id = ?')->execute([$sectionId, $studentId]);

    enrollment_audit($pdo, $actorId, $studentId, 'section_student_dropped', [
        'section_id' => $sectionId,
        'term_id' => $termId,
        'cancelled_submission_id' => $cancelledSubmissionId,
        'removed_enrollments' => $removedEnrollments,
        'removed_dropped_courses' => $removedDroppedCourses,
        'removed_previews' => $removedPreviews,
    ]);

    return [
        'enrollment_cancelled' => $cancelledSubmissionId !== null,
        'removed_enrollments' => $removedEnrollments,
    ];
}

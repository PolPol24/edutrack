<?php
declare(strict_types=1);

require_once __DIR__ . '/../session_auth.php';

$method = $_SERVER['REQUEST_METHOD'] ?? '';
if ($method !== 'GET') {
    header('Allow: GET');
    respond(405, ['error' => 'Use GET to load dashboard information.']);
}

try {
    $viewer = atlas_session_account();
    if (!$viewer) {
        throw new RequestFailure(401, 'Please sign in to continue.');
    }
    session_write_close();

    $pdo = rebuild_database();
    $pdo->exec("SET time_zone = '+08:00'");

    $settings = $pdo->query(
        'SELECT academic_year_start, semester, course_enrollment_status, admission_status, grade_submission_open
         FROM academic_settings WHERE settings_id = 1'
    )->fetch();

    $termId = null;
    if ($settings && $settings['academic_year_start'] !== null && $settings['semester'] !== null) {
        $termStmt = $pdo->prepare(
            'SELECT term_id FROM academic_terms WHERE academic_year_start = ? AND semester = ?'
        );
        $termStmt->execute([(int)$settings['academic_year_start'], (int)$settings['semester']]);
        $found = $termStmt->fetchColumn();
        if ($found !== false) {
            $termId = (int)$found;
        }
    }

    $academic = [
        'academic_year_start' => $settings && $settings['academic_year_start'] !== null ? (int)$settings['academic_year_start'] : null,
        'semester' => $settings && $settings['semester'] !== null ? (int)$settings['semester'] : null,
        'course_enrollment_status' => $settings['course_enrollment_status'] ?? 'closed',
        'admission_status' => $settings['admission_status'] ?? 'closed',
        'grade_submission_open' => (bool)($settings['grade_submission_open'] ?? false),
        'term_id' => $termId,
    ];

    $role = (string)$viewer['role'];
    $userId = (int)$viewer['user_id'];
    $now = new DateTimeImmutable('now', new DateTimeZone('Asia/Manila'));
    $todayDay = strtolower($now->format('l'));
    $todayDate = $now->format('Y-m-d');

    if ($role === 'student') {
        $metaStmt = $pdo->prepare(
            'SELECT u.student_number, u.year_level, p.program_code, p.program_name
             FROM users u LEFT JOIN programs p ON p.program_id = u.program_id
             WHERE u.user_id = ?'
        );
        $metaStmt->execute([$userId]);
        $meta = $metaStmt->fetch() ?: [];

        $enrolledCourses = 0;
        $enrolledCredits = 0.0;
        if ($termId !== null) {
            $enrStmt = $pdo->prepare(
                "SELECT COUNT(*) AS courses, COALESCE(SUM(credits), 0) AS credits
                 FROM enrollments
                 WHERE student_user_id = ? AND term_id = ? AND status IN ('approved', 'graded')"
            );
            $enrStmt->execute([$userId, $termId]);
            $enr = $enrStmt->fetch();
            $enrolledCourses = (int)($enr['courses'] ?? 0);
            $enrolledCredits = (float)($enr['credits'] ?? 0);
        }

        $passedStmt = $pdo->prepare(
            "SELECT COUNT(DISTINCT r.course_id) AS passed_courses,
                    COALESCE(SUM(c.credits), 0) AS passed_credits
             FROM (
                SELECT DISTINCT course_id FROM student_course_results
                WHERE student_user_id = ? AND result_status = 'passed'
             ) r
             JOIN courses c ON c.course_id = r.course_id"
        );
        $passedStmt->execute([$userId]);
        $passed = $passedStmt->fetch();

        $unresolvedStmt = $pdo->prepare(
            "SELECT COUNT(DISTINCT r.course_id)
             FROM student_course_results r
             WHERE r.student_user_id = ? AND r.result_status IN ('failed', 'incomplete', 'dropped')
               AND NOT EXISTS (
                   SELECT 1 FROM student_course_results p
                   WHERE p.student_user_id = r.student_user_id
                     AND p.course_id = r.course_id
                     AND p.result_status = 'passed'
               )"
        );
        $unresolvedStmt->execute([$userId]);
        $unresolvedIssues = (int)$unresolvedStmt->fetchColumn();

        $attStmt = $pdo->prepare(
            "SELECT COUNT(*) AS total,
                    SUM(attendance_status = 'present') AS present_cnt,
                    SUM(attendance_status = 'late') AS late_cnt,
                    SUM(attendance_status = 'absent') AS absent_cnt,
                    SUM(attendance_status = 'excused') AS excused_cnt
             FROM attendance_records WHERE student_user_id = ?"
        );
        $attStmt->execute([$userId]);
        $att = $attStmt->fetch() ?: [];
        $attTotal = (int)($att['total'] ?? 0);
        $attPresent = (int)($att['present_cnt'] ?? 0);
        $attLate = (int)($att['late_cnt'] ?? 0);
        $attAbsent = (int)($att['absent_cnt'] ?? 0);
        $attExcused = (int)($att['excused_cnt'] ?? 0);
        $attRate = $attTotal > 0 ? round((($attPresent + $attLate) / $attTotal) * 100, 1) : null;

        $faceStmt = $pdo->prepare('SELECT template_status FROM compreface_student_faces WHERE student_user_id = ?');
        $faceStmt->execute([$userId]);
        $faceStatus = $faceStmt->fetchColumn();
        $faceStatus = is_string($faceStatus) ? $faceStatus : 'not_enrolled';

        $unreadStmt = $pdo->prepare('SELECT COUNT(*) FROM student_notifications WHERE user_id = ? AND seen_at IS NULL');
        $unreadStmt->execute([$userId]);
        $unreadNotifications = (int)$unreadStmt->fetchColumn();

        $notifStmt = $pdo->prepare(
            'SELECT notification_id, title, message, created_at, seen_at
             FROM student_notifications
             WHERE user_id = ?
             ORDER BY notification_id DESC LIMIT 4'
        );
        $notifStmt->execute([$userId]);
        $recentNotifications = $notifStmt->fetchAll();

        $todayClasses = [];
        if ($termId !== null && in_array($todayDay, ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'], true)) {
            $schedStmt = $pdo->prepare(
                "SELECT c.course_code, c.course_name, cm.session_type, cm.start_time, cm.end_time, cm.room,
                        COALESCE(NULLIF(co.instructor_name, ''), i.full_name) AS instructor_name
                 FROM enrollments e
                 JOIN course_offerings co ON co.offering_id = e.offering_id
                 JOIN courses c ON c.course_id = co.course_id
                 JOIN class_meetings cm ON cm.offering_id = co.offering_id
                 LEFT JOIN instructors i ON i.instructor_id = co.instructor_id
                 WHERE e.student_user_id = ? AND e.term_id = ? AND e.status = 'approved'
                   AND co.schedule_published = 1 AND cm.is_active = 1 AND cm.day_of_week = ?
                 ORDER BY cm.start_time"
            );
            $schedStmt->execute([$userId, $termId, $todayDay]);
            $todayClasses = $schedStmt->fetchAll();
        }

        respond(200, [
            'role' => 'student',
            'academic' => $academic,
            'student' => [
                'student_number' => $meta['student_number'] ?? null,
                'year_level' => isset($meta['year_level']) && $meta['year_level'] !== null ? (int)$meta['year_level'] : null,
                'program_code' => $meta['program_code'] ?? null,
                'program_name' => $meta['program_name'] ?? null,
                'enrolled_courses' => $enrolledCourses,
                'enrolled_credits' => $enrolledCredits,
                'passed_courses' => (int)($passed['passed_courses'] ?? 0),
                'passed_credits' => (float)($passed['passed_credits'] ?? 0),
                'unresolved_issues' => $unresolvedIssues,
                'attendance' => [
                    'total' => $attTotal,
                    'present' => $attPresent,
                    'late' => $attLate,
                    'absent' => $attAbsent,
                    'excused' => $attExcused,
                    'rate' => $attRate,
                ],
                'face_status' => $faceStatus,
                'unread_notifications' => $unreadNotifications,
                'today_day' => $todayDay,
                'today_classes' => $todayClasses,
                'recent_notifications' => $recentNotifications,
            ],
        ]);
    }

    // Shared operational counts for Registrar and Administrator
    $appCounts = $pdo->query(
        "SELECT SUM(request_status = 'pending') AS pending_cnt,
                SUM(request_status = 'revision_required') AS revision_cnt,
                SUM(request_status = 'approved') AS approved_cnt
         FROM student_applications"
    )->fetch() ?: [];

    $pendingEdits = (int)$pdo->query("SELECT COUNT(*) FROM profile_edit_requests WHERE status = 'pending'")->fetchColumn();

    $activeStudents = (int)$pdo->query(
        "SELECT COUNT(*) FROM users WHERE role = 'student' AND account_status = 'active' AND student_number IS NOT NULL"
    )->fetchColumn();

    $unassignedStudents = (int)$pdo->query(
        "SELECT COUNT(*) FROM users u
         LEFT JOIN student_sections ss ON ss.student_user_id = u.user_id
         WHERE u.role = 'student' AND u.account_status = 'active'
           AND u.student_number IS NOT NULL AND ss.section_id IS NULL"
    )->fetchColumn();

    $activeSections = (int)$pdo->query('SELECT COUNT(*) FROM sections WHERE is_active = TRUE')->fetchColumn();

    $confirmedStudents = 0;
    $termEnrollmentsTotal = 0;
    $termEnrollmentsGraded = 0;
    $termOfferingsTotal = 0;
    $termOfferingsScheduled = 0;
    $termOfferingsNoInstructor = 0;

    if ($termId !== null) {
        $subStmt = $pdo->prepare('SELECT COUNT(DISTINCT student_user_id) FROM enrollment_submissions WHERE term_id = ?');
        $subStmt->execute([$termId]);
        $confirmedStudents = (int)$subStmt->fetchColumn();

        $gradeStmt = $pdo->prepare(
            "SELECT COUNT(*) AS total, SUM(status = 'graded') AS graded
             FROM enrollments WHERE term_id = ? AND status IN ('approved', 'graded')"
        );
        $gradeStmt->execute([$termId]);
        $gRow = $gradeStmt->fetch() ?: [];
        $termEnrollmentsTotal = (int)($gRow['total'] ?? 0);
        $termEnrollmentsGraded = (int)($gRow['graded'] ?? 0);

        $offStmt = $pdo->prepare(
            "SELECT COUNT(*) AS total,
                    SUM(co.schedule_published = 1) AS scheduled,
                    SUM(co.instructor_id IS NULL AND (co.instructor_name IS NULL OR co.instructor_name = '')) AS no_instructor
             FROM course_offerings co
             JOIN sections s ON s.section_id = co.section_id
             WHERE co.term_id = ? AND s.is_active = TRUE"
        );
        $offStmt->execute([$termId]);
        $oRow = $offStmt->fetch() ?: [];
        $termOfferingsTotal = (int)($oRow['total'] ?? 0);
        $termOfferingsScheduled = (int)($oRow['scheduled'] ?? 0);
        $termOfferingsNoInstructor = (int)($oRow['no_instructor'] ?? 0);
    }

    if ($role === 'registrar') {
        $todayAttStmt = $pdo->prepare(
            "SELECT COUNT(*) AS total,
                    SUM(ar.attendance_status = 'present') AS present_cnt,
                    SUM(ar.attendance_status = 'late') AS late_cnt,
                    SUM(ar.attendance_status = 'absent') AS absent_cnt,
                    SUM(ar.attendance_status = 'excused') AS excused_cnt
             FROM attendance_records ar
             JOIN attendance_sessions s ON s.session_id = ar.session_id
             WHERE s.session_date = ?"
        );
        $todayAttStmt->execute([$todayDate]);
        $tAtt = $todayAttStmt->fetch() ?: [];

        $recentApps = $pdo->query(
            "SELECT a.request_id, CONCAT(a.first_name, ' ', a.last_name) AS full_name,
                    p.program_code, a.created_at, a.request_status
             FROM student_applications a
             JOIN programs p ON p.program_id = a.program_id
             WHERE a.request_status IN ('pending', 'revision_required')
             ORDER BY (a.request_status = 'pending') DESC, a.created_at DESC
             LIMIT 5"
        )->fetchAll();

        respond(200, [
            'role' => 'registrar',
            'academic' => $academic,
            'registrar' => [
                'pending_applications' => (int)($appCounts['pending_cnt'] ?? 0),
                'revision_applications' => (int)($appCounts['revision_cnt'] ?? 0),
                'approved_applications' => (int)($appCounts['approved_cnt'] ?? 0),
                'pending_edit_requests' => $pendingEdits,
                'active_students' => $activeStudents,
                'unassigned_students' => $unassignedStudents,
                'confirmed_students' => $confirmedStudents,
                'active_sections' => $activeSections,
                'term_enrollments_total' => $termEnrollmentsTotal,
                'term_enrollments_graded' => $termEnrollmentsGraded,
                'term_enrollments_ungraded' => max(0, $termEnrollmentsTotal - $termEnrollmentsGraded),
                'term_offerings_total' => $termOfferingsTotal,
                'term_offerings_scheduled' => $termOfferingsScheduled,
                'term_offerings_unscheduled' => max(0, $termOfferingsTotal - $termOfferingsScheduled),
                'term_offerings_no_instructor' => $termOfferingsNoInstructor,
                'today_attendance' => [
                    'total' => (int)($tAtt['total'] ?? 0),
                    'present' => (int)($tAtt['present_cnt'] ?? 0),
                    'late' => (int)($tAtt['late_cnt'] ?? 0),
                    'absent' => (int)($tAtt['absent_cnt'] ?? 0),
                    'excused' => (int)($tAtt['excused_cnt'] ?? 0),
                ],
                'recent_applications' => $recentApps,
            ],
        ]);
    }

    // Administrator dashboard summary
    $programsCount = (int)$pdo->query('SELECT COUNT(*) FROM programs WHERE is_active = TRUE')->fetchColumn();
    $coursesCount = (int)$pdo->query('SELECT COUNT(*) FROM courses')->fetchColumn();
    $instructorsCount = (int)$pdo->query('SELECT COUNT(*) FROM instructors')->fetchColumn();

    $roomRow = $pdo->query(
        'SELECT COUNT(*) AS total, SUM(is_laboratory = 1) AS labs, SUM(kiosk_key_hash IS NOT NULL) AS with_key FROM rooms'
    )->fetch() ?: [];

    $faceActive = (int)$pdo->query(
        "SELECT COUNT(*) FROM compreface_student_faces f
         JOIN users u ON u.user_id = f.student_user_id
         WHERE f.template_status = 'active' AND u.account_status = 'active'"
    )->fetchColumn();

    $activeKiosks = (int)$pdo->query("SELECT COUNT(*) FROM attendance_kiosks WHERE kiosk_status = 'active'")->fetchColumn();

    $allAtt = $pdo->query(
        "SELECT COUNT(*) AS total,
                SUM(attendance_status = 'present') AS present_cnt,
                SUM(attendance_status = 'late') AS late_cnt,
                SUM(attendance_status = 'absent') AS absent_cnt,
                SUM(attendance_status = 'excused') AS excused_cnt
         FROM attendance_records"
    )->fetch() ?: [];
    $allAttTotal = (int)($allAtt['total'] ?? 0);
    $allAttPresent = (int)($allAtt['present_cnt'] ?? 0);
    $allAttLate = (int)($allAtt['late_cnt'] ?? 0);
    $allAttRate = $allAttTotal > 0 ? round((($allAttPresent + $allAttLate) / $allAttTotal) * 100, 1) : null;

    $irregularStudents = (int)$pdo->query(
        "SELECT COUNT(*) FROM users u
         WHERE u.role = 'student' AND u.account_status = 'active' AND u.student_number IS NOT NULL
           AND EXISTS (
               SELECT 1 FROM student_course_results r
               WHERE r.student_user_id = u.user_id AND r.result_status IN ('failed', 'incomplete', 'dropped')
                 AND NOT EXISTS (
                     SELECT 1 FROM student_course_results p
                     WHERE p.student_user_id = u.user_id AND p.course_id = r.course_id AND p.result_status = 'passed'
                 )
           )"
    )->fetchColumn();

    $breakdownStmt = $pdo->prepare(
        "SELECT p.program_id, p.program_code, p.program_name,
                (SELECT COUNT(*) FROM users u WHERE u.program_id = p.program_id AND u.role = 'student' AND u.account_status = 'active' AND u.student_number IS NOT NULL) AS students,
                (SELECT COUNT(*) FROM sections s WHERE s.program_id = p.program_id AND s.is_active = TRUE) AS sections,
                (SELECT COUNT(DISTINCT es.student_user_id)
                 FROM enrollment_submissions es
                 JOIN users u2 ON u2.user_id = es.student_user_id
                 WHERE es.term_id = ? AND u2.program_id = p.program_id AND u2.account_status = 'active') AS confirmed
         FROM programs p
         WHERE p.is_active = TRUE
         ORDER BY students DESC, p.program_code ASC"
    );
    $breakdownStmt->execute([$termId ?? 0]);
    $programBreakdown = array_map(static fn(array $r): array => [
        'program_id' => $r['program_id'],
        'program_code' => $r['program_code'],
        'program_name' => $r['program_name'],
        'students' => (int)$r['students'],
        'sections' => (int)$r['sections'],
        'confirmed' => (int)$r['confirmed'],
    ], $breakdownStmt->fetchAll());

    $recentAudit = $pdo->query(
        'SELECT ea.audit_id, ea.action, u.full_name AS actor_name, ea.created_at
         FROM enrollment_audit ea
         JOIN users u ON u.user_id = ea.actor_user_id
         ORDER BY ea.audit_id DESC
         LIMIT 6'
    )->fetchAll();

    respond(200, [
        'role' => 'admin',
        'academic' => $academic,
        'admin' => [
            'active_students' => $activeStudents,
            'unassigned_students' => $unassignedStudents,
            'confirmed_students' => $confirmedStudents,
            'irregular_students' => $irregularStudents,
            'programs_count' => $programsCount,
            'courses_count' => $coursesCount,
            'active_sections_count' => $activeSections,
            'instructors_count' => $instructorsCount,
            'rooms_total' => (int)($roomRow['total'] ?? 0),
            'rooms_labs' => (int)($roomRow['labs'] ?? 0),
            'rooms_with_kiosk_key' => (int)($roomRow['with_key'] ?? 0),
            'term_offerings_total' => $termOfferingsTotal,
            'term_offerings_scheduled' => $termOfferingsScheduled,
            'term_offerings_unscheduled' => max(0, $termOfferingsTotal - $termOfferingsScheduled),
            'term_offerings_no_instructor' => $termOfferingsNoInstructor,
            'face_enrolled_active' => $faceActive,
            'active_kiosks' => $activeKiosks,
            'attendance_total' => $allAttTotal,
            'attendance_present' => $allAttPresent,
            'attendance_late' => $allAttLate,
            'attendance_absent' => (int)($allAtt['absent_cnt'] ?? 0),
            'attendance_excused' => (int)($allAtt['excused_cnt'] ?? 0),
            'attendance_rate' => $allAttRate,
            'pending_applications' => (int)($appCounts['pending_cnt'] ?? 0),
            'revision_applications' => (int)($appCounts['revision_cnt'] ?? 0),
            'pending_edit_requests' => $pendingEdits,
            'program_breakdown' => $programBreakdown,
            'recent_audit' => $recentAudit,
        ],
    ]);
} catch (Throwable $error) {
    if ($error instanceof RequestFailure) {
        respond($error->status, ['error' => $error->getMessage()]);
    }
    error_log('[edutrack-dashboard] ' . $error->getMessage());
    respond(500, ['error' => 'Dashboard summary is temporarily unavailable.']);
}

<?php
declare(strict_types=1);
require_once __DIR__ . '/../session_auth.php';
require_once __DIR__ . '/../enrollment.php';
require_once __DIR__ . '/../course_instructors.php';
require_once __DIR__ . '/../offering_schedules.php';
require_once __DIR__ . '/../schedule_generator.php';

function enrollment_management_catalog(PDO $pdo, array $settings): array
{
    $term=enrollment_term($pdo,$settings);
    $students=$pdo->query("SELECT u.user_id,u.full_name,u.student_number,u.program_id,u.year_level,
        CONCAT(p.program_code,'-',s.year_level,s.section_letter) section_name
        FROM users u LEFT JOIN student_sections ss ON ss.student_user_id=u.user_id
        LEFT JOIN sections s USING(section_id) LEFT JOIN programs p ON p.program_id=u.program_id
        WHERE u.role='student' AND u.account_status='active' AND u.student_number IS NOT NULL ORDER BY u.full_name")->fetchAll();
    $offerings=[];
    if ($term) {
        $hours=offering_contact_hours_columns();
        $query=$pdo->prepare("SELECT co.*,c.course_code,c.course_name,{$hours},i.full_name AS instructor_name,CONCAT(p.program_code,'-',s.year_level,s.section_letter) section_name,
            (SELECT COUNT(*) FROM enrollments e WHERE e.offering_id=co.offering_id AND e.status='approved') enrolled
            FROM course_offerings co JOIN courses c USING(course_id) JOIN sections s USING(section_id) JOIN programs p USING(program_id)
            LEFT JOIN instructors i ON i.instructor_id = co.instructor_id
            WHERE co.term_id=? AND s.is_active=TRUE ORDER BY section_name,c.course_code");
        $query->execute([$term['term_id']]); $offerings=$query->fetchAll();
        if ($offerings) {
            $ids = array_column($offerings, 'offering_id');
            $placeholders = implode(',', array_fill(0, count($ids), '?'));
            $mQuery = $pdo->prepare("SELECT meeting_id, offering_id, session_type, day_of_week, start_time, end_time, room
                FROM class_meetings
                WHERE is_active = 1 AND offering_id IN ({$placeholders})
                ORDER BY FIELD(day_of_week, 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'), start_time");
            $mQuery->execute($ids);
            $byOffering = [];
            foreach ($mQuery->fetchAll() as $meeting) {
                $byOffering[(int)$meeting['offering_id']][] = $meeting;
            }
            foreach ($offerings as &$offering) {
                $offering['meetings'] = !empty($offering['schedule_published'])
                    ? ($byOffering[(int)$offering['offering_id']] ?? [])
                    : [];
            }
            unset($offering);
        }
    }
    $results=[];
    if (isset($_GET['student_user_id'])) {
        $id=filter_var($_GET['student_user_id'],FILTER_VALIDATE_INT,['options'=>['min_range'=>1]]);
        if (!$id) throw new RequestFailure(422,'Choose a student.');
        $query=$pdo->prepare('SELECT r.*, c.course_code, t.academic_year_start, t.semester, i.full_name AS instructor_name
            FROM student_course_results r JOIN courses c USING(course_id) JOIN academic_terms t USING(term_id)
            LEFT JOIN enrollments e ON e.student_user_id=r.student_user_id AND e.course_id=r.course_id AND e.term_id=r.term_id
            LEFT JOIN course_offerings co ON co.offering_id=e.offering_id LEFT JOIN instructors i ON i.instructor_id=co.instructor_id
            WHERE r.student_user_id=? ORDER BY t.academic_year_start DESC,t.semester DESC,c.course_code');
        $query->execute([$id]); $results=$query->fetchAll();
    }
    return ['settings'=>$settings,'term'=>$term,'students'=>$students,'offerings'=>$offerings,'results'=>$results,
        'sections'=>$pdo->query("SELECT s.*,CONCAT(p.program_code,'-',s.year_level,s.section_letter) name FROM sections s JOIN programs p USING(program_id) WHERE s.is_active=TRUE ORDER BY name")->fetchAll(),
        'courses'=>$pdo->query('SELECT c.course_id,c.course_code,c.course_name,c.lecture_hours,c.laboratory_hours,c.course_type,cp.program_id FROM courses c JOIN course_programs cp USING(course_id) ORDER BY c.course_code')->fetchAll(),
        'checklists'=>$pdo->query('SELECT rc.*,p.program_code FROM reference_checklists rc JOIN programs p USING(program_id) ORDER BY p.program_code')->fetchAll()];
}

$pdo=null;
try {
    $actor=require_atlas_role('registrar'); $pdo=rebuild_database();
    $method=$_SERVER['REQUEST_METHOD'] ?? '';
    if (!in_array($method,['GET','POST'],true)) throw new RequestFailure(405,'Use GET or POST.');
    $pdo->beginTransaction(); $settings=enrollment_settings($pdo);
    if ($method==='GET') $result=enrollment_management_catalog($pdo,$settings);
    else {
        $body=request_json(); $action=input_text($body,'action'); $studentId=null;
        $term=enrollment_term($pdo,$settings);
        if (!$term) throw new RequestFailure(409,'Ask the administrator to configure the active academic year and semester first.');
        if ($action==='prepare') {
            $assignment = prepare_curriculum_offerings($pdo, $term);
            $pdo->query('SELECT lock_id FROM scheduling_lock WHERE lock_id=1 FOR UPDATE')->fetch();
            $scheduling = generate_offering_schedules($pdo);
            $scheduledCount = $scheduling['summary']['scheduled_count'];
            $unscheduledCount = $scheduling['summary']['unscheduled_count'];
            $result = [
                'message' => sprintf(
                    '%d offerings prepared, %d existing offerings assigned an instructor, %d schedules automatically generated%s.',
                    $assignment['prepared'],
                    $assignment['staffed'],
                    $scheduledCount,
                    $unscheduledCount > 0 ? " ({$unscheduledCount} still need room/time slots)" : ''
                ),
                'pending_instructors' => $assignment['pending'],
                'scheduling' => $scheduling,
            ];
            $body['assignments'] = $assignment;
            $body['scheduling_summary'] = $scheduling['summary'];
        } elseif ($action==='offering') {
            $section=filter_var($body['section_id'] ?? null,FILTER_VALIDATE_INT,['options'=>['min_range'=>1]]);
            $course=filter_var($body['course_id'] ?? null,FILTER_VALIDATE_INT,['options'=>['min_range'=>1]]);
            $slots=$body['max_slots'] ?? null;
            if ($slots!==null && $slots!=='') $slots=filter_var($slots,FILTER_VALIDATE_INT,['options'=>['min_range'=>1,'max_range'=>65535]]);
            else $slots=null;
            $status=$body['offering_status'] ?? 'open';
            if (!$section || !$course || $slots===false || !in_array($status,['open','closed'],true)) throw new RequestFailure(422,'Choose a course, section, status, and a positive capacity or leave capacity blank.');
            $query=$pdo->prepare("SELECT s.*, c.course_id, c.course_code, CONCAT(p.program_code,'-',s.year_level,s.section_letter) AS section_name,
                co.offering_id FROM sections s JOIN course_programs cp USING(program_id) JOIN programs p USING(program_id)
                JOIN courses c ON c.course_id = cp.course_id LEFT JOIN course_offerings co
                    ON co.course_id = cp.course_id AND co.section_id = s.section_id AND co.term_id = ?
                WHERE s.section_id=? AND cp.course_id=? AND s.is_active=TRUE");
            $query->execute([$term['term_id'],$section,$course]);
            $target = $query->fetch();
            if (!$target) throw new RequestFailure(422,'The course must belong to the section’s program.');
            $assignment = assign_offering_instructors($pdo, (int)$term['term_id'], [$target]);
            if (!$target['offering_id'] && $assignment['pending']) {
                throw new RequestFailure(409, 'No instructor is available for this section. Add eligible instructors to this course in the admin catalog.');
            }
            $query=$pdo->prepare("SELECT COUNT(*) FROM enrollments e JOIN course_offerings co USING(offering_id) WHERE co.section_id=? AND co.course_id=? AND co.term_id=? AND e.status='approved'");
            $query->execute([$section,$course,$term['term_id']]);
            if ($slots!==null && $slots<(int)$query->fetchColumn()) throw new RequestFailure(409,'Capacity cannot be lower than the number already enrolled.');
            $pdo->prepare('UPDATE course_offerings SET max_slots = ?, offering_status = ? WHERE course_id = ? AND section_id = ? AND term_id = ?')
                ->execute([$slots,$status,$course,$section,$term['term_id']]);
            $result=['message'=>'Course offering saved.','pending_instructors'=>$assignment['pending']];
        } elseif ($action==='result') {
            $studentId=filter_var($body['student_user_id'] ?? null,FILTER_VALIDATE_INT,['options'=>['min_range'=>1]]);
            $course=filter_var($body['course_id'] ?? null,FILTER_VALIDATE_INT,['options'=>['min_range'=>1]]);
            $year=filter_var($body['academic_year_start'] ?? null,FILTER_VALIDATE_INT,['options'=>['min_range'=>1900,'max_range'=>9998]]);
            $semester=filter_var($body['semester'] ?? null,FILTER_VALIDATE_INT,['options'=>['min_range'=>1,'max_range'=>3]]);
            $status=input_text($body,'result_status');
            if (!$studentId || !$course || !$year || !$semester || !in_array($status,['passed','failed','incomplete'],true)) throw new RequestFailure(422,'Choose a student, course, prior academic term, and result.');
            enrollment_student($pdo,$studentId);
            if ([$year,$semester] >= [(int)$term['academic_year_start'],(int)$term['semester']]) throw new RequestFailure(422,'Only results from terms before the active enrollment term can be recorded here.');
            $query=$pdo->prepare('SELECT 1 FROM users u JOIN course_programs cp ON cp.program_id=u.program_id WHERE u.user_id=? AND cp.course_id=?');
            $query->execute([$studentId,$course]); if (!$query->fetchColumn()) throw new RequestFailure(422,'Choose a course assigned to the student’s program.');
            $pdo->prepare('INSERT IGNORE INTO academic_terms(academic_year_start,semester) VALUES (?,?)')->execute([$year,$semester]);
            $query=$pdo->prepare('SELECT term_id FROM academic_terms WHERE academic_year_start=? AND semester=?'); $query->execute([$year,$semester]); $resultTerm=$query->fetchColumn();
            $query=$pdo->prepare('SELECT * FROM student_course_results WHERE student_user_id=? AND course_id=? AND term_id=? FOR UPDATE'); $query->execute([$studentId,$course,$resultTerm]); $before=$query->fetch();
            if ($before && $before['final_grade'] !== null) throw new RequestFailure(409, 'This outcome comes from a submitted grade. Use the Grades tab to resolve an incomplete grade.');
            $pdo->prepare('INSERT INTO student_course_results(student_user_id,course_id,term_id,result_status,recorded_by_user_id) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE result_status=VALUES(result_status),recorded_by_user_id=VALUES(recorded_by_user_id),recorded_at=NOW()')
                ->execute([$studentId,$course,$resultTerm,$status,$actor['user_id']]);
            $body['previous_result']=$before ?: null;
            $result=['message'=>'Academic result saved. Unconfirmed enrollment previews will be rechecked.'];
        } elseif ($action==='threshold') {
            $basis=$body['credit_threshold_basis'] ?? ''; $program=input_text($body,'program_id');
            if (!in_array($basis,['passed','attempted'],true)) throw new RequestFailure(422,'Choose passed or attempted credits.');
            $query=$pdo->prepare('SELECT checklist_id FROM reference_checklists WHERE program_id=? FOR UPDATE'); $query->execute([$program]);
            if (!$query->fetchColumn()) throw new RequestFailure(422,'Choose a program with an imported checklist.');
            $query=$pdo->prepare('UPDATE reference_checklists SET credit_threshold_basis=? WHERE program_id=?'); $query->execute([$basis,$program]);
            $result=['message'=>'Credit-threshold policy saved.'];
        } else throw new RequestFailure(422,'Choose a valid enrollment management action.');
        enrollment_audit($pdo,(int)$actor['user_id'],$studentId,'registrar_'.$action,$body);
    }
    $pdo->commit(); respond(200,$result);
} catch (Throwable $error) {
    if ($pdo?->inTransaction()) $pdo->rollBack();
    if ($error instanceof RequestFailure) respond($error->status,['error'=>$error->getMessage()]);
    if ($error instanceof PDOException && in_array((int)($error->errorInfo[1] ?? 0),[1062,1205,1213],true)) respond(409,['error'=>'Enrollment data changed while saving. Please retry.']);
    error_log($error->getMessage()); respond(500,['error'=>'Enrollment management is temporarily unavailable.']);
}

<?php
declare(strict_types=1);
require_once __DIR__ . '/../section_deletion.php';
require_once __DIR__ . '/../grades.php';
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
$pdo = rebuild_database();
$checks = 0;
function verify_deletion(bool $condition, string $label): void {
    global $checks;
    if (!$condition) throw new RuntimeException('FAILED: ' . $label);
    $checks++; echo 'PASS ' . $label . PHP_EOL;
}
try {
    $pdo->beginTransaction(); enrollment_settings($pdo);
    $pdo->exec("UPDATE academic_settings SET academic_year_start=9200, semester=1, course_enrollment_status='ongoing' WHERE settings_id=1");
    $settings = enrollment_settings($pdo);
    $tag = 'DEL' . strtoupper(bin2hex(random_bytes(3)));
    $pdo->prepare('INSERT INTO programs(program_id,program_code,program_name) VALUES (?,?,?)')->execute([$tag,$tag,'Section deletion fixture']);
    $sections = [];
    foreach (['A','B'] as $letter) {
        $pdo->prepare('INSERT INTO sections(program_id,year_level,section_letter) VALUES (?,1,?)')->execute([$tag,$letter]);
        $sections[$letter] = (int)$pdo->lastInsertId();
    }
    $courses = [];
    for ($i=1; $i<=3; $i++) {
        $pdo->prepare("INSERT INTO courses(course_code,course_name,course_description,credits) VALUES (?,?,'',3)")->execute([$tag.$i,'Deletion fixture '.$i]);
        $courses[$i] = (int)$pdo->lastInsertId();
        $pdo->prepare('INSERT INTO course_programs(course_id,program_id) VALUES (?,?)')->execute([$courses[$i],$tag]);
    }
    $terms = [];
    foreach ([[9200,1],[9199,3]] as [$year,$semester]) {
        $pdo->prepare('INSERT IGNORE INTO academic_terms(academic_year_start,semester) VALUES (?,?)')->execute([$year,$semester]);
        $query=$pdo->prepare('SELECT term_id FROM academic_terms WHERE academic_year_start=? AND semester=?'); $query->execute([$year,$semester]);
        $terms[] = (int)$query->fetchColumn();
    }
    $students = [];
    foreach (['A','B'] as $letter) {
        $pdo->prepare("INSERT INTO users(full_name,email,password_hash,role,student_number,program_id,year_level)
            VALUES (?,?,'test-only','student',?,?,1)")->execute(['Section deletion fixture',$tag.$letter.'@example.invalid',(string)random_int(900000000,999999999),$tag]);
        $students[$letter] = (int)$pdo->lastInsertId();
        $pdo->prepare('INSERT INTO student_sections(student_user_id,section_id) VALUES (?,?)')->execute([$students[$letter],$sections[$letter]]);
    }
    $admin=(int)$pdo->query("SELECT user_id FROM users WHERE role='admin' ORDER BY user_id LIMIT 1")->fetchColumn();
    $offering = static function (string $letter, int $course, int $term) use ($pdo,$sections,$courses): array {
        $pdo->prepare('INSERT INTO course_offerings(course_id,section_id,term_id) VALUES (?,?,?)')->execute([$courses[$course],$sections[$letter],$term]);
        return ['offering_id'=>(int)$pdo->lastInsertId(),'course_id'=>$courses[$course],'course_code'=>'Fixture '.$course,
            'course_title'=>'Deletion fixture','credits'=>3,'is_retake'=>false,'teaching_section'=>$letter,'reasons'=>[]];
    };
    $a1=$offering('A',1,$terms[0]); $a2=$offering('A',2,$terms[0]);
    $b1=$offering('B',1,$terms[0]); $b3=$offering('B',3,$terms[0]); $oldA=$offering('A',1,$terms[1]);
    // Attach a published class meeting, kiosk, attendance session, and attendance record to section A
    // to ensure FK RESTRICT chains in attendance/scheduling are cleaned up atomically.
    $roomNo = 'RM-' . $tag;
    $pdo->prepare('INSERT INTO rooms(room_number,room_name,is_laboratory) VALUES (?,?,0)')->execute([$roomNo,'Deletion room']);
    $pdo->prepare("INSERT INTO class_meetings(offering_id,day_of_week,start_time,end_time,room,session_type,is_active) VALUES (?,'monday','08:00:00','10:00:00',?,'lecture',1)")->execute([$a1['offering_id'],$roomNo]);
    $meetingId = (int)$pdo->lastInsertId();
    $pdo->prepare("INSERT INTO attendance_kiosks(room,kiosk_name,secret_hash,kiosk_status) VALUES (?,'Test Kiosk',?,'active')")->execute([$roomNo,hash('sha256',$tag)]);
    $kioskId = (int)$pdo->lastInsertId();
    $pdo->prepare("INSERT INTO attendance_sessions(meeting_id,kiosk_id,session_date,starts_at,ends_at,attendance_deadline,grace_minutes) VALUES (?,?,'2099-01-05','2099-01-05 08:00:00','2099-01-05 10:00:00','2099-01-05 09:00:00',10)")->execute([$meetingId,$kioskId]);
    $sessionId = (int)$pdo->lastInsertId();
    $pdo->prepare("INSERT INTO attendance_records(session_id,student_user_id,attendance_status,verification_method) VALUES (?,?,'present','staff_verified')")->execute([$sessionId,$students['A']]);
    $attendanceId = (int)$pdo->lastInsertId();
    $pdo->prepare("INSERT INTO attendance_audit_logs(attendance_id,actor_user_id,previous_status,new_status,reason) VALUES (?,?,'absent','present','Fixture audit')")->execute([$attendanceId,$admin]);
    $plan = static fn(string $letter,int $term,array $approved,array $retakes=[]) => [
        'term_id'=>$term,'section_id'=>$sections[$letter],'section'=>$letter,'academic_year'=>'9200–9201','semester'=>1,
        'approved'=>$approved,'retakes'=>$retakes,'blocked'=>[],'completed'=>[],'advance_course'=>null,'advance_options'=>[],
        'total_credits'=>3*(count($approved)+count($retakes)),'plan_hash'=>hash('sha256',json_encode([$letter,$term,$approved,$retakes])),
    ];
    $preview = static function (int $student,array $plan) use ($pdo): string {
        $id=bin2hex(random_bytes(16));
        $pdo->prepare('INSERT INTO enrollment_previews(preview_id,student_user_id,term_id,plan_hash,plan_json,expires_at)
            VALUES (?,?,?,?,?,DATE_ADD(NOW(),INTERVAL 15 MINUTE))')->execute([$id,$student,$plan['term_id'],$plan['plan_hash'],json_encode($plan)]);
        return $id;
    };
    $submission = static function (int $student,array $plan) use ($pdo,$preview): array {
        $previewId=$preview($student,$plan);
        $pdo->prepare('INSERT INTO enrollment_submissions(student_user_id,term_id,section_id,preview_id,idempotency_key,plan_hash,total_credits,plan_json)
            VALUES (?,?,?,?,?,?,?,?)')->execute([$student,$plan['term_id'],$plan['section_id'],$previewId,bin2hex(random_bytes(16)).'-abc',$plan['plan_hash'],$plan['total_credits'],json_encode($plan)]);
        $id=(int)$pdo->lastInsertId();
        save_enrollment_courses($pdo,[...$plan['approved'],...$plan['retakes']],$id,$student,$plan['term_id']);
        return [$id,$previewId];
    };
    [$home,$homePreview]=$submission($students['A'],$plan('A',$terms[0],[$a1,$a2,$b3]));
    [$oldHome,$oldPreview]=$submission($students['A'],$plan('A',$terms[1],[$oldA]));
    $visitorPlan=$plan('B',$terms[0],[$b1],[$a2]);
    [$visitor,$visitorPreview]=$submission($students['B'],$visitorPlan);
    $pendingPreview=$preview($students['B'],$plan('B',$terms[0],[$a1]));
    $unrelatedPreview=$preview($students['B'],$plan('B',$terms[0],[$b1]));
    $pdo->prepare("UPDATE enrollments SET status='cancelled' WHERE submission_id=? AND course_id=?")->execute([$home,$courses[2]]);
    $query=$pdo->prepare('SELECT enrollment_id FROM enrollments WHERE submission_id=? AND course_id=?');
    foreach ([[$home,$courses[3],'2.75'],[$oldHome,$courses[1],'5.00'],[$visitor,$courses[2],'INC']] as [$submissionId,$courseId,$grade]) {
        $query->execute([$submissionId,$courseId]);
        write_enrollment_grade($pdo,$admin,lock_grade_enrollment($pdo,(int)$query->fetchColumn()),$grade,'grade_submitted');
    }
    $query=$pdo->prepare('SELECT * FROM sections WHERE section_id=? FOR UPDATE'); $query->execute([$sections['A']]); $section=$query->fetch();
    $pdo->exec('SAVEPOINT before_section_delete');
    delete_atlas_section($pdo,$section,$admin);
    $pdo->exec('ROLLBACK TO SAVEPOINT before_section_delete');
    $query->execute([$sections['A']]);
    verify_deletion((bool)$query->fetch() && enrollment_receipt($pdo,$students['A'],$terms[0])!==null,'section deletion participates in the caller transaction and rolls back completely');
    delete_atlas_section($pdo,$section,$admin);
    $count=static function (string $table,string $column,int $id) use ($pdo): int {
        $query=$pdo->prepare('SELECT COUNT(*) FROM '.$table.' WHERE '.$column.'=?'); $query->execute([$id]); return (int)$query->fetchColumn();
    };
    verify_deletion($count('sections','section_id',$sections['A'])===0 && $count('course_offerings','section_id',$sections['A'])===0,'section and all of its offerings across terms are deleted');
    verify_deletion($count('class_meetings','meeting_id',$meetingId)===0 && $count('attendance_sessions','session_id',$sessionId)===0 && $count('attendance_records','attendance_id',$attendanceId)===0,'class meetings, attendance sessions, and attendance records for deleted section offerings are removed');
    verify_deletion($count('enrollment_submissions','section_id',$sections['A'])===0 && $count('enrollments','student_user_id',$students['A'])===0,'confirmed history and approved cancelled and graded enrollments are removed');
    verify_deletion($count('student_sections','section_id',$sections['A'])===0 && $count('users','user_id',$students['A'])===1,'student assignments clear while student accounts remain');
    verify_deletion($count('student_course_results','student_user_id',$students['A'])===2 && $count('student_course_results','student_user_id',$students['B'])===1,'recorded grades survive as independent grade history');
    $receipt=enrollment_receipt($pdo,$students['B'],$terms[0]);
    verify_deletion($receipt!==null && $receipt['submission_id']===$visitor && $receipt['active_course_ids']===[$courses[1]],'other section confirmations retain their unrelated enrolled courses');
    verify_deletion($receipt['plan']['retakes']===[] && count($receipt['plan']['approved'])===1 && (float)$receipt['plan']['total_credits']===3.0,'retakes taught by the deleted section are removed from other students receipts and credit totals');
    verify_deletion($count('course_offerings','section_id',$sections['B'])===2 && $count('student_sections','section_id',$sections['B'])===1,'other sections offerings and assignments are unaffected');
    $query=$pdo->prepare('SELECT COUNT(*) FROM enrollment_previews WHERE preview_id IN (?,?,?)'); $query->execute([$homePreview,$oldPreview,$pendingPreview]);
    verify_deletion((int)$query->fetchColumn()===0,'deleted confirmations and stale previews cannot be replayed');
    $query=$pdo->prepare('SELECT plan_hash,expires_at<NOW() AS expired FROM enrollment_previews WHERE preview_id=?'); $query->execute([$visitorPreview]); $retainedPreview=$query->fetch();
    verify_deletion($retainedPreview && $retainedPreview['plan_hash']!==$visitorPlan['plan_hash'] && (bool)$retainedPreview['expired'],'referenced previews are invalidated without breaking surviving confirmations');
    $query->execute([$unrelatedPreview]); $retainedPreview=$query->fetch();
    verify_deletion($retainedPreview && !(bool)$retainedPreview['expired'],'unrelated enrollment previews remain usable');
    $query=$pdo->prepare("SELECT details_json FROM enrollment_audit WHERE action='section_deleted' AND actor_user_id=? ORDER BY audit_id DESC LIMIT 1"); $query->execute([$admin]); $audit=json_decode($query->fetchColumn(),true);
    verify_deletion($audit['removed_enrollments']===5 && $audit['removed_submissions']===2 && $audit['removed_offerings']===3 && $audit['updated_other_submissions']===1,'audit records the exact scope of enrollment cleanup');
    $pdo->rollBack(); echo $checks . ' section deletion checks passed. All fixtures rolled back.' . PHP_EOL;
} catch (Throwable $error) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    fwrite(STDERR,$error->getMessage().PHP_EOL.$error->getTraceAsString().PHP_EOL); exit(1);
}

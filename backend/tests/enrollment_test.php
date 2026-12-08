<?php
declare(strict_types=1);
require_once __DIR__.'/../enrollment.php';
require_once __DIR__.'/../grades.php';
require_once __DIR__.'/../course_instructors.php';
require_once __DIR__.'/../session_auth.php';
require_once __DIR__.'/../admin_grade_history.php';
require_once __DIR__.'/../section_deletion.php';

if (PHP_SAPI!=='cli') { http_response_code(404); exit; }
$pdo=rebuild_database(); $checks=0;
function verify(bool $condition,string $label): void {
    global $checks; if (!$condition) throw new RuntimeException('FAILED: '.$label); $checks++; echo "PASS {$label}\n";
}
function rejected(callable $call,string $label): void {
    try { $call(); } catch (RequestFailure $error) { verify($error->status>=400,$label); return; }
    throw new RuntimeException('FAILED: '.$label.' was accepted');
}
function course_id(string $code): int {
    global $pdo; $q=$pdo->prepare('SELECT course_id FROM courses WHERE course_code=?'); $q->execute([$code]); return (int)$q->fetchColumn();
}
function test_term(int $year,int $semester): int {
    global $pdo; $pdo->prepare('INSERT IGNORE INTO academic_terms(academic_year_start,semester) VALUES (?,?)')->execute([$year,$semester]);
    $q=$pdo->prepare('SELECT term_id FROM academic_terms WHERE academic_year_start=? AND semester=?'); $q->execute([$year,$semester]); return (int)$q->fetchColumn();
}
function test_section(string $program,int $year): int {
    global $pdo; $pdo->prepare("INSERT IGNORE INTO sections(program_id,year_level,section_letter) VALUES (?,?,'Z')")->execute([$program,$year]);
    $q=$pdo->prepare("SELECT section_id FROM sections WHERE program_id=? AND year_level=? AND section_letter='Z'"); $q->execute([$program,$year]); return (int)$q->fetchColumn();
}
function test_student(string $program,int $year,?int $section=null): int {
    global $pdo; $token=bin2hex(random_bytes(8));
    $pdo->prepare("INSERT INTO users(full_name,email,password_hash,role,student_number,program_id,year_level) VALUES (?,?,'test-only','student',?,?,?)")
        ->execute(['Enrollment test '.$token,$token.'@example.invalid',(string)random_int(900000000,999999999),$program,$year]);
    $id=(int)$pdo->lastInsertId();
    if ($section) $pdo->prepare('INSERT INTO student_sections(student_user_id,section_id) VALUES (?,?)')->execute([$id,$section]);
    return $id;
}
function test_result(int $student,string $course,int $term,string $status): void {
    global $pdo; $pdo->prepare('INSERT INTO student_course_results(student_user_id,course_id,term_id,result_status,recorded_by_user_id) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE result_status=VALUES(result_status),recorded_at=NOW()')
        ->execute([$student,course_id($course),$term,$status,$student]);
}
function prepare_test_offerings(string $program,int $year,int $semester,int $section,int $term): void {
    global $pdo; $pdo->prepare('INSERT IGNORE INTO course_offerings(course_id,section_id,term_id) SELECT cc.course_id,?,? FROM checklist_courses cc JOIN reference_checklists rc USING(checklist_id) WHERE rc.program_id=? AND cc.year_level=? AND cc.semester=?')
        ->execute([$section,$term,$program,$year,$semester]);
}
function find_subject(array $plan,string $code,string $group): ?array {
    foreach ($plan[$group] as $course) if ($course['course_code']===$code) return $course; return null;
}
function body_for(array $preview): array {
    return ['preview_id'=>$preview['preview_id'],'plan_hash'=>$preview['plan']['plan_hash'],'idempotency_key'=>bin2hex(random_bytes(16)).'-abc'];
}

try {
    $pdo->beginTransaction(); enrollment_settings($pdo);
    $pdo->exec("UPDATE academic_settings SET academic_year_start=9000,semester=1,course_enrollment_status='ongoing' WHERE settings_id=1");
    $settings=enrollment_settings($pdo); $term=test_term(9000,1); $prior=test_term(8999,2); $older=test_term(8998,1);
    $section=test_section('CS-02',1); $student=test_student('CS-02',1);
    verify(!enrollment_context($pdo,$student,$settings)['available'],'missing section blocks enrollment');
    $pdo->prepare('INSERT INTO student_sections(student_user_id,section_id) VALUES (?,?)')->execute([$student,$section]);
    $pdo->prepare('INSERT IGNORE INTO bscs_course_prerequisites(course_id,program_id,prerequisite_course_id) VALUES (?,\'CS-02\',?)')->execute([course_id('DCIT 22'),course_id('DCIT 21')]);
    $unavailable=enrollment_plan($pdo,$student,$settings);
    verify(count($unavailable['approved'])===0 && count($unavailable['blocked'])===9,'all default courses remain visible when offerings are missing');
    prepare_test_offerings('CS-02',1,1,$section,$term);
    $plan=enrollment_plan($pdo,$student,$settings);
    verify(find_subject($plan,'DCIT 22','blocked')!==null,'prerequisites apply to ordinary current-year subjects');
    verify(find_subject($plan,'CvSU 101','approved')['credits']===0.0,'non-credit orientation is retained with zero credits');
    test_result($student,'DCIT 21',$prior,'passed');
    $plan=enrollment_plan($pdo,$student,$settings);
    verify(find_subject($plan,'DCIT 22','approved')!==null,'a prior pass unlocks the dependent subject');
    verify(find_subject($plan,'DCIT 21','completed')!==null,'already passed subjects are not enrolled again');
    test_result($student,'DCIT 23',$older,'failed');
    $plan=enrollment_plan($pdo,$student,$settings);
    verify(find_subject($plan,'DCIT 23','blocked')!==null,'failed subjects respect their own prerequisites');
    test_result($student,'DCIT 22',$prior,'passed');
    $pdo->prepare('INSERT INTO course_offerings(course_id,section_id,term_id) VALUES (?,?,?)')->execute([course_id('DCIT 23'),$section,$term]);
    $plan=enrollment_plan($pdo,$student,$settings);
    verify(find_subject($plan,'DCIT 23','retakes')!==null,'an offered failed subject is retaken outside its original semester');
    test_result($student,'DCIT 23',$prior,'passed');
    test_result($student,'DCIT 23',$older,'failed');
    verify(find_subject(enrollment_plan($pdo,$student,$settings),'DCIT 23','retakes')===null,'a late-entered old failure does not undo a valid pass');
    test_result($student,'DCIT 22',$prior,'failed');
    $plan=enrollment_plan($pdo,$student,$settings);
    verify(find_subject($plan,'DCIT 22','retakes')!==null && find_subject($plan,'DCIT 22','approved')===null,'default plus retake is deduplicated');
    test_result($student,'DCIT 22',$prior,'incomplete');
    verify(find_subject(enrollment_plan($pdo,$student,$settings),'DCIT 22','blocked')!==null,'incomplete outcomes are not treated as passes or automatic retakes');
    $stale=create_enrollment_preview($pdo,$student,$settings);
    test_result($student,'DCIT 22',$prior,'passed');
    rejected(fn()=>confirm_enrollment($pdo,$student,$settings,body_for($stale)),'changed academic records invalidate previews');
    $expired=create_enrollment_preview($pdo,$student,$settings);
    $pdo->prepare('UPDATE enrollment_previews SET expires_at=DATE_SUB(NOW(),INTERVAL 1 MINUTE) WHERE preview_id=?')->execute([$expired['preview_id']]);
    rejected(fn()=>confirm_enrollment($pdo,$student,$settings,body_for($expired)),'expired previews cannot be confirmed');
    $second=test_student('CS-02',1,$section);
    $pdo->prepare('UPDATE course_offerings SET max_slots=1 WHERE term_id=? AND section_id=? AND course_id=?')->execute([$term,$section,course_id('GNED 02')]);
    $firstPreview=create_enrollment_preview($pdo,$student,$settings); $secondPreview=create_enrollment_preview($pdo,$second,$settings);
    rejected(fn()=>confirm_enrollment($pdo,$second,$settings,body_for($firstPreview)),'preview ownership is checked');
    $request=body_for($firstPreview); $request['courses']=[['course_id'=>999999,'credits'=>999]];
    $receipt=confirm_enrollment($pdo,$student,$settings,$request);
    verify($receipt['submission_id']>0,'confirmation saves a receipt');
    $q=$pdo->prepare('SELECT COUNT(*) count,SUM(credits) credits FROM enrollments WHERE submission_id=?'); $q->execute([$receipt['submission_id']]); $saved=$q->fetch();
    verify((int)$saved['count']===count($firstPreview['plan']['approved'])+count($firstPreview['plan']['retakes']),'only generated eligible subjects are saved');
    verify((float)$saved['credits']===(float)$receipt['plan']['total_credits'],'saved credits match the reviewed total');
    verify(confirm_enrollment($pdo,$student,$settings,$request)['submission_id']===$receipt['submission_id'],'retry returns the original receipt');
    verify(confirm_enrollment($pdo,$student,$settings,body_for($firstPreview))['submission_id']===$receipt['submission_id'],'a new key cannot create another term submission');
    $otherRequest=body_for($expired); $otherRequest['idempotency_key']=$request['idempotency_key'];
    rejected(fn()=>confirm_enrollment($pdo,$student,$settings,$otherRequest),'a reused key with a different payload is rejected');
    rejected(fn()=>confirm_enrollment($pdo,$second,$settings,body_for($secondPreview)),'the final seat is rechecked before saving');
    $q=$pdo->prepare('SELECT COUNT(*) FROM enrollment_submissions WHERE student_user_id=?'); $q->execute([$second]); verify((int)$q->fetchColumn()===0,'a rejected stale confirmation leaves no partial submission');
    $pdo->exec("UPDATE academic_settings SET course_enrollment_status='closed' WHERE settings_id=1"); $closed=enrollment_settings($pdo);
    rejected(fn()=>create_enrollment_preview($pdo,$second,$closed),'closed enrollment rejects preview generation');
    rejected(fn()=>confirm_enrollment($pdo,$second,$closed,body_for($secondPreview)),'closed enrollment rejects new confirmations');
    verify(confirm_enrollment($pdo,$student,$closed,$request)['submission_id']===$receipt['submission_id'],'a closed period still permits retrieving an existing receipt');
    $registrar = (int)$pdo->query("SELECT user_id FROM users WHERE role = 'registrar' ORDER BY user_id LIMIT 1")->fetchColumn();
    $gradeEnrollment = $pdo->prepare('SELECT enrollment_id FROM enrollments WHERE submission_id = ? AND course_id = ?');
    $gradeBody = static function (string $course, string $grade) use ($gradeEnrollment, $receipt): array {
        $gradeEnrollment->execute([$receipt['submission_id'], course_id($course)]);
        return ['enrollment_id' => (int)$gradeEnrollment->fetchColumn(), 'grade' => $grade];
    };
    $pdo->exec('UPDATE academic_settings SET grade_submission_open = FALSE WHERE settings_id = 1');
    rejected(fn()=>save_registrar_grade($pdo,enrollment_settings($pdo),$registrar,$gradeBody('GNED 11','5.00')),'registrar cannot submit grades while grading is closed');
    $pdo->exec('UPDATE academic_settings SET grade_submission_open = TRUE WHERE settings_id = 1');
    $gradingSettings = enrollment_settings($pdo);
    rejected(fn()=>save_registrar_grade($pdo,$gradingSettings,$registrar,$gradeBody('GNED 11','2.25')),'values outside the requested scale are rejected');
    verify(save_registrar_grade($pdo,$gradingSettings,$registrar,$gradeBody('GNED 11','5.00'))['remark']==='failed','5.00 finalizes the subject as failed');
    verify(save_registrar_grade($pdo,$gradingSettings,$registrar,$gradeBody('GNED 02','1.75'))['remark']==='passed','1.75 finalizes the subject as passed');
    verify(save_registrar_grade($pdo,$gradingSettings,$registrar,$gradeBody('COSC 50','D'))['remark']==='dropped','D finalizes the subject as dropped');
    verify(save_registrar_grade($pdo,$gradingSettings,$registrar,$gradeBody('GNED 05','INC'))['status']==='approved','INC stays open for resolution');
    verify(save_registrar_grade($pdo,$gradingSettings,$registrar,$gradeBody('GNED 11','5.00'))['status']==='graded','retrying an identical grade preserves the finalized result');
    rejected(fn()=>save_registrar_grade($pdo,$gradingSettings,$registrar,$gradeBody('GNED 11','1.00')),'a finalized grade cannot be silently overwritten');
    $gradedReceipt = enrollment_receipt($pdo,$student,$term);
    verify(!in_array(course_id('GNED 11'),$gradedReceipt['active_course_ids'],true) && !in_array(course_id('GNED 02'),$gradedReceipt['active_course_ids'],true) && in_array(course_id('GNED 05'),$gradedReceipt['active_course_ids'],true),'the receipt excludes finalized subjects from the active enrollment');
    $studentResults = array_column(student_grade_history($pdo,$student), null, 'course_code');
    verify($studentResults['GNED 11']['final_grade']==='5.00' && $studentResults['GNED 11']['result_status']==='failed' && $studentResults['GNED 02']['final_grade']==='1.75','grade history retains grades and remarks');
    verify(student_grade_history($pdo,$second)===[],'another student has no access to the graded outcomes');
    verify(count(registrar_grade_roster($pdo,$gradingSettings)['rows'])>0,'registrar roster lists confirmed course enrollments');
    $admin = (int)$pdo->query("SELECT user_id FROM users WHERE role = 'admin' ORDER BY user_id LIMIT 1")->fetchColumn();
    $conditionalStudent = test_student('CS-02',1,$section);
    $pdo->exec("UPDATE academic_settings SET course_enrollment_status='ongoing' WHERE settings_id=1");
    $outgoing = enrollment_settings($pdo);
    $initial = create_enrollment_preview($pdo,$conditionalStudent,$outgoing);
    $outgoingReceipt = confirm_enrollment($pdo,$conditionalStudent,$outgoing,body_for($initial));
    $courseEnrollment = $pdo->prepare('SELECT enrollment_id FROM enrollments WHERE submission_id = ? AND course_id = ?');
    $courseEnrollment->execute([$outgoingReceipt['submission_id'],course_id('PATHFIT 1')]);
    $fitnessEnrollment = (int)$courseEnrollment->fetchColumn();
    $pdo->prepare("UPDATE enrollments SET status = 'cancelled' WHERE submission_id = ? AND course_id = ?")
        ->execute([$outgoingReceipt['submission_id'],course_id('CVSU 101')]);
    rejected(fn()=>prepare_academic_term_advance($pdo,$outgoing,$admin,['expected_year'=>8999,'expected_semester'=>1]),'stale semester switch cannot mark grades');
    $advance = prepare_academic_term_advance($pdo,$outgoing,$admin,['expected_year'=>9000,'expected_semester'=>1]);
    verify($advance['year']===9000 && $advance['semester']===2 && $advance['incomplete_grades_created']>0,'advancing prepares the next term and posts missing INC grades');
    verify($advance['course_enrollment_status']==='ongoing' && $advance['admission_status']==='ongoing'
        && $advance['grade_submission_open']===false,'next-term defaults open enrollment, resume admission, and close grade submission');
    $rollover = array_column(student_grade_history($pdo,$conditionalStudent),null,'course_code');
    verify($rollover['FITT 1']['final_grade']==='INC' && $rollover['FITT 1']['result_status']==='incomplete' && !isset($rollover['CvSU 101']),'students see automatic INC for approved enrollments but not cancellations');
    $originalGrades = array_column(student_grade_history($pdo,$student),null,'course_code');
    verify($originalGrades['GNED 11']['final_grade']==='5.00' && $originalGrades['GNED 02']['final_grade']==='1.75' && $originalGrades['COSC 50']['final_grade']==='D','semester advance preserves posted grades');
    verify(prepare_academic_term_advance($pdo,$outgoing,$admin,['expected_year'=>9000,'expected_semester'=>1])['incomplete_grades_created']===0,'repeating the grade sweep does not rewrite INC grades');
    $pdo->exec("UPDATE academic_settings SET semester=2,course_enrollment_status='ongoing' WHERE settings_id=1"); $settings=enrollment_settings($pdo); $term2=test_term(9000,2);
    $csSection=test_section('CS-02',2); $cs=test_student('CS-02',2,$csSection); prepare_test_offerings('CS-02',2,2,$csSection,$term2);
    $itSection=test_section('IT-03',2); $it=test_student('IT-03',2,$itSection); prepare_test_offerings('IT-03',2,2,$itSection,$term2);
    test_result($cs,'DCIT 23',$prior,'passed'); test_result($it,'DCIT 23',$prior,'passed');
    verify(find_subject(enrollment_plan($pdo,$cs,$settings),'DCIT 25','approved')!==null,'BSCS uses its own Data Structures prerequisite');
    verify(find_subject(enrollment_plan($pdo,$it,$settings),'DCIT 25','blocked')!==null,'BSIT uses its different Data Structures prerequisite');
    prepare_test_offerings('CS-02',1,2,$section,$term2);
    $conditionalPreview = create_enrollment_preview($pdo,$conditionalStudent,$settings);
    $waiting = find_subject($conditionalPreview['plan'],'FITT 2','blocked');
    verify($waiting && in_array('PREREQUISITE_INCOMPLETE',array_column($waiting['reasons'],'code'),true),'an automatic INC blocks its direct prerequisite dependent');
    $conditionalReceipt = confirm_enrollment($pdo,$conditionalStudent,$settings,body_for($conditionalPreview));
    verify(in_array(course_id('GNED 01'),$conditionalReceipt['active_course_ids'],true) && !in_array(course_id('PATHFIT 2'),$conditionalReceipt['active_course_ids'],true),'conditional confirmation enrolls unrelated eligible courses');
    $pending = review_conditional_courses($pdo,$conditionalStudent,$settings,enrollment_context($pdo,$conditionalStudent,$settings));
    rejected(fn()=>confirm_conditional_courses($pdo,$conditionalStudent,$settings,['plan_hash'=>$pending['plan_hash']]),'unresolved INC cannot be bypassed after confirmation');
    save_registrar_grade($pdo,$settings,$registrar,['enrollment_id'=>$fitnessEnrollment,'grade'=>'5.00']);
    $failed = review_conditional_courses($pdo,$conditionalStudent,$settings,enrollment_context($pdo,$conditionalStudent,$settings));
    verify(find_subject($failed,'FITT 2','blocked')['reasons'][0]['code']==='PREREQUISITE_NOT_PASSED','resolving an INC to a fail keeps the dependent blocked');
    correct_enrollment_grade($pdo,$admin,['action'=>'edit','enrollment_id'=>$fitnessEnrollment,'expected_grade'=>'5.00','grade'=>'2.50']);
    $cleared = review_conditional_courses($pdo,$conditionalStudent,$settings,enrollment_context($pdo,$conditionalStudent,$settings));
    verify(find_subject($cleared,'FITT 2','courses')!==null,'resolving an INC to a pass makes the dependent eligible even after initial confirmation');
    rejected(fn()=>confirm_conditional_courses($pdo,$conditionalStudent,array_replace($settings,['course_enrollment_status'=>'closed']),['plan_hash'=>$cleared['plan_hash']]),'new additions require open enrollment');
    $fitnessOffering = $cleared['courses'][0]['offering_id'];
    $pdo->prepare("UPDATE course_offerings SET offering_status = 'closed' WHERE offering_id = ?")->execute([$fitnessOffering]);
    rejected(fn()=>confirm_conditional_courses($pdo,$conditionalStudent,$settings,['plan_hash'=>$cleared['plan_hash']]),'a stale addition cannot bypass an offering closure');
    $pdo->prepare("UPDATE course_offerings SET offering_status = 'open' WHERE offering_id = ?")->execute([$fitnessOffering]);
    $added = confirm_conditional_courses($pdo,$conditionalStudent,$settings,['plan_hash'=>$cleared['plan_hash']]);
    verify($added['submission_id']===$conditionalReceipt['submission_id'] && in_array(course_id('PATHFIT 2'),$added['active_course_ids'],true),'newly eligible courses are added to the existing enrollment receipt');
    verify(confirm_conditional_courses($pdo,$conditionalStudent,$settings,['plan_hash'=>$cleared['plan_hash']])===$added,'retrying a conditional confirmation returns the same receipt');
    verify(save_registrar_grade($pdo,$settings,$registrar,$gradeBody('GNED 05','1.25'))['status']==='graded','an earlier incomplete can be resolved while grading is open');
    $planWithGap = enrollment_plan($pdo,$student,$settings);
    verify(find_subject($planWithGap,'GNED 12','blocked')!==null,'posted failure blocks its dependent course in the next enrollment term');
    verify(find_subject($planWithGap,'GNED 08','advance_options')!==null && find_subject($planWithGap,'COSC 65','advance_options')===null,'only next-year courses with met prerequisites and open offerings are offered');
    verify(enrollment_plan($pdo,$second,$settings)['advance_options']===[],'missing results without a failed prerequisite do not unlock the gap option');
    rejected(fn()=>create_enrollment_preview($pdo,$student,$settings,[course_id('GNED 08'),course_id('GNED 14')]),'multiple next-year subjects are rejected by the server');
    rejected(fn()=>create_enrollment_preview($pdo,$student,$settings,course_id('COSC 65')),'an ineligible next-year selection cannot be forced');
    $advancePreview = create_enrollment_preview($pdo,$student,$settings,course_id('GNED 08'));
    verify($advancePreview['plan']['total_credits']===$planWithGap['total_credits']+3,'the one optional subject is included in the reviewed credit total');
    $advanceRequest = body_for($advancePreview);
    $advanceRequest['advance_course_id'] = course_id('GNED 14');
    $advanceReceipt = confirm_enrollment($pdo,$student,$settings,$advanceRequest);
    verify($advanceReceipt['plan']['advance_course']['course_code']==='GNED 08' && in_array(course_id('GNED 08'),$advanceReceipt['active_course_ids'],true) && !in_array(course_id('GNED 14'),$advanceReceipt['active_course_ids'],true),'confirmation saves only the single next-year subject in the reviewed preview');
    $pdo->exec('UPDATE academic_settings SET grade_submission_open = FALSE WHERE settings_id = 1');
    $adminRoster = registrar_grade_roster($pdo,enrollment_settings($pdo),true,$term);
    $class = array_column($adminRoster['sections'],null,'section_id')[$section];
    verify((int)$adminRoster['term']['term_id']===$term && in_array($student,array_column($class['students'],'student_id'),true),'admin can open a past term and find the student in its section masterlist');
    $corrected = correct_enrollment_grade($pdo,$admin,$gradeBody('GNED 11','2.75') + ['action'=>'edit','expected_grade'=>'5.00']);
    verify($corrected===['grade'=>'2.75','remark'=>'passed','status'=>'graded'],'admin can correct a posted historical grade to passing 2.75 while submissions are closed');
    rejected(fn()=>correct_enrollment_grade($pdo,$admin,$gradeBody('GNED 11','1.75') + ['action'=>'edit','expected_grade'=>'5.00']),'a stale correction cannot overwrite the current grade');
    $q = $pdo->prepare('SELECT details_json FROM enrollment_audit WHERE student_user_id = ? AND actor_user_id = ? AND action = ? ORDER BY audit_id DESC LIMIT 1');
    $q->execute([$student,$admin,'grade_corrected']);
    verify(json_decode($q->fetchColumn(),true)['previous_grade']==='5.00','the audit log preserves the original grade on correction');
    $removed = correct_enrollment_grade($pdo,$admin,$gradeBody('GNED 11','') + ['action'=>'remove','expected_grade'=>'2.75']);
    verify($removed===['grade'=>null,'remark'=>null,'status'=>'approved'],'removing a grade reopens its enrollment');
    verify(!isset(array_column(student_grade_history($pdo,$student),null,'course_code')['GNED 11']), 'the removed grade no longer appears in student history');
    verify(in_array(course_id('GNED 11'),enrollment_receipt($pdo,$student,$term)['active_course_ids'],true),'the reopened enrollment remains attached to its original receipt');
    $q->execute([$student,$admin,'grade_removed']);
    verify(json_decode($q->fetchColumn(),true)['previous_grade']==='2.75','the audit log preserves the removed grade');
    $historyStudent = test_student('CS-02',1,$section);
    $historySettings = array_replace(enrollment_settings($pdo), ['semester' => 1]);
    $historyBody = ['action'=>'history_add','student_id'=>$historyStudent,'course_id'=>course_id('DCIT 21'),'term_id'=>$prior,'grade'=>'5.00'];
    verify(save_admin_grade_history($pdo,$historySettings,$admin,$historyBody)['remark']==='failed','admin can add a historical grade without an enrollment or offering');
    rejected(fn()=>save_admin_grade_history($pdo,$historySettings,$admin,$historyBody),'duplicate history additions cannot replace an existing grade');
    $historyData = admin_grade_history($pdo,$historySettings,$historyStudent);
    $historyRow = $historyData['results'][0];
    $historyCorrection = ['action'=>'history_edit','student_id'=>$historyStudent,'result_id'=>$historyRow['result_id'],
        'expected_grade'=>$historyRow['final_grade'],'expected_remark'=>$historyRow['result_status'],'expected_recorded_at'=>$historyRow['recorded_at'],'grade'=>'1.75'];
    verify(find_subject(enrollment_plan($pdo,$historyStudent,$historySettings),'DCIT 22','blocked')!==null,'a failed history result blocks its dependent course');
    verify(save_admin_grade_history($pdo,$historySettings,$admin,$historyCorrection)['remark']==='passed','admin can correct standalone grade history while grading is closed');
    verify(find_subject(enrollment_plan($pdo,$historyStudent,$historySettings),'DCIT 22','approved')!==null,'a passing history correction unlocks prerequisite eligibility');
    rejected(fn()=>save_admin_grade_history($pdo,$historySettings,$admin,$historyCorrection),'stale history corrections are rejected');
    $historyRow = student_grade_history($pdo,$historyStudent)[0];
    $historyRemoval = ['action'=>'history_remove','student_id'=>$historyStudent,'result_id'=>$historyRow['result_id'],
        'expected_grade'=>$historyRow['final_grade'],'expected_remark'=>$historyRow['result_status'],'expected_recorded_at'=>$historyRow['recorded_at']];
    rejected(fn()=>save_admin_grade_history($pdo,$historySettings,$admin,array_replace($historyRemoval,['student_id'=>$second])),'a history record must belong to the selected student');
    save_admin_grade_history($pdo,$historySettings,$admin,$historyRemoval);
    verify(student_grade_history($pdo,$historyStudent)===[] && find_subject(enrollment_plan($pdo,$historyStudent,$historySettings),'DCIT 22','blocked')!==null,'removing grade history revokes its prerequisite credit');
    rejected(fn()=>save_admin_grade_history($pdo,$historySettings,$admin,array_replace($historyBody,['grade'=>'2.25'])),'history management enforces the grading scale');
    rejected(fn()=>save_admin_grade_history($pdo,$historySettings,$admin,array_replace($historyBody,['course_id'=>course_id('ITEC 65')])),'history additions reject courses outside the student program');
    rejected(fn()=>save_admin_grade_history($pdo,$historySettings,$admin,array_replace($historyBody,['term_id'=>$term2])),'history additions reject a future term');
    test_result($historyStudent,'DCIT 21',$prior,'incomplete');
    $legacyRow = student_grade_history($pdo,$historyStudent)[0];
    save_admin_grade_history($pdo,$historySettings,$admin,['action'=>'history_edit','student_id'=>$historyStudent,'result_id'=>$legacyRow['result_id'],
        'expected_grade'=>null,'expected_remark'=>'incomplete','expected_recorded_at'=>$legacyRow['recorded_at'],'grade'=>'2.75']);
    verify(student_grade_history($pdo,$historyStudent)[0]['final_grade']==='2.75','legacy outcomes without numeric grades can be corrected');
    $audit=$pdo->prepare("SELECT COUNT(*) FROM enrollment_audit WHERE student_user_id=? AND action IN ('history_add','history_edit','history_remove')"); $audit->execute([$historyStudent]);
    verify((int)$audit->fetchColumn()===4,'history additions corrections and removals are audited');
    $linkedBody=['action'=>'history_add','student_id'=>$student,'course_id'=>course_id('GNED 11'),'term_id'=>$term,'grade'=>'2.75'];
    verify(save_admin_grade_history($pdo,$historySettings,$admin,$linkedBody)['status']==='graded','adding history for an enrolled course finalizes its enrollment');
    $linkedRows=array_column(student_grade_history($pdo,$student),null,'course_code'); $linkedRow=$linkedRows['GNED 11'];
    $linkedRemoval=['action'=>'history_remove','student_id'=>$student,'result_id'=>$linkedRow['result_id'],
        'expected_grade'=>'2.75','expected_remark'=>'passed','expected_recorded_at'=>$linkedRow['recorded_at']];
    verify(save_admin_grade_history($pdo,$historySettings,$admin,$linkedRemoval)['status']==='approved','removing linked grade history reopens the enrollment');
    $cancelledId=(int)$gradeBody('GNED 11','')['enrollment_id'];
    $pdo->prepare("UPDATE enrollments SET status='cancelled' WHERE enrollment_id=?")->execute([$cancelledId]);
    verify(save_admin_grade_history($pdo,$historySettings,$admin,$linkedBody)['status']==='cancelled','history changes do not reactivate cancelled enrollments');
    $linkedRows=array_column(student_grade_history($pdo,$student),null,'course_code');
    $linkedRemoval['result_id']=$linkedRows['GNED 11']['result_id'];
    $linkedRemoval['expected_recorded_at']=$linkedRows['GNED 11']['recorded_at'];
    verify(save_admin_grade_history($pdo,$historySettings,$admin,$linkedRemoval)['status']==='cancelled','removing a grade preserves enrollment cancellation');
    $pdo->prepare("UPDATE enrollments SET status='approved' WHERE enrollment_id=?")->execute([$cancelledId]);

    $capSection=test_section('IT-03',3); $cap=test_student('IT-03',3,$capSection); prepare_test_offerings('IT-03',3,2,$capSection,$term2);
    $capstone=find_subject(enrollment_plan($pdo,$cap,$settings),'ITEC 200A','blocked');
    verify(in_array('CREDIT_THRESHOLD_NOT_MET',array_column($capstone['reasons'],'code'),true),'the capstone percentage requirement is enforced');
    test_result($cap,'ITEC 65',$prior,'failed');
    $q=$pdo->prepare('UPDATE users SET year_level=1 WHERE user_id=?'); $q->execute([$cap]);
    verify(!enrollment_context($pdo,$cap,$settings)['available'],'mismatched section and academic record is blocked');
    $pdo->prepare('UPDATE users SET year_level=3 WHERE user_id=?')->execute([$cap]);
    $pdo->exec('UPDATE academic_settings SET semester=3 WHERE settings_id=1'); $midSettings=enrollment_settings($pdo); $mid=test_term(9000,3);
    prepare_test_offerings('IT-03',2,3,$itSection,$mid);
    $midPlan=enrollment_plan($pdo,$it,$midSettings);
    verify(count($midPlan['approved'])+count($midPlan['blocked'])===2,'midyear selects exactly its two checklist subjects');
    $classmate = test_student('CS-02',1,$section);
    $unassigned = test_student('CS-02',1);
    $fourthYearSection = test_section('CS-02',4);
    $fourthYear = test_student('CS-02',4,$fourthYearSection);
    $pdo->prepare("UPDATE users SET account_status='suspended' WHERE user_id=?")->execute([$second]);
    try {
        enrollment_plan($pdo,$student,$midSettings);
        throw new RuntimeException('Expected a missing checklist for BSCS Year 1 midyear');
    } catch (RequestFailure $error) {
        verify($error->getMessage()==='No reference checklist is configured for your program, year, and semester.','missing checklist uses the shorter student message');
    }
    $rolled = prepare_academic_term_advance($pdo,$midSettings,$admin,['expected_year'=>9000,'expected_semester'=>3]);
    verify($rolled['year']===9001 && $rolled['semester']===1 && $rolled['students_promoted']>=4,'midyear rollover prepares first semester of the next academic year and promotes students');
    $newStudent = enrollment_student($pdo,$student);
    $newClassmate = enrollment_student($pdo,$classmate);
    verify((int)$newStudent['year_level']===2 && (int)$newStudent['section_id']!==$section
        && $newStudent['section_letter']==='Z'
        && $newClassmate['section_id']===$newStudent['section_id'],'the whole class moves to the next year with its original section letter');
    $q = $pdo->prepare('SELECT is_active FROM sections WHERE section_id=?'); $q->execute([$section]);
    verify(!(bool)$q->fetchColumn(),'the previous year section is retired from active assignment');
    $q = $pdo->prepare("SELECT COUNT(*) FROM sections WHERE program_id='CS-02' AND year_level=1 AND section_letter='Z' AND is_active=TRUE"); $q->execute();
    verify((int)$q->fetchColumn()===0,'promotion leaves no active duplicate at the original year level');
    $pdo->exec("INSERT INTO sections(program_id,year_level,section_letter) VALUES ('CS-02',1,'Z')");
    verify((int)$pdo->lastInsertId()!==$section,'a new cohort can reuse the retired section name without a duplicate-key conflict');
    $newOtherCohort = enrollment_student($pdo,$cs);
    verify((int)$newOtherCohort['year_level']===3 && $newOtherCohort['section_letter']==='Z','simultaneous promotions move a student exactly one year');
    $unassignedAfter = enrollment_student($pdo,$unassigned);
    verify((int)$unassignedAfter['year_level']===2 && $unassignedAfter['section_id']===null,'an unassigned student advances without a section being invented');
    $lastYear = enrollment_student($pdo,$fourthYear);
    verify((int)$lastYear['year_level']===4 && (int)$lastYear['section_id']===$fourthYearSection,'Year 4 has no promotion or section change');
    $q = $pdo->prepare('SELECT year_level FROM users WHERE user_id=?'); $q->execute([$second]);
    verify((int)$q->fetchColumn()===1,'suspended students are not promoted');
    verify((int)array_column(student_grade_history($pdo,$student),null,'course_code')['GNED 02']['year_level']===1
        && (int)enrollment_receipt($pdo,$student,$term)['plan']['section_id']===$section,'grade grouping and enrollment receipts retain the original year and section');
    $retry = prepare_academic_term_advance($pdo,$midSettings,$admin,['expected_year'=>9000,'expected_semester'=>3]);
    verify($retry['students_promoted']===0 && (int)enrollment_student($pdo,$student)['year_level']===2,'reopening and advancing the same midyear cannot promote students again');
    $query = $pdo->prepare(ATLAS_ACCOUNT_SELECT . ' WHERE u.user_id=?');
    $query->execute([$student]);
    $dashboardAccount = $query->fetch();
    verify(public_viewer($dashboardAccount)['isIrregular']===true && $dashboardAccount['enrolled_section']==='BSCS-2Z','dashboard data pairs the promoted section with an irregular flag');
    $regularStudent = test_student('CS-02',2,(int)$newStudent['section_id']);
    $query->execute([$regularStudent]);
    verify(public_viewer($query->fetch())['isIrregular']===false,'a student without unresolved results is regular');
    test_result($regularStudent,'DCIT 21',$prior,'incomplete');
    $query->execute([$regularStudent]);
    verify(public_viewer($query->fetch())['isIrregular']===true,'an unresolved INC immediately marks the student irregular');
    test_result($regularStudent,'DCIT 21',$prior,'passed');
    $query->execute([$regularStudent]);
    verify(public_viewer($query->fetch())['isIrregular']===false,'resolving the remaining INC clears the irregular flag');
    verify(count($pdo->query("SELECT * FROM checklist_courses cc JOIN reference_checklists rc USING(checklist_id) WHERE rc.program_id='IT-03' AND cc.year_level=4 AND cc.semester=2")->fetchAll())===1,'a six-credit curriculum is valid without a 21-unit minimum');
    $staffingTerm = test_term(9001, 1);
    $pdo->exec("INSERT INTO programs (program_id,program_code,program_name) VALUES ('STAFF-TEST','STAFFTEST','Staffing test program')");
    $pdo->exec("INSERT INTO courses (course_code,course_name,course_description,credits) VALUES ('STAFF 1','Staffing test','',3)");
    $staffCourse = (int)$pdo->lastInsertId();
    $pdo->prepare("INSERT INTO course_programs (course_id,program_id) VALUES (?,'STAFF-TEST')")->execute([$staffCourse]);
    $pdo->exec("INSERT INTO reference_checklists (program_id,source_file,source_sha256) VALUES ('STAFF-TEST','staffing fixture',REPEAT('0',64))");
    $staffChecklist = (int)$pdo->lastInsertId();
    $pdo->prepare("INSERT INTO checklist_courses (checklist_id,course_id,year_level,semester,display_code,display_title,source_row,source_prerequisite) VALUES (?,?,1,1,'STAFF 1','Staffing test',1,'')")
        ->execute([$staffChecklist,$staffCourse]);
    $insertSection = $pdo->prepare("INSERT INTO sections (program_id,year_level,section_letter) VALUES ('STAFF-TEST',1,?)");
    foreach (range('A','G') as $letter) $insertSection->execute([$letter]);
    replace_course_instructors($pdo, $staffCourse, ['Fixture Instructor One', ' Fixture  Instructor One ', 'Fixture Instructor Two']);
    verify(count(course_instructor_names($pdo)[$staffCourse]) === 2, 'one course stores multiple instructors and deduplicates matching names');
    $plannedStaffing = ['term_id'=>$staffingTerm,'semester'=>1];
    $generation = prepare_curriculum_offerings($pdo, $plannedStaffing);
    $staff = $pdo->prepare('SELECT section_letter, instructor_id FROM course_offerings JOIN sections USING(section_id) WHERE term_id=? AND course_id=? ORDER BY section_letter');
    $staff->execute([$staffingTerm,$staffCourse]);
    $originalStaff = array_column($staff->fetchAll(), 'instructor_id', 'section_letter');
    verify(count($originalStaff)===6 && count(array_unique(array_slice($originalStaff,0,3)))===1 && count(array_unique(array_slice($originalStaff,3,3)))===1 && $originalStaff['A']!==$originalStaff['D'],'A–C share one instructor and D–F share a different one');
    verify(in_array(['course_code'=>'STAFF 1','section'=>'STAFFTEST-1G'],$generation['pending'],true),'a seventh section waits for staffing instead of exceeding the course cap');
    prepare_curriculum_offerings($pdo, $plannedStaffing);
    $staff->execute([$staffingTerm,$staffCourse]);
    verify(array_column($staff->fetchAll(),'instructor_id','section_letter')===$originalStaff,'preparing the same sections again keeps the existing random assignments');
    $pdo->prepare("INSERT INTO course_offerings(course_id,section_id,term_id) SELECT ?,section_id,? FROM sections WHERE program_id='STAFF-TEST' AND section_letter='G'")->execute([$staffCourse,$staffingTerm]);
    replace_course_instructors($pdo, $staffCourse, ['Fixture Instructor One', 'Fixture Instructor Two', 'Fixture Instructor Three']);
    $generation = prepare_curriculum_offerings($pdo, $plannedStaffing);
    $staff->execute([$staffingTerm,$staffCourse]);
    $filled = array_column($staff->fetchAll(),'instructor_id','section_letter');
    verify($generation['staffed']===1 && count($filled)===7 && array_slice($filled,0,6,true)===$originalStaff && max(array_count_values($filled))===3,'adding a third instructor staffs an existing unassigned section without altering the others');
    replace_course_instructors($pdo, $staffCourse, []);
    $staff->execute([$staffingTerm,$staffCourse]);
    verify(array_column($staff->fetchAll(),'instructor_id','section_letter')===$filled,'removing a name from the course pool preserves historical offering assignments');

    // Test dropping available courses during enrollment confirmation and irregular student detection.
    $pdo->exec("UPDATE academic_settings SET academic_year_start=9002,semester=1,course_enrollment_status='ongoing' WHERE settings_id=1");
    $dropSettings = enrollment_settings($pdo);
    $dropTerm = test_term(9002, 1);
    $pdo->exec("INSERT INTO sections(program_id,year_level,section_letter) VALUES ('CS-02',1,'Y')");
    $dropSection = (int)$pdo->lastInsertId();
    prepare_test_offerings('CS-02', 1, 1, $dropSection, $dropTerm);
    $dropStudent = test_student('CS-02', 1, $dropSection);
    $accountQuery = $pdo->prepare(ATLAS_ACCOUNT_SELECT . ' WHERE u.user_id=?');
    $accountQuery->execute([$dropStudent]);
    verify(public_viewer($accountQuery->fetch())['isIrregular'] === false, 'a new student starts as regular before dropping courses');
    $fullPlan = enrollment_plan($pdo, $dropStudent, $dropSettings);
    $dropCourseId = $fullPlan['approved'][0]['course_id'];
    $dropCourseCredits = $fullPlan['approved'][0]['credits'];
    rejected(fn() => create_enrollment_preview($pdo, $dropStudent, $dropSettings, null, [999999]), 'dropping a non-eligible course is rejected');
    rejected(fn() => create_enrollment_preview($pdo, $dropStudent, $dropSettings, null, ['bad']), 'dropping a non-integer course id is rejected');
    $allIds = array_column($fullPlan['approved'], 'course_id');
    $dropAllPreview = create_enrollment_preview($pdo, $dropStudent, $dropSettings, null, $allIds);
    rejected(fn() => confirm_enrollment($pdo, $dropStudent, $dropSettings, body_for($dropAllPreview)), 'confirming with all available courses dropped is rejected');
    $dropPreview = create_enrollment_preview($pdo, $dropStudent, $dropSettings, null, [$dropCourseId]);
    verify(count($dropPreview['plan']['approved']) === count($fullPlan['approved']) - 1
        && count($dropPreview['plan']['dropped']) === 1
        && $dropPreview['plan']['dropped'][0]['course_id'] === $dropCourseId
        && (float)$dropPreview['plan']['total_credits'] === (float)$fullPlan['total_credits'] - (float)$dropCourseCredits,
        'dropping an available course excludes it from approved courses and total credits');
    $dropReceipt = confirm_enrollment($pdo, $dropStudent, $dropSettings, body_for($dropPreview));
    verify(!in_array($dropCourseId, $dropReceipt['active_course_ids'], true)
        && count($dropReceipt['plan']['dropped']) === 1
        && $dropReceipt['plan']['dropped'][0]['course_id'] === $dropCourseId,
        'confirmed enrollment omits dropped courses from active enrollments and retains them in the receipt');
    $accountQuery->execute([$dropStudent]);
    verify(public_viewer($accountQuery->fetch())['isIrregular'] === true, 'dropping an available course during enrollment marks the student irregular on the dashboard');
    $pdo->exec("UPDATE academic_settings SET academic_year_start=9003,semester=1,course_enrollment_status='ongoing' WHERE settings_id=1");
    $nextYearSettings = enrollment_settings($pdo);
    $nextYearTerm = test_term(9003, 1);
    $pdo->exec("INSERT INTO sections(program_id,year_level,section_letter) VALUES ('CS-02',2,'Y')");
    $nextYearSection = (int)$pdo->lastInsertId();
    $pdo->prepare('UPDATE users SET year_level=2 WHERE user_id=?')->execute([$dropStudent]);
    $pdo->prepare('UPDATE student_sections SET section_id=? WHERE student_user_id=?')->execute([$nextYearSection, $dropStudent]);
    prepare_test_offerings('CS-02', 2, 1, $nextYearSection, $nextYearTerm);
    prepare_test_offerings('CS-02', 1, 1, $dropSection, $nextYearTerm);
    $nextYearPlan = enrollment_plan($pdo, $dropStudent, $nextYearSettings);
    verify(in_array($dropCourseId, array_column($nextYearPlan['retakes'], 'course_id'), true), 'a previously dropped course is offered as a retake in a future term');
    $pdo->prepare("INSERT INTO student_course_results(student_user_id,course_id,term_id,result_status,recorded_by_user_id) VALUES (?,?,?,'passed',?)")
        ->execute([$dropStudent, $dropCourseId, $nextYearTerm, $dropStudent]);
    $accountQuery->execute([$dropStudent]);
    verify(public_viewer($accountQuery->fetch())['isIrregular'] === false, 'passing the previously dropped course clears the irregular flag');

    // Test Option A: dropping a confirmed student from a section cancels their current-term enrollment
    // when no grades or attendance exist, and blocks when grades or attendance exist.
    $pdo->exec("UPDATE academic_settings SET academic_year_start=9004,semester=1,course_enrollment_status='ongoing' WHERE settings_id=1");
    $secDropSettings = enrollment_settings($pdo);
    $secDropTerm = enrollment_term($pdo, $secDropSettings) ?: ['term_id' => test_term(9004, 1), 'academic_year_start' => 9004, 'semester' => 1];
    $pdo->exec("INSERT INTO sections(program_id,year_level,section_letter) VALUES ('CS-02',1,'X')");
    $secXId = (int)$pdo->lastInsertId();
    $secX = $pdo->query("SELECT * FROM sections WHERE section_id = {$secXId}")->fetch();
    prepare_test_offerings('CS-02', 1, 1, $secXId, (int)$secDropTerm['term_id']);

    // 1. Clean drop of a confirmed student (who also dropped 1 course during enrollment)
    $cleanDropStudent = test_student('CS-02', 1, $secXId);
    $cleanPlan = enrollment_plan($pdo, $cleanDropStudent, $secDropSettings);
    $cleanPreview = create_enrollment_preview($pdo, $cleanDropStudent, $secDropSettings, null, [$cleanPlan['approved'][0]['course_id']]);
    confirm_enrollment($pdo, $cleanDropStudent, $secDropSettings, body_for($cleanPreview));
    $dropOutcome = drop_student_from_section($pdo, $secX, $cleanDropStudent, $secDropTerm, $admin);
    verify($dropOutcome['enrollment_cancelled'] === true && $dropOutcome['removed_enrollments'] === count($cleanPreview['plan']['approved']),
        'dropping a confirmed student without grades or attendance cancels their current-term enrollment');
    verify(enrollment_receipt($pdo, $cleanDropStudent, (int)$secDropTerm['term_id']) === null,
        'cancelled enrollment leaves no receipt for the active term');
    $q = $pdo->prepare('SELECT COUNT(*) FROM student_sections WHERE student_user_id = ?');
    $q->execute([$cleanDropStudent]);
    verify((int)$q->fetchColumn() === 0, 'dropping removes the student from student_sections');
    $accountQuery->execute([$cleanDropStudent]);
    verify(public_viewer($accountQuery->fetch())['isIrregular'] === false,
        'cancelling the enrollment also cleans up its dropped courses so the student is no longer irregular');
    $q = $pdo->prepare("SELECT COUNT(*) FROM enrollment_audit WHERE student_user_id = ? AND action = 'section_student_dropped'");
    $q->execute([$cleanDropStudent]);
    verify((int)$q->fetchColumn() === 1, 'dropping a confirmed student writes an audit entry');

    // 2. Blocked when grades exist in the current term
    $gradedDropStudent = test_student('CS-02', 1, $secXId);
    $gradedPreview = create_enrollment_preview($pdo, $gradedDropStudent, $secDropSettings);
    $gradedReceipt = confirm_enrollment($pdo, $gradedDropStudent, $secDropSettings, body_for($gradedPreview));
    $pdo->prepare("INSERT INTO student_course_results(student_user_id,course_id,term_id,result_status,final_grade,recorded_by_user_id) VALUES (?,?,?,'passed','1.50',?)")
        ->execute([$gradedDropStudent, $gradedReceipt['active_course_ids'][0], (int)$secDropTerm['term_id'], $registrar]);
    rejected(fn() => drop_student_from_section($pdo, $secX, $gradedDropStudent, $secDropTerm, $admin),
        'dropping a confirmed student with recorded current-term grades is rejected');

    // 3. Blocked when attendance records exist in the current term
    $attDropStudent = test_student('CS-02', 1, $secXId);
    $attPreview = create_enrollment_preview($pdo, $attDropStudent, $secDropSettings);
    $attReceipt = confirm_enrollment($pdo, $attDropStudent, $secDropSettings, body_for($attPreview));
    $attOfferingId = (int)$attReceipt['plan']['approved'][0]['offering_id'];
    $pdo->exec("INSERT IGNORE INTO rooms(room_number,room_name,is_laboratory) VALUES ('TEST-DROP-RM','Test Drop Room',FALSE)");
    $pdo->prepare("INSERT INTO class_meetings(offering_id,day_of_week,start_time,end_time,room,session_type) VALUES (?,'monday','08:00:00','09:00:00','TEST-DROP-RM','lecture')")
        ->execute([$attOfferingId]);
    $meetingId = (int)$pdo->lastInsertId();
    $pdo->prepare("INSERT INTO attendance_kiosks(kiosk_name,room,secret_hash,created_by_user_id) VALUES ('Test Drop Kiosk','TEST-DROP-RM',REPEAT('a',64),?)")
        ->execute([$admin]);
    $kioskId = (int)$pdo->lastInsertId();
    $pdo->prepare("INSERT INTO attendance_sessions(meeting_id,kiosk_id,session_date,starts_at,ends_at,attendance_deadline) VALUES (?,?,'2026-09-01','2026-09-01 08:00:00','2026-09-01 09:00:00','2026-09-01 08:10:00')")
        ->execute([$meetingId, $kioskId]);
    $sessionId = (int)$pdo->lastInsertId();
    $pdo->prepare("INSERT INTO attendance_records(session_id,student_user_id,attendance_status,verification_method) VALUES (?,?,'present','staff_verified')")
        ->execute([$sessionId, $attDropStudent]);
    rejected(fn() => drop_student_from_section($pdo, $secX, $attDropStudent, $secDropTerm, $admin),
        'dropping a confirmed student with current-term attendance records is rejected');

    $pdo->rollBack(); echo "{$checks} checks passed. All test records and settings rolled back.\n";
} catch (Throwable $error) {
    if ($pdo->inTransaction()) $pdo->rollBack(); fwrite(STDERR,$error->getMessage().PHP_EOL.$error->getTraceAsString().PHP_EOL); exit(1);
}

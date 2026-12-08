<?php
declare(strict_types=1);

require_once __DIR__ . '/database.php';
require_once __DIR__ . '/http.php';
require_once __DIR__ . '/course_prerequisite_tables.php';

function enrollment_settings(PDO $pdo): array
{
    // All enrollment, result, offering and term mutations take this lock first.
    return $pdo->query('SELECT * FROM academic_settings WHERE settings_id = 1 FOR UPDATE')->fetch();
}

function enrollment_term(PDO $pdo, array $settings): ?array
{
    $query = $pdo->prepare('SELECT * FROM academic_terms WHERE academic_year_start = ? AND semester = ?');
    $query->execute([$settings['academic_year_start'], $settings['semester']]);
    $term = $query->fetch();
    return $term ?: null;
}

function enrollment_student(PDO $pdo, int $studentId): array
{
    $query = $pdo->prepare("SELECT u.user_id,u.full_name,u.student_number,u.program_id,u.year_level,
        s.section_id,s.program_id AS section_program,s.year_level AS section_year,s.section_letter,s.is_active AS section_active,p.program_code,
        a.request_status
        FROM users u LEFT JOIN student_sections ss ON ss.student_user_id=u.user_id
        LEFT JOIN sections s ON s.section_id=ss.section_id
        LEFT JOIN programs p ON p.program_id=u.program_id
        LEFT JOIN student_applications a ON a.created_user_id=u.user_id
        WHERE u.user_id=? AND u.role='student' AND u.account_status='active' FOR UPDATE");
    $query->execute([$studentId]); $student = $query->fetch();
    if (!$student || !$student['student_number'] || !in_array($student['request_status'], [null, 'approved'], true)) {
        throw new RequestFailure(403, 'An approved student record is required for course enrollment.');
    }
    return $student;
}

function enrollment_receipt(PDO $pdo, int $studentId, int $termId): ?array
{
    $query=$pdo->prepare('SELECT submission_id,plan_json,confirmed_at FROM enrollment_submissions WHERE student_user_id=? AND term_id=?');
    $query->execute([$studentId,$termId]); $row=$query->fetch();
    if (!$row) return null;
    $enrollments = $pdo->prepare("SELECT e.course_id, e.credits, i.full_name AS instructor_name FROM enrollments e
        JOIN course_offerings co ON co.offering_id = e.offering_id LEFT JOIN instructors i ON i.instructor_id = co.instructor_id
        WHERE e.submission_id = ? AND e.status = 'approved'");
    $enrollments->execute([$row['submission_id']]);
    $active = $enrollments->fetchAll();
    $names = array_column($active, 'instructor_name', 'course_id');
    $plan = json_decode($row['plan_json'],true,flags:JSON_THROW_ON_ERROR);
    foreach (['approved', 'retakes'] as $group) {
        foreach ($plan[$group] as &$course) $course['instructor_name'] = $names[$course['course_id']] ?? null;
        unset($course);
    }
    if (!empty($plan['advance_course'])) {
        $plan['advance_course']['instructor_name'] = $names[$plan['advance_course']['course_id']] ?? null;
    }
    return ['submission_id'=>(int)$row['submission_id'],'confirmed_at'=>$row['confirmed_at'],
        'plan'=>$plan,
        'active_course_ids'=>array_map('intval', array_column($active, 'course_id')),
        'active_credits'=>array_sum(array_column($active, 'credits'))];
}

function enrollment_context(PDO $pdo, int $studentId, array $settings): array
{
    $term=enrollment_term($pdo,$settings);
    $student=enrollment_student($pdo,$studentId);
    $reason=null;
    if ($settings['course_enrollment_status'] !== 'ongoing') $reason='Enrollment is currently closed. You can view an existing confirmation below.';
    elseif (!$term) $reason='The active academic year and semester have not been configured.';
    elseif (!$student['section_id']) $reason='Your section has not been assigned. Please contact the registrar.';
    elseif (!$student['section_active']) $reason='Your section has been promoted. Please update your section assignment.';
    elseif ($student['program_id'] !== $student['section_program'] || (int)$student['year_level'] !== (int)$student['section_year']) {
        $reason='Your section and academic record do not match. Please contact the registrar.';
    }
    return ['available'=>$reason===null,'message'=>$reason,'term'=>$term,'student'=>$student,
        'receipt'=>$term ? enrollment_receipt($pdo,$studentId,(int)$term['term_id']) : null];
}

function enrollment_plan(PDO $pdo, int $studentId, array $settings, ?int $advanceId = null, array $droppedCourseIds = []): array
{
    $context=enrollment_context($pdo,$studentId,$settings);
    if (!$context['available']) throw new RequestFailure(409,$context['message']);
    if ($context['receipt']) throw new RequestFailure(409,'Your enrollment for this term is already confirmed.');
    return build_enrollment_plan($pdo, $studentId, $settings, $context, $advanceId, $droppedCourseIds);
}

function build_enrollment_plan(PDO $pdo, int $studentId, array $settings, array $context, ?int $advanceId = null, array $droppedCourseIds = []): array
{
    $student=$context['student']; $term=$context['term'];
    $query=$pdo->prepare('SELECT rc.checklist_id,rc.source_sha256,rc.credit_threshold_basis,cc.*,c.credits,
        cp.minimum_year,cp.minimum_credit_percent FROM reference_checklists rc
        JOIN checklist_courses cc ON cc.checklist_id=rc.checklist_id
        JOIN courses c ON c.course_id=cc.course_id
        JOIN course_programs cp ON cp.course_id=c.course_id AND cp.program_id=rc.program_id
        WHERE rc.program_id=? ORDER BY cc.year_level,cc.semester,cc.source_row LOCK IN SHARE MODE');
    $query->execute([$student['program_id']]); $curriculum=$query->fetchAll();
    $defaults=array_filter($curriculum,static fn($c)=>(int)$c['year_level']===(int)$student['section_year'] && (int)$c['semester']===(int)$term['semester']);
    if (!$defaults) throw new RequestFailure(409,'No reference checklist is configured for your program, year, and semester.');
    $query=$pdo->prepare('SELECT r.*,t.academic_year_start,t.semester FROM student_course_results r JOIN academic_terms t USING(term_id)
        WHERE r.student_user_id=? AND (t.academic_year_start < ? OR (t.academic_year_start=? AND t.semester < ?))
        ORDER BY t.academic_year_start DESC,t.semester DESC,r.result_id DESC LOCK IN SHARE MODE');
    $query->execute([$studentId,$term['academic_year_start'],$term['academic_year_start'],$term['semester']]); $history=$query->fetchAll();
    $query=$pdo->prepare('SELECT DISTINCT d.course_id FROM enrollment_dropped_courses d JOIN academic_terms t USING(term_id)
        WHERE d.student_user_id=? AND (t.academic_year_start < ? OR (t.academic_year_start=? AND t.semester < ?))
        ORDER BY d.course_id LOCK IN SHARE MODE');
    $query->execute([$studentId,$term['academic_year_start'],$term['academic_year_start'],$term['semester']]);
    $previouslyDropped=array_fill_keys(array_map('intval',$query->fetchAll(PDO::FETCH_COLUMN)),true);
    $passed=[]; $latest=[]; $attempted=[];
    foreach ($history as $result) {
        $id=(int)$result['course_id']; $latest[$id] ??= $result['result_status'];
        if ($result['result_status'] !== 'dropped') $attempted[$id]=true;
        if ($result['result_status']==='passed') $passed[$id]=true;
    }
    $table=COURSE_PREREQUISITE_TABLES[$student['program_id']] ?? DEFAULT_COURSE_PREREQUISITE_TABLE;
    $query=$pdo->prepare("SELECT r.course_id,r.prerequisite_course_id,c.course_code FROM {$table} r
        JOIN courses c ON c.course_id=r.prerequisite_course_id WHERE r.program_id=? ORDER BY r.course_id,r.prerequisite_course_id LOCK IN SHARE MODE");
    $query->execute([$student['program_id']]); $rules=$query->fetchAll(); $prerequisites=[];
    foreach ($rules as $rule) $prerequisites[$rule['course_id']][]=$rule;
    $mayTakeNextYear = false;
    foreach ($defaults as $course) {
        if (isset($passed[$course['course_id']])) continue;
        foreach ($prerequisites[$course['course_id']] ?? [] as $rule) {
            $required = $rule['prerequisite_course_id'];
            if (!isset($passed[$required]) && ($latest[$required] ?? null) === 'failed') $mayTakeNextYear = true;
        }
    }
    $query=$pdo->prepare("SELECT co.*,s.year_level,s.section_letter,p.program_code,i.full_name AS instructor_name,
        (SELECT COUNT(*) FROM enrollments e WHERE e.offering_id=co.offering_id AND e.status='approved') AS occupied
        FROM course_offerings co JOIN sections s USING(section_id) JOIN programs p USING(program_id)
        LEFT JOIN instructors i ON i.instructor_id = co.instructor_id
        WHERE co.term_id=? AND s.program_id=? AND s.is_active=TRUE ORDER BY co.offering_id FOR UPDATE");
    $query->execute([$term['term_id'],$student['program_id']]); $offerings=[];
    foreach ($query->fetchAll() as $offering) $offerings[$offering['course_id']][]=$offering;
    $totalProgramCredits=0; $countedCredits=0;
    $basis=$curriculum[0]['credit_threshold_basis'];
    foreach ($curriculum as $course) {
        $totalProgramCredits+=(float)$course['credits'];
        if (isset(($basis==='passed' ? $passed : $attempted)[$course['course_id']])) $countedCredits+=(float)$course['credits'];
    }
    $approved=[]; $retakes=[]; $blocked=[]; $completed=[]; $advanceOptions=[];
    foreach ($curriculum as $course) {
        $id=(int)$course['course_id'];
        $isDefault=(int)$course['year_level']===(int)$student['section_year'] && (int)$course['semester']===(int)$term['semester'];
        $isRetake=!isset($passed[$id]) && (($latest[$id] ?? '')==='failed' || isset($previouslyDropped[$id]));
        $isAdvance = $mayTakeNextYear && !$isDefault && !$isRetake && !isset($passed[$id])
            && (int)$course['year_level'] === (int)$student['section_year'] + 1;
        if (!$isDefault && !$isRetake && !$isAdvance) continue;
        $row=['course_id'=>$id,'course_code'=>$course['display_code'],'course_title'=>$course['display_title'],
            'credits'=>(float)$course['credits'],'is_retake'=>$isRetake,'offering_id'=>null,'teaching_section'=>null,'instructor_name'=>null,'reasons'=>[]];
        if (isset($passed[$id])) { $completed[]=$row; continue; }
        foreach ($prerequisites[$id] ?? [] as $prerequisite) {
            $required = $prerequisite['prerequisite_course_id'];
            if (isset($passed[$required])) continue;
            $incomplete = ($latest[$required] ?? null) === 'incomplete';
            $row['reasons'][] = [
                'code' => $incomplete ? 'PREREQUISITE_INCOMPLETE' : 'PREREQUISITE_NOT_PASSED',
                'message' => $incomplete
                    ? 'Resolve the INC in ' . $prerequisite['course_code'] . ' with a passing grade before enrolling in ' . $row['course_code'] . '.'
                    : 'Pass ' . $prerequisite['course_code'] . ' before enrolling in ' . $row['course_code'] . '.',
            ];
        }
        if ($course['minimum_year'] && (int)$student['section_year']<(int)$course['minimum_year']) $row['reasons'][]=[
            'code'=>'STANDING_NOT_MET','message'=>'Year '.$course['minimum_year'].' standing is required.'];
        if ($course['minimum_credit_percent'] && ($totalProgramCredits<=0 || $countedCredits*100 < (int)$course['minimum_credit_percent']*$totalProgramCredits)) {
            $row['reasons'][]=['code'=>'CREDIT_THRESHOLD_NOT_MET','message'=>$course['minimum_credit_percent'].'% of curriculum credits must be '.($basis==='passed'?'passed':'taken in prior terms').'.'];
        }
        if (($latest[$id] ?? '')==='incomplete') $row['reasons'][]=['code'=>'INCOMPLETE_RESULT','message'=>'Resolve the incomplete result with the registrar first.'];
        $choices=$offerings[$id] ?? [];
        // Default subjects belong to the home section. Retakes may use another year section in the same program.
        $choices=array_values(array_filter($choices,static fn($o)=>$isRetake || ($isAdvance
            ? (int)$o['year_level']===(int)$course['year_level']
            : (int)$o['section_id']===(int)$student['section_id'])));
        usort($choices,static fn($a,$b)=>[((int)$a['section_id']===(int)$student['section_id']?0:1),(int)$a['offering_id']] <=> [((int)$b['section_id']===(int)$student['section_id']?0:1),(int)$b['offering_id']]);
        $open=array_values(array_filter($choices,static fn($o)=>$o['offering_status']==='open'));
        $available=array_values(array_filter($open,static fn($o)=>$o['max_slots']===null || (int)$o['occupied']<(int)$o['max_slots']));
        if (!$available) $row['reasons'][]=['code'=>$open?'OFFERING_FULL':'NO_OPEN_OFFERING',
            'message'=>$open?'All compatible offerings are full.':'No open offering is prepared for this subject. Contact the registrar.'];
        else {
            $selected=$available[0]; $row['offering_id']=(int)$selected['offering_id'];
            $row['teaching_section']=$selected['program_code'].'-'.$selected['year_level'].$selected['section_letter'];
            $row['instructor_name']=$selected['instructor_name'];
        }
        if ($isAdvance) {
            if (!$row['reasons']) {
                $advanceOptions[$id] = $row;
            }
        } elseif ($row['reasons']) $blocked[]=$row;
        elseif ($isRetake) $retakes[]=$row;
        else $approved[]=$row;
    }
    $normalizedDrops=[];
    foreach ($droppedCourseIds as $courseId) {
        if (!is_int($courseId) || $courseId < 1) {
            throw new RequestFailure(422, 'Choose valid subjects to drop from your enrollment.');
        }
        $normalizedDrops[$courseId] = true;
    }
    $eligibleIds = array_fill_keys(array_column([...$approved, ...$retakes], 'course_id'), true);
    foreach (array_keys($normalizedDrops) as $dropId) {
        if (!isset($eligibleIds[$dropId])) {
            throw new RequestFailure(409, 'One or more dropped subjects are not available in your current enrollment plan. Refresh to review your options.');
        }
    }
    $dropped=[];
    $keepCourse = static function (array $course) use ($normalizedDrops, &$dropped): bool {
        if (isset($normalizedDrops[$course['course_id']])) {
            $dropped[] = $course;
            return false;
        }
        return true;
    };
    $approved = array_values(array_filter($approved, $keepCourse));
    $retakes = array_values(array_filter($retakes, $keepCourse));
    $advanceCourse = $advanceOptions[$advanceId] ?? null;
    if ($advanceId !== null && $advanceCourse === null) {
        throw new RequestFailure(409, 'A selected next-year subject is no longer eligible. Refresh to see your options.');
    }
    $plan=['term_id'=>(int)$term['term_id'],'academic_year'=>$term['academic_year_start'].'–'.((int)$term['academic_year_start']+1),
        'semester'=>(int)$term['semester'],'section_id'=>(int)$student['section_id'],
        'section'=>$student['program_code'].'-'.$student['section_year'].$student['section_letter'],
        'approved'=>$approved,'retakes'=>$retakes,'dropped'=>$dropped,'blocked'=>$blocked,'completed'=>$completed,
        'advance_options'=>array_values($advanceOptions),'advance_course'=>$advanceCourse,
        'total_credits'=>array_sum(array_column([...$approved,...$retakes],'credits')) + ($advanceCourse['credits'] ?? 0),
        'evidence_hash'=>hash('sha256',json_encode([$student,$curriculum,$history,$previouslyDropped,$rules,$settings['course_enrollment_status']],JSON_THROW_ON_ERROR))];
    $plan['plan_hash']=hash('sha256',json_encode($plan,JSON_THROW_ON_ERROR));
    return $plan;
}

function create_enrollment_preview(PDO $pdo, int $studentId, array $settings, mixed $advanceId = null, mixed $droppedCourseIds = []): array
{
    if ($advanceId !== null && (!is_int($advanceId) || $advanceId < 1)) {
        throw new RequestFailure(422, 'Choose at most one next-year subject from the enrollment options.');
    }
    if (!is_array($droppedCourseIds)) {
        throw new RequestFailure(422, 'Choose valid subjects to drop from your enrollment.');
    }
    $normalizedDrops = [];
    foreach ($droppedCourseIds as $courseId) {
        if (!is_int($courseId) || $courseId < 1) {
            throw new RequestFailure(422, 'Choose valid subjects to drop from your enrollment.');
        }
        $normalizedDrops[$courseId] = $courseId;
    }
    ksort($normalizedDrops);
    $plan=enrollment_plan($pdo,$studentId,$settings,$advanceId,array_values($normalizedDrops)); $id=bin2hex(random_bytes(16));
    $pdo->prepare('INSERT INTO enrollment_previews(preview_id,student_user_id,term_id,plan_hash,plan_json,expires_at) VALUES (?,?,?,?,?,DATE_ADD(NOW(),INTERVAL 15 MINUTE))')
        ->execute([$id,$studentId,$plan['term_id'],$plan['plan_hash'],json_encode($plan,JSON_THROW_ON_ERROR)]);
    return ['preview_id'=>$id,'plan'=>$plan];
}

function confirm_enrollment(PDO $pdo, int $studentId, array $settings, array $body): array
{
    $previewId=input_text($body,'preview_id'); $hash=input_text($body,'plan_hash'); $key=input_text($body,'idempotency_key');
    if (!preg_match('/^[a-f0-9]{32}$/D',$previewId) || !preg_match('/^[a-f0-9]{64}$/D',$hash) || !preg_match('/^[a-f0-9-]{36}$/D',$key)) {
        throw new RequestFailure(422,'Review a generated enrollment preview before confirming.');
    }
    $query=$pdo->prepare('SELECT *,expires_at > NOW() AS unexpired FROM enrollment_previews WHERE preview_id=? AND student_user_id=? FOR UPDATE');
    $query->execute([$previewId,$studentId]); $preview=$query->fetch();
    if (!$preview || !hash_equals($preview['plan_hash'],$hash)) throw new RequestFailure(409,'The enrollment preview is invalid. Generate a new preview.');
    $query=$pdo->prepare('SELECT preview_id,term_id,idempotency_key,plan_hash FROM enrollment_submissions WHERE student_user_id=? AND (term_id=? OR idempotency_key=?) FOR UPDATE');
    $query->execute([$studentId,$preview['term_id'],$key]); $existing=$query->fetchAll();
    foreach ($existing as $row) {
        if ($row['idempotency_key']===$key && ($row['preview_id']!==$previewId || $row['plan_hash']!==$hash)) throw new RequestFailure(409,'This confirmation key was already used for a different preview.');
    }
    foreach ($existing as $row) if ((int)$row['term_id']===(int)$preview['term_id']) return enrollment_receipt($pdo,$studentId,(int)$preview['term_id']);
    if (!$preview['unexpired']) throw new RequestFailure(409,'Your preview expired. Generate a new preview before confirming.');
    $reviewed = json_decode($preview['plan_json'], true, flags: JSON_THROW_ON_ERROR);
    $droppedIds = array_map(static fn(array $course): int => (int)$course['course_id'], $reviewed['dropped'] ?? []);
    $plan=enrollment_plan($pdo,$studentId,$settings,$reviewed['advance_course']['course_id'] ?? null,$droppedIds);
    if (!hash_equals($plan['plan_hash'],$hash)) throw new RequestFailure(409,'Enrollment availability or academic records changed. Review a new preview before confirming.');
    $selected=[...$plan['approved'],...$plan['retakes']];
    if ($plan['advance_course']) $selected[] = $plan['advance_course'];
    if (!$selected) {
        throw new RequestFailure(409, $plan['dropped']
            ? 'Keep at least one available subject to confirm your enrollment.'
            : 'No eligible subjects are available for confirmation. Contact the registrar.');
    }
    $pdo->prepare('INSERT INTO enrollment_submissions(student_user_id,term_id,section_id,preview_id,idempotency_key,plan_hash,total_credits,plan_json) VALUES (?,?,?,?,?,?,?,?)')
        ->execute([$studentId,$plan['term_id'],$plan['section_id'],$previewId,$key,$hash,$plan['total_credits'],json_encode($plan,JSON_THROW_ON_ERROR)]);
    $submission=(int)$pdo->lastInsertId();
    save_enrollment_courses($pdo, $selected, $submission, $studentId, $plan['term_id']);
    if ($plan['dropped']) {
        $insertDrop = $pdo->prepare('INSERT INTO enrollment_dropped_courses(submission_id,student_user_id,course_id,term_id) VALUES (?,?,?,?)');
        foreach ($plan['dropped'] as $course) {
            $insertDrop->execute([$submission, $studentId, $course['course_id'], $plan['term_id']]);
        }
    }
    enrollment_audit($pdo,$studentId,$studentId,'enrollment_confirmed',[
        'submission_id'=>$submission,'preview_id'=>$previewId,'plan_hash'=>$hash,
        'courses'=>count($selected),'credits'=>$plan['total_credits'],
        'dropped_course_ids'=>array_column($plan['dropped'],'course_id'),
    ]);
    return enrollment_receipt($pdo,$studentId,$plan['term_id']);
}

function review_conditional_courses(PDO $pdo, int $studentId, array $settings, array $context): ?array
{
    if (!$context['available'] || !$context['receipt']) return null;
    $receipt = $context['receipt'];
    // Only courses whose original confirmation showed an INC blocker may be added later.
    $held = array_values(array_filter($receipt['plan']['blocked'], static fn(array $course): bool =>
        in_array('PREREQUISITE_INCOMPLETE', array_column($course['reasons'], 'code'), true)));
    if (!$held) return null;
    $ids = array_column($held, 'course_id');
    $stillHeld = static fn(array $course): bool => in_array($course['course_id'], $ids, true);
    $current = build_enrollment_plan($pdo, $studentId, $settings, $context);
    $review = [
        'courses' => array_values(array_filter([...$current['approved'], ...$current['retakes']], $stillHeld)),
        'blocked' => array_values(array_filter($current['blocked'], $stillHeld)),
        'completed' => array_values(array_filter($current['completed'], $stillHeld)),
        'held_ids' => $ids,
    ];
    $review['plan_hash'] = hash('sha256', json_encode([$receipt['submission_id'], $review, $current['evidence_hash']], JSON_THROW_ON_ERROR));
    return $review;
}

function confirm_conditional_courses(PDO $pdo, int $studentId, array $settings, array $body): array
{
    $hash = input_text($body, 'plan_hash');
    if (!preg_match('/^[a-f0-9]{64}$/D', $hash)) throw new RequestFailure(422, 'Review your newly eligible courses before confirming.');
    $context = enrollment_context($pdo, $studentId, $settings);
    $receipt = $context['receipt'];
    if ($receipt && ($receipt['plan']['conditional_plan_hash'] ?? null) === $hash) return $receipt;
    if (!$context['available']) throw new RequestFailure(409, $context['message']);
    $review = review_conditional_courses($pdo, $studentId, $settings, $context);
    if (!$review || !$review['courses'] || !hash_equals($review['plan_hash'], $hash)) {
        throw new RequestFailure(409, 'Your eligible courses changed. Refresh your enrollment to review them again.');
    }

    $plan = $receipt['plan'];
    $submission = $receipt['submission_id'];
    $termId = $plan['term_id'];
    save_enrollment_courses($pdo, $review['courses'], $submission, $studentId, $termId);
    $addedIds = array_column($review['courses'], 'course_id');
    foreach ($review['courses'] as $course) $plan[$course['is_retake'] ? 'retakes' : 'approved'][] = $course;
    $plan['blocked'] = array_values(array_filter($plan['blocked'], static fn(array $course): bool => !in_array($course['course_id'], $addedIds, true)));
    $plan['total_credits'] += array_sum(array_column($review['courses'], 'credits'));
    $plan['conditional_plan_hash'] = $hash;
    $pdo->prepare('UPDATE enrollment_submissions SET plan_json = ?, total_credits = ? WHERE submission_id = ?')
        ->execute([json_encode($plan, JSON_THROW_ON_ERROR), $plan['total_credits'], $submission]);
    enrollment_audit($pdo, $studentId, $studentId, 'conditional_courses_confirmed', [
        'submission_id' => $submission, 'term_id' => $termId, 'plan_hash' => $hash, 'courses' => $review['courses'],
    ]);
    return enrollment_receipt($pdo, $studentId, $termId);
}

function save_enrollment_courses(PDO $pdo, array $courses, int $submissionId, int $studentId, int $termId): void
{
    $insert = $pdo->prepare('INSERT INTO enrollments(submission_id,student_user_id,offering_id,course_id,term_id,is_retake,credits) VALUES (?,?,?,?,?,?,?)');
    foreach ($courses as $course) {
        $insert->execute([$submissionId, $studentId, $course['offering_id'], $course['course_id'], $termId, (int)$course['is_retake'], $course['credits']]);
    }
}

function enrollment_audit(PDO $pdo, int $actor, ?int $student, string $action, array $details): void
{
    $pdo->prepare('INSERT INTO enrollment_audit(actor_user_id,student_user_id,action,details_json) VALUES (?,?,?,?)')
        ->execute([$actor,$student,$action,json_encode($details,JSON_THROW_ON_ERROR)]);
}

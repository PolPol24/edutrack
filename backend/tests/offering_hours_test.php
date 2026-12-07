<?php
declare(strict_types=1);
require_once __DIR__.'/../offering_schedules.php';
require_once __DIR__.'/../course_instructors.php';
require_once __DIR__.'/../attendance_rules.php';
if (PHP_SAPI!=='cli') { http_response_code(404); exit; }
$pdo=rebuild_database(); $checks=0;
function check_offering_hours(bool $condition,string $label): void {
    global $checks;
    if (!$condition) throw new RuntimeException('FAILED: '.$label);
    $checks++; echo 'PASS '.$label.PHP_EOL;
}
try {
    $pdo->beginTransaction(); enrollment_settings($pdo);
    $pdo->exec("UPDATE academic_settings SET academic_year_start=9300,semester=1 WHERE settings_id=1");
    $pdo->exec('INSERT IGNORE INTO academic_terms(academic_year_start,semester) VALUES (9300,1)');
    $termId=(int)$pdo->query('SELECT term_id FROM academic_terms WHERE academic_year_start=9300 AND semester=1')->fetchColumn();
    $tag='H'.strtoupper(bin2hex(random_bytes(3)));
    $sections=[]; $checklists=[];
    foreach (['A','B'] as $program) {
        $code=$tag.$program;
        $pdo->prepare('INSERT INTO programs(program_id,program_code,program_name) VALUES (?,?,?)')->execute([$code,$code,'Hours fixture '.$program]);
        $pdo->prepare("INSERT INTO sections(program_id,year_level,section_letter) VALUES (?,1,'A')")->execute([$code]);
        $sections[$program]=(int)$pdo->lastInsertId();
        $pdo->prepare("INSERT INTO reference_checklists(program_id,source_file,source_sha256) VALUES (?,'Hours fixture',REPEAT('0',64))")->execute([$code]);
        $checklists[$program]=(int)$pdo->lastInsertId();
    }
    $courses=[];
    foreach ([[2,3],[3,0],[1.5,0.5]] as $index=>[$lecture,$lab]) {
        $code=$tag.($index+1);
        $pdo->prepare("INSERT INTO courses(course_code,course_name,course_description,credits,lecture_hours,laboratory_hours,contact_hours_source) VALUES (?,?,'',3,?,?,'manual')")
            ->execute([$code,'Offering hours fixture',$lecture,$lab]);
        $courses[]=(int)$pdo->lastInsertId();
        replace_course_instructors($pdo,$courses[$index],[$tag.' Instructor '.($index+1)]);
        foreach (['A','B'] as $program) {
            $pdo->prepare('INSERT INTO course_programs(course_id,program_id) VALUES (?,?)')->execute([$courses[$index],$tag.$program]);
        }
    }
    // Intentionally disagree with the shared course to detect accidental program-specific reads.
    foreach (['A'=>[180,0],'B'=>[60,360]] as $program=>[$lecture,$lab]) {
        $pdo->prepare("INSERT INTO checklist_courses(checklist_id,course_id,year_level,semester,display_code,display_title,source_row,source_prerequisite,lecture_minutes,laboratory_minutes)
            VALUES (?,?,1,1,?,'Fixture',1,'',?,?)")->execute([$checklists[$program],$courses[0],$tag.'1',$lecture,$lab]);
    }
    $pdo->prepare("INSERT INTO checklist_courses(checklist_id,course_id,year_level,semester,display_code,display_title,source_row,source_prerequisite)
        VALUES (?,?,1,1,?,'Fixture',2,'')")->execute([$checklists['A'],$courses[1],$tag.'2']);
    prepare_curriculum_offerings($pdo,['term_id'=>$termId,'semester'=>1]);
    $ours=static function () use($pdo,$tag): array {
        return array_values(array_filter(current_offerings($pdo),static fn(array $row): bool=>str_starts_with($row['course_code'],$tag)));
    };
    $rows=$ours();
    $shared=array_values(array_filter($rows,static fn(array $row): bool=>$row['course_code']===$tag.'1'));
    check_offering_hours(count($rows)===3 && count($shared)===2,'bulk offering generation exposes course contact hours for both programs');
    check_offering_hours(array_unique(array_column($shared,'lecture_minutes'))===[120]
        && array_unique(array_column($shared,'laboratory_minutes'))===[180], 'generated offerings use the shared course hours rather than old program allocations');
    $lecture=array_values(array_filter($rows,static fn(array $row): bool=>$row['course_code']===$tag.'2'))[0];
    check_offering_hours((int)$lecture['laboratory_minutes']===0 && !(bool)$lecture['has_laboratory'] && $lecture['course_type']==='lecture_only','zero-lab offerings are pure lecture even without a checklist hour allocation');
    $ids=array_column($rows,'offering_id');
    prepare_curriculum_offerings($pdo,['term_id'=>$termId,'semester'=>1]);
    check_offering_hours(array_column($ours(),'offering_id')===$ids,'repeated generation keeps existing offering identities');
    assign_offering_instructors($pdo,$termId,[['course_id'=>$courses[2],'course_code'=>$tag.'3','section_id'=>$sections['A'],
        'program_id'=>$tag.'A','year_level'=>1,'section_letter'=>'A','section_name'=>$tag.'A-1A']]);
    $manual=array_values(array_filter($ours(),static fn(array $row): bool=>$row['course_code']===$tag.'3'))[0];
    check_offering_hours((int)$manual['lecture_minutes']===90 && (int)$manual['laboratory_minutes']===30,'manual retake offerings inherit fractional course hours without a checklist row');
    $rooms=['Lecture fixture'=>false,'Lab fixture'=>true];
    $sessions=[['session_type'=>'lecture','day_of_week'=>'monday','start_time'=>'07:00','end_time'=>'09:00','room'=>'Lecture fixture'],
        ['session_type'=>'laboratory','day_of_week'=>'tuesday','start_time'=>'07:00','end_time'=>'10:00','room'=>'Lab fixture']];
    check_offering_hours(count(validate_weekly_schedule($sessions,$shared[0],$rooms))===2,'schedule validation accepts exactly the inherited lecture and lab durations');
    $rejected=false;
    try { validate_weekly_schedule([$sessions[0]],$shared[0],$rooms); } catch (DomainException $e) { $rejected=true; }
    check_offering_hours($rejected,'a lab course cannot publish a lecture-only schedule');
    $pdo->prepare('UPDATE courses SET lecture_hours=3,laboratory_hours=0 WHERE course_id=?')->execute([$courses[0]]);
    $edited=array_values(array_filter($ours(),static fn(array $row): bool=>$row['course_code']===$tag.'1'));
    check_offering_hours(array_column($edited,'offering_id')===array_column($shared,'offering_id')
        && (int)$edited[0]['lecture_minutes']===180 && (int)$edited[1]['laboratory_minutes']===0,'existing offerings reflect course-hour edits without regenerating or copying data');
    $lectureOnly=[['session_type'=>'lecture','day_of_week'=>'monday','start_time'=>'07:00','end_time'=>'10:00','room'=>'Lecture fixture']];
    check_offering_hours(count(validate_weekly_schedule($lectureOnly,$edited[0],$rooms))===1,'changing lab time to zero enables a pure-lecture schedule');
    $rejected=false;
    try { validate_weekly_schedule($sessions,$edited[0],$rooms); } catch (DomainException $e) { $rejected=true; }
    check_offering_hours($rejected,'pure-lecture offerings reject leftover laboratory sessions');
    check_offering_hours(current_offerings($pdo,PHP_INT_MAX)===[],'student offering reads preserve enrollment access restrictions');
    $pdo->rollBack(); echo $checks.' offering contact-hour checks passed. All fixtures rolled back.'.PHP_EOL;
} catch(Throwable $error) {
    if($pdo->inTransaction())$pdo->rollBack();
    fwrite(STDERR,$error->getMessage().PHP_EOL.$error->getTraceAsString().PHP_EOL);exit(1);
}

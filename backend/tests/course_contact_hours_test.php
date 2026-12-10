<?php
declare(strict_types=1);
require_once __DIR__ . '/../course_contact_hours.php';
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
$pdo = rebuild_database(); $checks = 0;
function check_hours(bool $condition, string $label): void {
    global $checks;
    if (!$condition) throw new RuntimeException('FAILED: '.$label);
    $checks++; echo 'PASS '.$label.PHP_EOL;
}
try {
    $pdo->beginTransaction(); enrollment_settings($pdo);
    $source = json_decode(file_get_contents(__DIR__.'/../../config/course_contact_hours.json'),true,flags:JSON_THROW_ON_ERROR);
    $courses = array_column($pdo->query('SELECT * FROM courses')->fetchAll(),null,'course_code');
    $credits = array_column($courses,'credits','course_id');
    $programs = $pdo->query('SELECT * FROM course_programs ORDER BY course_id,program_id')->fetchAll();
    $labs = 0;
    foreach ($source['courses'] as $row) {
        $course = $courses[$row['course_code']] ?? null;
        if (!$course || (float)$course['lecture_hours'] !== (float)$row['lecture_hours']
            || (float)$course['laboratory_hours'] !== (float)$row['laboratory_hours']) {
            throw new RuntimeException('Hours do not match the imported checklist for '.$row['course_code']);
        }
        $expected = $row['laboratory_hours'] > 0 ? 'lecture_lab' : 'lecture_only';
        if ($course['course_type'] !== $expected) throw new RuntimeException('Incorrect type for '.$row['course_code']);
        $labs += (int)($expected === 'lecture_lab');
    }
    check_hours(count($source['courses'])===76 && $labs===36,'all 76 source courses have the expected hours and derived type');
    $query=$pdo->prepare('SELECT COUNT(*) FROM course_programs WHERE course_id=?'); $query->execute([$courses['ITEC 80']['course_id']]);
    check_hours((int)$query->fetchColumn()===2 && (float)$courses['ITEC 80']['lecture_hours']===2.0 && (float)$courses['ITEC 80']['laboratory_hours']===3.0,'BSCS and BSIT share one ITEC 80 record with the resolved contact hours');
    check_hours((float)$courses['DCIT 23']['laboratory_hours']===6.0 && (float)$courses['ITEC 50']['laboratory_hours']===3.0,'different checklist hours resolve to the source row with the larger lab requirement');
    check_hours((float)$courses['GNED 03']['lecture_hours']===3.0 && (float)$courses['CVSU 101']['lecture_hours']===1.0,'positive source hours take precedence over blank or negative placeholders');
    foreach (['COSC 199','ITEC 199','ITEC 200A','ITEC 200B'] as $code) {
        check_hours((float)$courses[$code]['lecture_hours']===0.0 && (float)$courses[$code]['laboratory_hours']===0.0,
            $code.' has zero contact hours when the source does not specify them');
    }
    check_hours(validated_course_contact_hours([])===null,'older clients can omit hours without resetting them');
    check_hours(validated_course_contact_hours(['lecture_hours'=>'2','laboratory_hours'=>'0'])===['2','0'],'whole-number and zero hours are accepted');
    foreach ([['lecture_hours'=>'1.50','laboratory_hours'=>'0'],['lecture_hours'=>1.5,'laboratory_hours'=>0],['lecture_hours'=>-1,'laboratory_hours'=>0],['lecture_hours'=>3],['lecture_hours'=>3,'laboratory_hours'=>'0.001'],
        ['lecture_hours'=>true,'laboratory_hours'=>0],['lecture_hours'=>'1e2','laboratory_hours'=>0],['lecture_hours'=>1000,'laboratory_hours'=>0]] as $body) {
        $rejected=false;
        try { validated_course_contact_hours($body); } catch (RequestFailure $error) { $rejected=$error->status===422; }
        check_hours($rejected,'invalid or incomplete contact hours are rejected');
    }
    $id=(int)$courses['DCIT 22']['course_id'];
    $update=$pdo->prepare("UPDATE courses SET lecture_hours=?,laboratory_hours=?,contact_hours_source='manual' WHERE course_id=?");
    $find=$pdo->prepare('SELECT lecture_hours,laboratory_hours,course_type FROM courses WHERE course_id=?');
    $update->execute([1.5,0,$id]); $find->execute([$id]); $row=$find->fetch();
    check_hours($row['course_type']==='lecture_only','setting lab hours to zero automatically makes the course pure lecture');
    $update->execute([1.5,0.25,$id]); $find->execute([$id]); $row=$find->fetch();
    check_hours($row['course_type']==='lecture_lab','positive fractional lab time automatically enables the lab classification');
    check_hours(seed_course_contact_hours($pdo)===0,'rerunning setup preserves manual hour changes');
    $pdo->prepare("UPDATE courses SET lecture_hours=0,laboratory_hours=0,contact_hours_source='unconfigured' WHERE course_id=?")->execute([$id]);
    check_hours(seed_course_contact_hours($pdo)===1 && seed_course_contact_hours($pdo)===0,'initializing unconfigured hours is idempotent');
    $rejected=false;
    try { $update->execute([3,-1,$id]); } catch (PDOException $error) { $rejected=true; }
    check_hours($rejected,'the database rejects negative contact hours');
    check_hours(array_column($pdo->query('SELECT course_id,credits FROM courses')->fetchAll(),'credits','course_id')===$credits
        && $pdo->query('SELECT * FROM course_programs ORDER BY course_id,program_id')->fetchAll()===$programs,
        'contact-hour changes preserve credits and program mappings');
    $pdo->rollBack(); echo $checks.' course contact-hour checks passed. All fixtures rolled back.'.PHP_EOL;
} catch (Throwable $error) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    fwrite(STDERR,$error->getMessage().PHP_EOL.$error->getTraceAsString().PHP_EOL); exit(1);
}

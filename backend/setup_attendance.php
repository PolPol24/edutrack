<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli') { http_response_code(404); exit; }
require_once __DIR__.'/database.php';
$pdo=rebuild_database();
$sql=file_get_contents(__DIR__.'/../database/attendance.sql');
foreach(preg_split('/;\s*(?:\r?\n|$)/',$sql,-1,PREG_SPLIT_NO_EMPTY) as $statement) $pdo->exec($statement);
$rows=json_decode(file_get_contents(__DIR__.'/../config/contact-hours.json'),true,512,JSON_THROW_ON_ERROR);
$update=$pdo->prepare('UPDATE checklist_courses cc JOIN reference_checklists rc ON rc.checklist_id=cc.checklist_id JOIN programs p ON p.program_id=rc.program_id SET cc.lecture_minutes=?,cc.laboratory_minutes=?,cc.contact_reference=? WHERE p.program_code=? AND cc.source_row=?');
foreach($rows as $row) { preg_match('/!D(\d+):/',$row['source_reference'],$m); $update->execute([$row['lecture_minutes'],$row['laboratory_minutes'],$row['source_reference'],$row['program_code'],(int)$m[1]]); }
$pdo->exec('UPDATE courses c SET has_laboratory=EXISTS(SELECT 1 FROM checklist_courses cc WHERE cc.course_id=c.course_id AND cc.laboratory_minutes>0)');
echo "Atlas attendance structures and official contact hours are ready. Existing enrollments are retained.\n";

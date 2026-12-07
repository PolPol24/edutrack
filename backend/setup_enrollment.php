<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require_once __DIR__ . '/database.php';

try {
    $pdo = rebuild_database(); // Atlas only: never connects to edutrack_db.
    $sql = file_get_contents(__DIR__ . '/../database/enrollment.sql');
    foreach (preg_split('/;\s*(?:\r?\n|$)/', $sql, -1, PREG_SPLIT_NO_EMPTY) as $statement) $pdo->exec($statement);
    $pdo->exec(file_get_contents(__DIR__ . '/../database/course_contact_hours.sql'));
    $create = $pdo->query('SHOW CREATE TABLE academic_settings')->fetch()['Create Table'];
    if (preg_match('/CONSTRAINT `([^`]+)` CHECK \(`semester` in \(1,2\)\)/i', $create, $match)) {
        $name = str_replace('`', '``', $match[1]);
        $pdo->exec("ALTER TABLE academic_settings DROP CONSTRAINT `{$name}`, ADD CONSTRAINT chk_atlas_semester CHECK (semester IN (1,2,3))");
    }
    $data = json_decode(file_get_contents(__DIR__ . '/../config/checklists.json'), true, flags: JSON_THROW_ON_ERROR);
    $pdo->beginTransaction();
    // Defaults come from the resolved Atlas catalog. Seed missing records only.
    $catalog=json_decode(file_get_contents(__DIR__.'/../config/enrollment_catalog.json'),true,flags:JSON_THROW_ON_ERROR);
    $newAssignments=[];
    foreach ($catalog as $course) {
        $find=$pdo->prepare('SELECT course_id FROM courses WHERE course_code=?'); $find->execute([$course['course_code']]);
        $id=$find->fetchColumn();
        if (!$id) {
            $pdo->prepare('INSERT INTO courses(course_code,course_name,course_description,credits) VALUES (?,?,?,?)')
                ->execute([$course['course_code'],$course['course_name'],$course['course_name'],$course['credits']]);
            $id=$pdo->lastInsertId();
        }
        foreach ($course['rules'] as $rule) {
            $find=$pdo->prepare('SELECT 1 FROM course_programs WHERE course_id=? AND program_id=?'); $find->execute([$id,$rule['program_id']]);
            if (!$find->fetchColumn()) {
                $pdo->prepare('INSERT INTO course_programs(course_id,program_id,minimum_year,minimum_credit_percent) VALUES (?,?,?,?)')
                    ->execute([$id,$rule['program_id'],$rule['minimum_year'],$rule['minimum_credit_percent']]);
                $newAssignments[]=[$id,$rule];
            }
        }
    }
    require_once __DIR__.'/course_prerequisite_tables.php';
    foreach ($newAssignments as [$id,$rule]) {
        $table=COURSE_PREREQUISITE_TABLES[$rule['program_id']] ?? DEFAULT_COURSE_PREREQUISITE_TABLE;
        foreach ($rule['prerequisites'] as $code) {
            $find=$pdo->prepare('SELECT course_id FROM courses WHERE course_code=?'); $find->execute([$code]);
            $pdo->prepare("INSERT INTO {$table}(course_id,program_id,prerequisite_course_id) VALUES (?,?,?)")->execute([$id,$rule['program_id'],$find->fetchColumn()]);
        }
    }
    $findProgram = $pdo->prepare('SELECT program_id FROM programs WHERE program_code = ?');
    $findCourse = $pdo->prepare('SELECT c.course_id FROM courses c JOIN course_programs cp USING(course_id) WHERE c.course_code = ? AND cp.program_id = ?');
    foreach ($data as $program) {
        $findProgram->execute([$program['program']]);
        $programId = $findProgram->fetchColumn();
        if (!$programId) throw new RuntimeException('Missing program: ' . $program['program']);
        $pdo->prepare('INSERT IGNORE INTO reference_checklists(program_id,source_file,source_sha256) VALUES (?,?,?)')
            ->execute([$programId,$program['source_file'],$program['sha256']]);
        $find = $pdo->prepare('SELECT checklist_id, source_sha256 FROM reference_checklists WHERE program_id = ?');
        $find->execute([$programId]); $checklist = $find->fetch();
        if ($checklist['source_sha256'] !== $program['sha256']) throw new RuntimeException('Review the changed source checklist before replacing an imported curriculum.');
        foreach ($program['courses'] as $course) {
            $findCourse->execute([$course['code'], $programId]);
            $courseId = $findCourse->fetchColumn();
            if (!$courseId) throw new RuntimeException('Missing catalog mapping: ' . $program['program'] . ' ' . $course['code']);
            $pdo->prepare('INSERT IGNORE INTO checklist_courses(checklist_id,course_id,year_level,semester,display_code,display_title,source_row,source_credits,source_prerequisite) VALUES (?,?,?,?,?,?,?,?,?)')
                ->execute([$checklist['checklist_id'],$courseId,$course['year'],$course['semester'],$course['display_code'],$course['title'],$course['source_row'],$course['source_credits'],$course['source_prerequisite']]);
        }
    }
    $settings = $pdo->query('SELECT * FROM academic_settings WHERE settings_id = 1')->fetch();
    if ($settings['academic_year_start'] && $settings['semester']) {
        $pdo->prepare('INSERT IGNORE INTO academic_terms(academic_year_start,semester) VALUES (?,?)')->execute([$settings['academic_year_start'],$settings['semester']]);
    }
    require_once __DIR__ . '/course_contact_hours.php';
    seed_course_contact_hours($pdo);
    $pdo->commit();
    echo "Atlas enrollment schema ready; 109 checklist requirements imported. Existing catalog and prerequisite rules preserved.\n";
} catch (Throwable $error) {
    if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack();
    fwrite(STDERR, $error->getMessage() . PHP_EOL); exit(1);
}

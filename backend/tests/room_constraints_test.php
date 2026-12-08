<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once __DIR__ . '/../database.php';
require_once __DIR__ . '/../enrollment.php';
require_once __DIR__ . '/../course_instructors.php';
require_once __DIR__ . '/../room_constraints.php';
require_once __DIR__ . '/../schedule_generator.php';

$pdo = rebuild_database();
$checks = 0;

function check_rc(bool $condition, string $label): void
{
    global $checks;
    if (!$condition) {
        throw new RuntimeException('FAILED: ' . $label);
    }
    $checks++;
    echo 'PASS ' . $label . PHP_EOL;
}

try {
    $pdo->beginTransaction();
    enrollment_settings($pdo);
    $pdo->query('SELECT lock_id FROM scheduling_lock WHERE lock_id = 1 FOR UPDATE')->fetch();

    // Use an isolated future term so existing data is untouched.
    $pdo->exec('UPDATE academic_settings SET academic_year_start = 9400, semester = 1 WHERE settings_id = 1');
    $pdo->exec('INSERT IGNORE INTO academic_terms (academic_year_start, semester) VALUES (9400, 1)');
    $termId = (int)$pdo->query('SELECT term_id FROM academic_terms WHERE academic_year_start = 9400 AND semester = 1')->fetchColumn();

    $tag = 'RC' . strtoupper(bin2hex(random_bytes(2)));
    $csProg = $tag . 'CS';
    $itProg = $tag . 'IT';
    $noLabProg = $tag . 'NL';

    foreach ([[$csProg, 'Test CS'], [$itProg, 'Test IT'], [$noLabProg, 'Test NoLab']] as [$code, $name]) {
        $pdo->prepare('INSERT INTO programs (program_id, program_code, program_name) VALUES (?, ?, ?)')->execute([$code, $code, $name]);
        $pdo->prepare("INSERT INTO sections (program_id, year_level, section_letter) VALUES (?, 1, 'A')")->execute([$code]);
        $pdo->prepare("INSERT INTO reference_checklists (program_id, source_file, source_sha256) VALUES (?, 'rc fixture', REPEAT('0', 64))")->execute([$code]);
    }

    // 1. Validate constraint rules.
    [$validProgs, $validCats] = validate_room_constraints($pdo, [$csProg, $itProg], ['Major', 'GNED'], false);
    check_rc(count($validProgs) === 2 && $validCats === ['Major', 'GNED'], 'validates allowed programs and course categories');

    $rejectedLabCat = false;
    try {
        validate_room_constraints($pdo, [$csProg], ['Laboratory'], false);
    } catch (RequestFailure $e) {
        $rejectedLabCat = true;
    }
    check_rc($rejectedLabCat, 'rejects Laboratory category on non-laboratory room');

    $rejectedUnknownProg = false;
    try {
        validate_room_constraints($pdo, ['NONEXISTENT-PROG'], ['Major'], false);
    } catch (RequestFailure $e) {
        $rejectedUnknownProg = true;
    }
    check_rc($rejectedUnknownProg, 'rejects unknown program code in allowed_programs');

    // 2. Register constrained test rooms.
    $insertRoom = $pdo->prepare('INSERT INTO rooms (room_number, room_name, is_laboratory, allowed_programs, allowed_course_categories) VALUES (?, ?, ?, ?, ?)');
    $rCsMajor = $tag . '-331';
    $rGned = $tag . '-401';
    $rCsLab = $tag . '-CL1';
    $rItMajor = $tag . '-332';
    $rItLab = $tag . '-CL2';

    $insertRoom->execute([$rCsMajor, 'CS Major Room', 0, json_encode([$csProg]), json_encode(['Major'])]);
    $insertRoom->execute([$rGned, 'Shared GNED Room', 0, json_encode([$csProg, $itProg]), json_encode(['GNED'])]);
    $insertRoom->execute([$rCsLab, 'CS Computer Lab', 1, json_encode([$csProg]), json_encode(['Laboratory'])]);
    $insertRoom->execute([$rItMajor, 'IT Major Room', 0, json_encode([$itProg]), json_encode(['Major'])]);
    $insertRoom->execute([$rItLab, 'IT Computer Lab', 1, json_encode([$itProg]), json_encode(['Laboratory'])]);

    // 3. Create courses (Major lecture, Major lecture+lab, GNED lecture).
    $insertCourse = $pdo->prepare("INSERT INTO courses (course_code, course_name, course_description, credits, lecture_hours, laboratory_hours, course_category, contact_hours_source) VALUES (?, ?, '', 3, ?, ?, ?, 'manual')");
    $insertCourse->execute([$tag . ' COSC1', 'CS Major Lecture', 3, 0, 'Major']);
    $cCsMajor = (int)$pdo->lastInsertId();

    $insertCourse->execute([$tag . ' DCIT1', 'Major Lab Course', 2, 3, 'Major']);
    $cMajorLab = (int)$pdo->lastInsertId();

    $insertCourse->execute([$tag . ' GNED1', 'General Education Course', 3, 0, 'GNED']);
    $cGned = (int)$pdo->lastInsertId();

    $insertCourse->execute([$tag . ' LABNL', 'No-Lab Program Course', 2, 3, 'Major']);
    $cNoLab = (int)$pdo->lastInsertId();

    // Assign instructors & programs & checklist entries.
    replace_course_instructors($pdo, $cCsMajor, [$tag . ' Inst A']);
    replace_course_instructors($pdo, $cMajorLab, [$tag . ' Inst B']);
    replace_course_instructors($pdo, $cGned, [$tag . ' Inst C']);
    replace_course_instructors($pdo, $cNoLab, [$tag . ' Inst D']);

    $checklists = [];
    foreach ([$csProg, $itProg, $noLabProg] as $prog) {
        $stmt = $pdo->prepare('SELECT checklist_id FROM reference_checklists WHERE program_id = ?');
        $stmt->execute([$prog]);
        $checklists[$prog] = (int)$stmt->fetchColumn();
    }

    $link = static function (PDO $pdo, int $courseId, string $prog, int $checklistId, string $code, int $row): void {
        $pdo->prepare('INSERT INTO course_programs (course_id, program_id) VALUES (?, ?)')->execute([$courseId, $prog]);
        $pdo->prepare("INSERT INTO checklist_courses (checklist_id, course_id, year_level, semester, display_code, display_title, source_row, source_prerequisite) VALUES (?, ?, 1, 1, ?, 'Fixture', ?, '')")
            ->execute([$checklistId, $courseId, $code, $row]);
    };

    $link($pdo, $cCsMajor, $csProg, $checklists[$csProg], $tag . ' COSC1', 1);
    $link($pdo, $cMajorLab, $csProg, $checklists[$csProg], $tag . ' DCIT1', 2);
    $link($pdo, $cGned, $csProg, $checklists[$csProg], $tag . ' GNED1', 3);

    $link($pdo, $cMajorLab, $itProg, $checklists[$itProg], $tag . ' DCIT1', 1);
    $link($pdo, $cGned, $itProg, $checklists[$itProg], $tag . ' GNED1', 2);

    $link($pdo, $cNoLab, $noLabProg, $checklists[$noLabProg], $tag . ' LABNL', 1);

    // Prepare curriculum offerings for our isolated term.
    $prepared = prepare_curriculum_offerings($pdo, ['term_id' => $termId, 'semester' => 1]);
    $fixtureOfferings = array_values(array_filter(
        current_offerings($pdo),
        static fn(array $row): bool => str_starts_with((string)$row['course_code'], $tag . ' ')
    ));
    $fixtureOfferingIds = array_map(static fn(array $row): int => (int)$row['offering_id'], $fixtureOfferings);
    check_rc(count($fixtureOfferingIds) === 6 && $prepared['prepared'] >= 6, 'prepared 6 fixture offerings');

    // Temporarily constrain all existing non-fixture rooms to an unrelated program so only our fixture rooms can match.
    $pdo->prepare('UPDATE rooms SET allowed_programs = ? WHERE room_number NOT LIKE ?')
        ->execute([json_encode(['OTHER-ONLY']), $tag . '-%']);

    // 4. Test manual schedule validation rejects mismatched room constraints.
    $roomsMap = [];
    foreach (fetch_hydrated_rooms($pdo) as $r) {
        $roomsMap[$r['room_number']] = $r;
    }
    $csMajorOffering = [
        'program_code' => $csProg,
        'course_code' => $tag . ' COSC1',
        'course_category' => 'Major',
        'lecture_minutes' => 180,
        'laboratory_minutes' => 0,
        'source_reference' => 'fixture',
    ];
    $rejectedWrongCategory = false;
    try {
        validate_weekly_schedule([
            ['session_type' => 'lecture', 'day_of_week' => 'monday', 'start_time' => '08:00', 'end_time' => '11:00', 'room' => $rGned],
        ], $csMajorOffering, $roomsMap);
    } catch (DomainException $e) {
        $rejectedWrongCategory = true;
    }
    check_rc($rejectedWrongCategory, 'manual validation rejects BSCS Major lecture in GNED-only room');

    $rejectedWrongProgram = false;
    try {
        validate_weekly_schedule([
            ['session_type' => 'lecture', 'day_of_week' => 'monday', 'start_time' => '08:00', 'end_time' => '11:00', 'room' => $rItMajor],
        ], $csMajorOffering, $roomsMap);
    } catch (DomainException $e) {
        $rejectedWrongProgram = true;
    }
    check_rc($rejectedWrongProgram, 'manual validation rejects BSCS Major lecture in BSIT-only room');

    // 5. Run automated schedule generation for our 6 fixture offerings!
    $result = generate_offering_schedules($pdo, ['offering_ids' => $fixtureOfferingIds]);
    check_rc($result['summary']['scheduled_count'] === 5, 'auto-scheduler scheduled all 5 eligible offerings');
    check_rc($result['summary']['unscheduled_count'] === 1, 'auto-scheduler cleanly flagged the 1 offering without an eligible lab room');
    check_rc(str_contains($result['unscheduled'][0]['reason'], 'No eligible laboratory room'), 'unscheduled diagnostic explains missing eligible lab room');

    // 6. Verify every generated offering got the exact constrained rooms and no conflicts!
    $byKey = [];
    foreach ($result['scheduled'] as $item) {
        $byKey[$item['program_code'] . ':' . $item['course_code']] = $item;
    }

    // CS Major Lecture -> rCsMajor only, unseparated 3-hour block (180m)
    $csMajorMeetings = $byKey[$csProg . ':' . $tag . ' COSC1']['meetings'];
    check_rc(
        count($csMajorMeetings) === 1
            && (schedule_minutes($csMajorMeetings[0]['end_time']) - schedule_minutes($csMajorMeetings[0]['start_time'])) === 180
            && $csMajorMeetings[0]['room'] === $rCsMajor,
        'CS Major 3-hour lecture stays unseparated (1x180m) in CS Major room (' . $rCsMajor . ')'
    );

    // CS Major Lecture+Lab -> lecture in rCsMajor, lab in rCsLab, SAME DAY with lecture BEFORE lab
    $csLabMeetings = $byKey[$csProg . ':' . $tag . ' DCIT1']['meetings'];
    $csLabLec = array_values(array_filter($csLabMeetings, static fn($m) => $m['session_type'] === 'lecture'));
    $csLabLab = array_values(array_filter($csLabMeetings, static fn($m) => $m['session_type'] === 'laboratory'));
    $csLabLecRooms = array_values(array_unique(array_column($csLabLec, 'room')));
    $csLabLabRooms = array_values(array_unique(array_column($csLabLab, 'room')));
    check_rc(
        $csLabLecRooms === [$rCsMajor] && $csLabLabRooms === [$rCsLab],
        'CS Lecture+Lab assigned lecture to CS Major room and lab to CS Computer Lab'
    );
    check_rc(
        $csLabLec[0]['day_of_week'] === $csLabLab[0]['day_of_week']
            && schedule_minutes($csLabLec[0]['end_time']) <= schedule_minutes($csLabLab[0]['start_time']),
        'CS Lecture+Lab places lecture before laboratory on the same day'
    );

    // IT Major Lecture+Lab -> lecture in rItMajor, lab in rItLab, SAME DAY with lecture BEFORE lab
    $itLabMeetings = $byKey[$itProg . ':' . $tag . ' DCIT1']['meetings'];
    $itLabLec = array_values(array_filter($itLabMeetings, static fn($m) => $m['session_type'] === 'lecture'));
    $itLabLab = array_values(array_filter($itLabMeetings, static fn($m) => $m['session_type'] === 'laboratory'));
    $itLabLecRooms = array_values(array_unique(array_column($itLabLec, 'room')));
    $itLabLabRooms = array_values(array_unique(array_column($itLabLab, 'room')));
    check_rc(
        $itLabLecRooms === [$rItMajor] && $itLabLabRooms === [$rItLab],
        'IT Lecture+Lab assigned lecture to IT Major room and lab to IT Computer Lab'
    );
    check_rc(
        $itLabLec[0]['day_of_week'] === $itLabLab[0]['day_of_week']
            && schedule_minutes($itLabLec[0]['end_time']) <= schedule_minutes($itLabLab[0]['start_time']),
        'IT Lecture+Lab places lecture before laboratory on the same day'
    );

    // GNED for both CS and IT -> rGned
    $csGnedRooms = array_values(array_unique(array_column($byKey[$csProg . ':' . $tag . ' GNED1']['meetings'], 'room')));
    $itGnedRooms = array_values(array_unique(array_column($byKey[$itProg . ':' . $tag . ' GNED1']['meetings'], 'room')));
    check_rc(
        $csGnedRooms === [$rGned] && $itGnedRooms === [$rGned],
        'GNED courses for both CS and IT assigned exclusively to shared GNED room (' . $rGned . ')'
    );

    // Verify 07:00-18:00 window, no freshman non-NSTP Saturday classes, lunch breaks, max 4 days/week, and zero conflicts.
    $allMeetings = [];
    $secDayIntervals = [];
    foreach ($result['scheduled'] as $item) {
        foreach ($item['meetings'] as $m) {
            $start = schedule_minutes($m['start_time']);
            $end = schedule_minutes($m['end_time']);
            check_rc($start >= 420 && $end <= 1080 && $end > $start, 'meeting within 07:00-18:00 window (' . $item['course_code'] . ')');
            check_rc($m['day_of_week'] !== 'saturday', 'non-NSTP freshman course is not scheduled on Saturday (' . $item['course_code'] . ')');
            $secDayIntervals[$item['section_code']][$m['day_of_week']][] = [$start, $end];
            foreach ($allMeetings as $other) {
                if ($other['day_of_week'] !== $m['day_of_week'] || $start >= $other['_end'] || $end <= $other['_start']) {
                    continue;
                }
                if (strcasecmp($other['room'], $m['room']) === 0) {
                    throw new RuntimeException('Room conflict detected!');
                }
                if (strcasecmp($other['instructor'], $item['instructor_name']) === 0) {
                    throw new RuntimeException('Instructor conflict detected!');
                }
                if ($other['section'] === $item['section_code']) {
                    throw new RuntimeException('Section conflict detected!');
                }
            }
            $allMeetings[] = [
                'day_of_week' => $m['day_of_week'],
                '_start' => $start,
                '_end' => $end,
                'room' => $m['room'],
                'instructor' => $item['instructor_name'],
                'section' => $item['section_code'],
            ];
        }
    }
    foreach ($secDayIntervals as $sec => $daysMap) {
        check_rc(count($daysMap) <= 4, 'section ' . $sec . ' has at most 4 days per week');
        foreach ($daysMap as $day => $intervals) {
            check_rc(section_preserves_lunch_break($intervals, 0, 0), 'section ' . $sec . ' keeps lunch break on ' . $day);
        }
    }
    check_rc(count($allMeetings) > 0, 'zero room, instructor, or section conflicts across all ' . count($allMeetings) . ' generated meetings');

    // Verify course_offerings.schedule_published = 1 and class_meetings persisted in DB.
    $placeholders = implode(',', array_fill(0, count($fixtureOfferingIds), '?'));
    $pubStmt = $pdo->prepare("SELECT COUNT(*) FROM course_offerings WHERE offering_id IN ({$placeholders}) AND schedule_published = 1");
    $pubStmt->execute($fixtureOfferingIds);
    $publishedCount = (int)$pubStmt->fetchColumn();
    check_rc($publishedCount === 5, 'persisted schedule_published = 1 on all 5 scheduled offerings');

    $pdo->rollBack();
    echo $checks . ' room constraint & automated scheduling checks passed. All fixtures rolled back.' . PHP_EOL;
} catch (Throwable $error) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    fwrite(STDERR, $error->getMessage() . PHP_EOL . $error->getTraceAsString() . PHP_EOL);
    exit(1);
}

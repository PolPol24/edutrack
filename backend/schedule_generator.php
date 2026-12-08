<?php
declare(strict_types=1);

require_once __DIR__ . '/attendance_rules.php';
require_once __DIR__ . '/offering_schedules.php';
require_once __DIR__ . '/room_constraints.php';

const ATLAS_WEEKDAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'];
const ATLAS_SCHEDULE_DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const ATLAS_DAY_START_MINUTE = 420;       // 07:00 AM
const ATLAS_DAY_END_MINUTE = 1080;        // 06:00 PM
const ATLAS_SLOT_STEP_MINUTES = 30;
const ATLAS_LUNCH_WINDOW_START = 660;     // 11:00 AM
const ATLAS_LUNCH_WINDOW_END = 840;       // 02:00 PM
const ATLAS_PRIME_LUNCH_START = 720;      // 12:00 PM
const ATLAS_PRIME_LUNCH_END = 780;        // 01:00 PM
const ATLAS_MIN_LUNCH_BREAK_MINUTES = 60; // At least 1 hour vacant within 11:00 AM - 2:00 PM
const ATLAS_MAX_SECTION_DAYS = 4;

function is_nstp_course(string $courseCode): bool
{
    return str_starts_with(strtoupper(trim($courseCode)), 'NSTP');
}

function format_minutes_hhmm(int $minutes): string
{
    return sprintf('%02d:%02d', intdiv($minutes, 60), $minutes % 60);
}

function split_session_durations(int $totalMinutes, string $sessionType): array
{
    if ($totalMinutes <= 0) {
        return [];
    }
    // Keep <= 3-hour (180m) lecture and laboratory sessions as single contiguous blocks.
    if ($totalMinutes <= 180) {
        return [$totalMinutes];
    }
    $sessions = (int)ceil($totalMinutes / 180);
    $base = intdiv($totalMinutes, $sessions);
    $rem = $totalMinutes % $sessions;
    $blocks = [];
    for ($i = 0; $i < $sessions; $i++) {
        $blocks[] = $base + ($i < $rem ? 1 : 0);
    }
    return $blocks;
}

function intervals_overlap(array $intervals, int $start, int $end): bool
{
    foreach ($intervals as [$s, $e]) {
        if ($start < $e && $end > $s) {
            return true;
        }
    }
    return false;
}

function instructor_intervals_conflict(array $entries, int $start, int $end, bool $isNstp, string $courseCode): bool
{
    $normCourse = strtoupper(trim($courseCode));
    foreach ($entries as $entry) {
        [$s, $e, $otherCourse] = $entry;
        if ($start >= $e || $end <= $s) {
            continue;
        }
        // Same NSTP course handled by the same instructor at Saturday 7:00 AM runs simultaneously across sections.
        if ($isNstp && $otherCourse !== null && strtoupper(trim($otherCourse)) === $normCourse) {
            continue;
        }
        return true;
    }
    return false;
}

function section_preserves_lunch_break_multi(array $dayIntervals, array $addedIntervals): bool
{
    $all = array_merge($dayIntervals, $addedIntervals);
    $clipped = [];
    foreach ($all as [$s, $e]) {
        $cs = max($s, ATLAS_LUNCH_WINDOW_START);
        $ce = min($e, ATLAS_LUNCH_WINDOW_END);
        if ($ce > $cs) {
            $clipped[] = [$cs, $ce];
        }
    }
    if (!$clipped) {
        return true;
    }
    usort($clipped, static fn(array $a, array $b): int => $a[0] <=> $b[0]);
    $cursor = ATLAS_LUNCH_WINDOW_START;
    foreach ($clipped as [$cs, $ce]) {
        if ($cs - $cursor >= ATLAS_MIN_LUNCH_BREAK_MINUTES) {
            return true;
        }
        if ($ce > $cursor) {
            $cursor = $ce;
        }
    }
    return (ATLAS_LUNCH_WINDOW_END - $cursor) >= ATLAS_MIN_LUNCH_BREAK_MINUTES;
}

function section_preserves_lunch_break(array $dayIntervals, int $newStart, int $newEnd): bool
{
    return section_preserves_lunch_break_multi($dayIntervals, $newEnd > $newStart ? [[$newStart, $newEnd]] : []);
}

function contiguous_span_minutes(array $dayIntervals, array $addedIntervals): int
{
    $all = array_merge($dayIntervals, $addedIntervals);
    usort($all, static fn(array $a, array $b): int => $a[0] <=> $b[0]);
    $maxSpan = 0;
    $curStart = null;
    $curEnd = null;
    foreach ($all as [$s, $e]) {
        if ($curStart === null) {
            $curStart = $s;
            $curEnd = $e;
        } elseif ($s <= $curEnd) {
            $curEnd = max($curEnd, $e);
        } else {
            $maxSpan = max($maxSpan, $curEnd - $curStart);
            $curStart = $s;
            $curEnd = $e;
        }
    }
    if ($curStart !== null) {
        $maxSpan = max($maxSpan, $curEnd - $curStart);
    }
    return $maxSpan;
}

function has_adjacent_zero_gap(array $dayIntervals, int $newStart, int $newEnd): bool
{
    foreach ($dayIntervals as [$s, $e]) {
        if ($e === $newStart || $s === $newEnd) {
            return true;
        }
    }
    return false;
}

function day_total_minutes(array $dayIntervals): int
{
    $total = 0;
    foreach ($dayIntervals as [$s, $e]) {
        $total += ($e - $s);
    }
    return $total;
}

function assign_section_weekday_plans(array $targets, array $existingSectionDays): array
{
    // Staggered 3-weekday and 4-weekday patterns that utilize the entire Monday-Friday week.
    $threeDayPatterns = [
        ['monday', 'tuesday', 'thursday'],
        ['monday', 'wednesday', 'friday'],
        ['tuesday', 'thursday', 'friday'],
        ['monday', 'wednesday', 'thursday'],
        ['tuesday', 'wednesday', 'friday'],
    ];
    $fourDayPatterns = [
        ['monday', 'tuesday', 'wednesday', 'thursday'],
        ['tuesday', 'wednesday', 'thursday', 'friday'],
        ['monday', 'tuesday', 'thursday', 'friday'],
        ['monday', 'wednesday', 'thursday', 'friday'],
        ['monday', 'tuesday', 'wednesday', 'friday'],
    ];
    // Varied preferred daily start times so classes do not always begin at 7:00 AM.
    // Rotates across 8:00 AM (480), 9:00 AM (540), 7:30 AM (450), 10:00 AM (600), 7:00 AM (420).
    $preferredStartPool = [480, 540, 600, 480, 540];

    $sections = [];
    $sectionHasNstp = [];
    foreach ($targets as $offering) {
        $secKey = strtolower((string)$offering['section_code']);
        $sections[$secKey] = (string)$offering['section_code'];
        if (is_nstp_course((string)$offering['course_code'])) {
            $sectionHasNstp[$secKey] = true;
        }
    }
    ksort($sections, SORT_STRING);

    $templates = [];
    $preferredStarts = [];
    $idx = 0;
    foreach ($sections as $secKey => $_secCode) {
        $existingDays = array_keys($existingSectionDays[$secKey] ?? []);
        $hasSat = !empty($sectionHasNstp[$secKey]) || in_array('saturday', $existingDays, true);
        $maxWeekdays = $hasSat ? (ATLAS_MAX_SECTION_DAYS - 1) : ATLAS_MAX_SECTION_DAYS;

        $basePattern = $hasSat
            ? $threeDayPatterns[$idx % count($threeDayPatterns)]
            : $fourDayPatterns[$idx % count($fourDayPatterns)];

        $chosen = [];
        foreach ($existingDays as $d) {
            if (in_array($d, ATLAS_WEEKDAYS, true) && !in_array($d, $chosen, true)) {
                $chosen[] = $d;
            }
        }
        foreach ($basePattern as $d) {
            if (count($chosen) >= $maxWeekdays) {
                break;
            }
            if (!in_array($d, $chosen, true)) {
                $chosen[] = $d;
            }
        }
        $templates[$secKey] = $chosen;

        foreach ($chosen as $dayPos => $d) {
            $preferredStarts[$secKey][$d] = $preferredStartPool[($idx + $dayPos) % count($preferredStartPool)];
        }
        $idx++;
    }

    return [$templates, $preferredStarts];
}

function pick_free_room(array $eligibleRooms, array $roomBusy, string $day, int $start, int $end): ?array
{
    foreach ($eligibleRooms as $room) {
        $roomKey = strtolower((string)$room['room_number']);
        if (!intervals_overlap($roomBusy[$day][$roomKey] ?? [], $start, $end)) {
            return $room;
        }
    }
    return null;
}

function sort_eligible_rooms(array $eligibleRooms, array $roomUsageCount): array
{
    usort($eligibleRooms, static function (array $a, array $b) use ($roomUsageCount): int {
        if ($b['_specificity'] !== $a['_specificity']) {
            return $b['_specificity'] <=> $a['_specificity'];
        }
        $useA = $roomUsageCount[$a['room_number']] ?? 0;
        $useB = $roomUsageCount[$b['room_number']] ?? 0;
        if ($useA !== $useB) {
            return $useA <=> $useB;
        }
        return strcmp((string)$a['room_number'], (string)$b['room_number']);
    });
    return $eligibleRooms;
}

/**
 * Automatically generates and publishes weekly schedules (class_meetings) for course offerings
 * using configured room constraints (Program, Course Category, Laboratory Requirement),
 * room availability, same-day lecture-before-laboratory pairing, varied daily start times,
 * 3-4 days/week utilization across Mon-Fri, midday lunch/break protection, Saturday 7:00 AM NSTP,
 * and all existing conflict and contact-hour rules.
 *
 * Caller must already hold the transaction + scheduling_lock.
 */
function generate_offering_schedules(PDO $pdo, array $options = []): array
{
    $targetIds = isset($options['offering_ids']) && is_array($options['offering_ids'])
        ? array_values(array_unique(array_map('intval', $options['offering_ids'])))
        : null;
    $includePublished = (bool)($options['include_published'] ?? false);

    $allOfferings = current_offerings($pdo);
    $rooms = fetch_hydrated_rooms($pdo);
    $roomsByNumber = [];
    foreach ($rooms as $room) {
        $roomsByNumber[$room['room_number']] = $room;
    }

    $meta = [];
    foreach ($allOfferings as $offering) {
        $meta[(int)$offering['offering_id']] = $offering;
    }

    $roomBusy = [];
    $instructorBusy = [];
    $sectionBusy = [];
    $sectionUsedDays = [];
    $globalDayMeetings = array_fill_keys(ATLAS_SCHEDULE_DAYS, 0);
    $roomUsageCount = [];
    foreach ($rooms as $room) {
        $roomUsageCount[$room['room_number']] = 0;
    }

    $targets = [];
    $regeneratingIds = [];
    foreach ($allOfferings as $offering) {
        $oid = (int)$offering['offering_id'];
        if ($targetIds !== null && !in_array($oid, $targetIds, true)) {
            continue;
        }
        if (!$includePublished && (bool)$offering['schedule_published']) {
            continue;
        }
        $targets[] = $offering;
        $regeneratingIds[$oid] = true;
    }

    if ($allOfferings) {
        $ids = array_column($allOfferings, 'offering_id');
        $placeholders = implode(',', array_fill(0, count($ids), '?'));
        $stmt = $pdo->prepare("SELECT * FROM class_meetings WHERE is_active = 1 AND offering_id IN ({$placeholders})");
        $stmt->execute($ids);
        foreach ($stmt->fetchAll() as $meeting) {
            $oid = (int)$meeting['offering_id'];
            if (!isset($meta[$oid]) || !(bool)$meta[$oid]['schedule_published'] || isset($regeneratingIds[$oid])) {
                continue;
            }
            $day = strtolower((string)$meeting['day_of_week']);
            $start = schedule_minutes((string)$meeting['start_time']);
            $end = schedule_minutes((string)$meeting['end_time']);
            $roomKey = strtolower((string)$meeting['room']);
            $instKey = strtolower(trim((string)($meta[$oid]['instructor_name'] ?? '')));
            $secKey = strtolower((string)$meta[$oid]['section_code']);
            $courseCode = (string)$meta[$oid]['course_code'];

            $roomBusy[$day][$roomKey][] = [$start, $end];
            if ($instKey !== '') {
                $instructorBusy[$day][$instKey][] = [$start, $end, $courseCode];
            }
            $sectionBusy[$day][$secKey][] = [$start, $end];
            $sectionUsedDays[$secKey][$day] = true;
            $globalDayMeetings[$day] = ($globalDayMeetings[$day] ?? 0) + 1;
            if (isset($roomUsageCount[$meeting['room']])) {
                $roomUsageCount[$meeting['room']]++;
            }
        }
    }

    [$sectionWeekdayTemplates, $sectionPreferredStarts] = assign_section_weekday_plans($targets, $sectionUsedDays);

    $scheduled = [];
    $unscheduled = [];
    $skipped = [];

    $schedulableOfferings = [];
    $workItems = [];
    foreach ($targets as $offering) {
        $oid = (int)$offering['offering_id'];
        $courseCode = (string)$offering['course_code'];
        $sectionCode = (string)$offering['section_code'];
        $instructorName = trim((string)($offering['instructor_name'] ?? ''));

        if ($offering['lecture_minutes'] === null || $offering['laboratory_minutes'] === null) {
            $skipped[] = [
                'offering_id' => $oid,
                'course_code' => $courseCode,
                'section_code' => $sectionCode,
                'reason' => 'Missing course contact hours.',
            ];
            continue;
        }
        $lecBlocks = split_session_durations((int)$offering['lecture_minutes'], 'lecture');
        $labBlocks = split_session_durations((int)$offering['laboratory_minutes'], 'laboratory');
        $totalBlocks = count($lecBlocks) + count($labBlocks);
        if ($totalBlocks === 0) {
            $skipped[] = [
                'offering_id' => $oid,
                'course_code' => $courseCode,
                'section_code' => $sectionCode,
                'reason' => 'Course has 0 lecture and 0 laboratory contact hours.',
            ];
            continue;
        }
        if ($instructorName === '') {
            $unscheduled[] = [
                'offering_id' => $oid,
                'course_code' => $courseCode,
                'section_code' => $sectionCode,
                'reason' => 'No instructor assigned.',
            ];
            continue;
        }

        $schedulableOfferings[$oid] = [
            'offering' => $offering,
            'instructor_name' => $instructorName,
            'expected_blocks' => $totalBlocks,
            'placed' => [],
            'used_days' => [],
            'failed_reason' => null,
        ];

        // If a course has BOTH lecture and laboratory time, pair its first lecture and first lab
        // on the SAME DAY with lecture strictly before laboratory.
        if ($lecBlocks && $labBlocks) {
            $firstLec = array_shift($lecBlocks);
            $firstLab = array_shift($labBlocks);
            $workItems[] = [
                'kind' => 'lec_lab_pair',
                'offering_id' => $oid,
                'lec_duration' => $firstLec,
                'lab_duration' => $firstLab,
                'priority_duration' => $firstLec + $firstLab,
                'is_nstp' => is_nstp_course($courseCode),
                'section_code' => $sectionCode,
                'course_code' => $courseCode,
            ];
        }
        foreach ($labBlocks as $duration) {
            $workItems[] = [
                'kind' => 'single',
                'offering_id' => $oid,
                'session_type' => 'laboratory',
                'duration' => $duration,
                'priority_duration' => $duration,
                'is_nstp' => is_nstp_course($courseCode),
                'section_code' => $sectionCode,
                'course_code' => $courseCode,
            ];
        }
        foreach ($lecBlocks as $duration) {
            $workItems[] = [
                'kind' => 'single',
                'offering_id' => $oid,
                'session_type' => 'lecture',
                'duration' => $duration,
                'priority_duration' => $duration,
                'is_nstp' => is_nstp_course($courseCode),
                'section_code' => $sectionCode,
                'course_code' => $courseCode,
            ];
        }
    }

    // Priority: NSTP first -> paired lec+lab courses -> longer single blocks (180m -> 120m -> 60m).
    usort($workItems, static function (array $a, array $b): int {
        if ($a['is_nstp'] !== $b['is_nstp']) {
            return $b['is_nstp'] <=> $a['is_nstp'];
        }
        $pairA = $a['kind'] === 'lec_lab_pair' ? 1 : 0;
        $pairB = $b['kind'] === 'lec_lab_pair' ? 1 : 0;
        if ($pairA !== $pairB) {
            return $pairB <=> $pairA;
        }
        if ($a['priority_duration'] !== $b['priority_duration']) {
            return $b['priority_duration'] <=> $a['priority_duration'];
        }
        return strcmp($a['section_code'] . $a['course_code'], $b['section_code'] . $b['course_code']);
    });

    $reserveSlot = static function (
        string $day,
        int $start,
        int $end,
        string $roomNumber,
        string $instKey,
        string $secKey,
        string $courseCode,
        int $oid,
        string $sessionType
    ) use (&$roomBusy, &$instructorBusy, &$sectionBusy, &$sectionUsedDays, &$globalDayMeetings, &$roomUsageCount, &$schedulableOfferings): void {
        $roomBusy[$day][strtolower($roomNumber)][] = [$start, $end];
        $instructorBusy[$day][$instKey][] = [$start, $end, $courseCode];
        $sectionBusy[$day][$secKey][] = [$start, $end];
        $sectionUsedDays[$secKey][$day] = true;
        $globalDayMeetings[$day] = ($globalDayMeetings[$day] ?? 0) + 1;
        $roomUsageCount[$roomNumber] = ($roomUsageCount[$roomNumber] ?? 0) + 1;
        $schedulableOfferings[$oid]['placed'][] = [
            'meeting_id' => 0,
            'session_type' => $sessionType,
            'day_of_week' => $day,
            'start_time' => format_minutes_hhmm($start),
            'end_time' => format_minutes_hhmm($end),
            'room' => $roomNumber,
            '_start' => $start,
            '_end' => $end,
        ];
        $schedulableOfferings[$oid]['used_days'][$day] = true;
    };

    foreach ($workItems as $item) {
        $oid = $item['offering_id'];
        if ($schedulableOfferings[$oid]['failed_reason'] !== null) {
            continue;
        }
        $offering = $schedulableOfferings[$oid]['offering'];
        $courseCode = (string)$offering['course_code'];
        $sectionCode = (string)$offering['section_code'];
        $programCode = offering_program_code($offering);
        $instructorName = $schedulableOfferings[$oid]['instructor_name'];
        $instKey = strtolower($instructorName);
        $secKey = strtolower($sectionCode);
        $isNstp = $item['is_nstp'];
        $templateDays = $sectionWeekdayTemplates[$secKey] ?? ['monday', 'tuesday', 'wednesday', 'thursday'];
        $templateSet = array_fill_keys($templateDays, true);

        // Compute candidate weekdays respecting max 4 days/week per section.
        $currentUsed = array_keys($sectionUsedDays[$secKey] ?? []);
        if ($isNstp) {
            $candidateDays = ['saturday'];
        } elseif (count($currentUsed) >= ATLAS_MAX_SECTION_DAYS) {
            $candidateDays = array_values(array_filter(
                $currentUsed,
                static fn(string $d): bool => in_array($d, ATLAS_WEEKDAYS, true)
            ));
            if (!$candidateDays) {
                $candidateDays = $templateDays;
            }
        } else {
            $candidateDays = $templateDays;
            foreach (ATLAS_WEEKDAYS as $wd) {
                if (!in_array($wd, $candidateDays, true)) {
                    $candidateDays[] = $wd;
                }
            }
        }

        if ($item['kind'] === 'lec_lab_pair') {
            $lecDur = $item['lec_duration'];
            $labDur = $item['lab_duration'];
            $lecRooms = sort_eligible_rooms(eligible_rooms_for_session($rooms, $offering, 'lecture'), $roomUsageCount);
            $labRooms = sort_eligible_rooms(eligible_rooms_for_session($rooms, $offering, 'laboratory'), $roomUsageCount);
            if (!$labRooms) {
                $needed = effective_session_category($offering, 'laboratory');
                $schedulableOfferings[$oid]['failed_reason'] = "No eligible laboratory room configured for {$programCode} ({$needed}).";
                continue;
            }
            if (!$lecRooms) {
                $needed = effective_session_category($offering, 'lecture');
                $schedulableOfferings[$oid]['failed_reason'] = "No eligible room configured for {$programCode} ({$needed}).";
                continue;
            }

            $bestPair = null;
            $bestScore = PHP_INT_MIN;

            foreach ($candidateDays as $day) {
                $existingSecDay = $sectionBusy[$day][$secKey] ?? [];
                $secDayMinutes = day_total_minutes($existingSecDay);
                $inTemplate = isset($templateSet[$day]);
                $prefStart = $sectionPreferredStarts[$secKey][$day] ?? 480;

                for ($lecStart = ATLAS_DAY_START_MINUTE; $lecStart + $lecDur + $labDur <= ATLAS_DAY_END_MINUTE; $lecStart += ATLAS_SLOT_STEP_MINUTES) {
                    $lecEnd = $lecStart + $lecDur;
                    if (intervals_overlap($existingSecDay, $lecStart, $lecEnd)) {
                        continue;
                    }
                    if (instructor_intervals_conflict($instructorBusy[$day][$instKey] ?? [], $lecStart, $lecEnd, false, $courseCode)) {
                        continue;
                    }
                    $lecRoom = pick_free_room($lecRooms, $roomBusy, $day, $lecStart, $lecEnd);
                    if ($lecRoom === null) {
                        continue;
                    }

                    // Lab must be on the SAME DAY and strictly AFTER lecture (labStart >= lecEnd).
                    // Allow a natural gap of 0, 30, 60, 90, or 120 minutes (e.g. lunch break between lec & lab).
                    for ($gap = 0; $gap <= 120; $gap += ATLAS_SLOT_STEP_MINUTES) {
                        $labStart = $lecEnd + $gap;
                        $labEnd = $labStart + $labDur;
                        if ($labEnd > ATLAS_DAY_END_MINUTE) {
                            break;
                        }
                        if (intervals_overlap($existingSecDay, $labStart, $labEnd)) {
                            continue;
                        }
                        if (!section_preserves_lunch_break_multi($existingSecDay, [[$lecStart, $lecEnd], [$labStart, $labEnd]])) {
                            continue;
                        }
                        if (instructor_intervals_conflict($instructorBusy[$day][$instKey] ?? [], $labStart, $labEnd, false, $courseCode)) {
                            continue;
                        }
                        $labRoom = pick_free_room($labRooms, $roomBusy, $day, $labStart, $labEnd);
                        if ($labRoom === null) {
                            continue;
                        }

                        $score = ($lecRoom['_specificity'] + $labRoom['_specificity']) * 500;
                        $score += $inTemplate ? 500 : -500;
                        $score -= $secDayMinutes * 2;
                        $score -= ($globalDayMeetings[$day] ?? 0) * 5;
                        // Prefer keeping 12:00 PM - 1:00 PM free (e.g. lunch break right between lecture and lab!).
                        $overlapsPrime = ($lecStart < ATLAS_PRIME_LUNCH_END && $lecEnd > ATLAS_PRIME_LUNCH_START)
                            || ($labStart < ATLAS_PRIME_LUNCH_END && $labEnd > ATLAS_PRIME_LUNCH_START);
                        $score += $overlapsPrime ? -60 : 90;
                        // Prefer a clean 0-60 minute transition between lecture and lab (60m lunch gap is ideal!).
                        if ($gap === 60) {
                            $score += 45;
                        } elseif ($gap === 30) {
                            $score += 30;
                        } elseif ($gap === 0) {
                            $score += 15;
                        } else {
                            $score -= 15;
                        }
                        if ($lecStart % 60 === 0 && $labStart % 60 === 0) {
                            $score += 25;
                        }
                        // Smarter daily start time: align with the section's varied preferred start time for this day
                        // instead of forcing every day to begin at 7:00 AM.
                        if ($lecStart < $prefStart) {
                            $score -= (int)(($prefStart - $lecStart) * 1.5);
                        } elseif ($secDayMinutes === 0) {
                            $score -= (int)(($lecStart - $prefStart) / 3);
                        }

                        if ($score > $bestScore) {
                            $bestScore = $score;
                            $bestPair = [
                                'day' => $day,
                                'lec_start' => $lecStart,
                                'lec_end' => $lecEnd,
                                'lec_room' => (string)$lecRoom['room_number'],
                                'lab_start' => $labStart,
                                'lab_end' => $labEnd,
                                'lab_room' => (string)$labRoom['room_number'],
                            ];
                        }
                    }
                }
            }

            if ($bestPair === null) {
                $schedulableOfferings[$oid]['failed_reason'] = "No conflict-free same-day lecture-before-laboratory slot available for {$courseCode} ({$sectionCode}).";
                continue;
            }

            $reserveSlot($bestPair['day'], $bestPair['lec_start'], $bestPair['lec_end'], $bestPair['lec_room'], $instKey, $secKey, $courseCode, $oid, 'lecture');
            $reserveSlot($bestPair['day'], $bestPair['lab_start'], $bestPair['lab_end'], $bestPair['lab_room'], $instKey, $secKey, $courseCode, $oid, 'laboratory');
            continue;
        }

        // Single block (lecture-only course, NSTP, or additional lab block).
        $sessionType = $item['session_type'];
        $duration = $item['duration'];
        $eligibleRooms = sort_eligible_rooms(eligible_rooms_for_session($rooms, $offering, $sessionType), $roomUsageCount);
        if (!$eligibleRooms) {
            $neededCategory = effective_session_category($offering, $sessionType);
            $schedulableOfferings[$oid]['failed_reason'] = $sessionType === 'laboratory'
                ? "No eligible laboratory room configured for {$programCode} ({$neededCategory})."
                : "No eligible room configured for {$programCode} ({$neededCategory}).";
            continue;
        }

        if ($isNstp) {
            $startTimes = [ATLAS_DAY_START_MINUTE]; // Always Saturday, 7:00 AM
        } else {
            $startTimes = [];
            for ($t = ATLAS_DAY_START_MINUTE; $t + $duration <= ATLAS_DAY_END_MINUTE; $t += ATLAS_SLOT_STEP_MINUTES) {
                $startTimes[] = $t;
            }
        }

        $bestChoice = null;
        $bestScore = PHP_INT_MIN;

        foreach ($candidateDays as $day) {
            $existingSecDay = $sectionBusy[$day][$secKey] ?? [];
            $secDayMinutes = day_total_minutes($existingSecDay);
            $inTemplate = isset($templateSet[$day]);
            $prefStart = $sectionPreferredStarts[$secKey][$day] ?? 480;

            foreach ($startTimes as $start) {
                $end = $start + $duration;
                if ($end > ATLAS_DAY_END_MINUTE) {
                    continue;
                }
                if (intervals_overlap($existingSecDay, $start, $end)) {
                    continue;
                }
                if (!$isNstp && !section_preserves_lunch_break($existingSecDay, $start, $end)) {
                    continue;
                }
                if (instructor_intervals_conflict($instructorBusy[$day][$instKey] ?? [], $start, $end, $isNstp, $courseCode)) {
                    continue;
                }
                $chosenRoom = pick_free_room($eligibleRooms, $roomBusy, $day, $start, $end);
                if ($chosenRoom === null) {
                    continue;
                }

                $score = $chosenRoom['_specificity'] * 1000;
                if (!$isNstp) {
                    $score += $inTemplate ? 500 : -500;
                    $score += isset($schedulableOfferings[$oid]['used_days'][$day]) ? -300 : 120;
                    $score -= $secDayMinutes * 2;
                    $score -= ($globalDayMeetings[$day] ?? 0) * 5;
                    $overlapsPrimeLunch = ($start < ATLAS_PRIME_LUNCH_END && $end > ATLAS_PRIME_LUNCH_START);
                    $score += $overlapsPrimeLunch ? -60 : 80;
                    if (has_adjacent_zero_gap($existingSecDay, $start, $end)) {
                        $score -= 45;
                    }
                    if ($start % 60 === 0) {
                        $score += 25;
                    }
                    if ($duration >= 180 && $start === ATLAS_LUNCH_WINDOW_END) {
                        $score += 20;
                    }
                    $maxContig = contiguous_span_minutes($existingSecDay, [[$start, $end]]);
                    if ($maxContig > 240) {
                        $score -= ($maxContig - 240);
                    }
                    // Smarter daily start time: prefer the day's varied start time instead of always 7:00 AM.
                    if ($start < $prefStart) {
                        $score -= (int)(($prefStart - $start) * 1.5);
                    } elseif ($secDayMinutes === 0) {
                        $score -= (int)(($start - $prefStart) / 3);
                    }
                    if ($end > 1020) { // Slight preference to finish by 5:00 PM when possible.
                        $score -= 10;
                    }
                }

                if ($score > $bestScore) {
                    $bestScore = $score;
                    $bestChoice = [
                        'day' => $day,
                        'start' => $start,
                        'end' => $end,
                        'room' => (string)$chosenRoom['room_number'],
                    ];
                }
            }
        }

        if ($bestChoice === null) {
            $neededCategory = effective_session_category($offering, $sessionType);
            $schedulableOfferings[$oid]['failed_reason'] = $isNstp
                ? "No conflict-free room available on Saturday 7:00 AM for {$courseCode} ({$sectionCode})."
                : "No conflict-free time slot with lunch break available in eligible rooms for {$programCode} {$neededCategory} ({$sessionType}, {$duration}m).";
            continue;
        }

        $reserveSlot($bestChoice['day'], $bestChoice['start'], $bestChoice['end'], $bestChoice['room'], $instKey, $secKey, $courseCode, $oid, $sessionType);
    }

    $deactivateMeetings = $pdo->prepare('UPDATE class_meetings SET is_active = 0 WHERE offering_id = ?');
    $insertMeeting = $pdo->prepare('INSERT INTO class_meetings (day_of_week, start_time, end_time, room, session_type, offering_id) VALUES (?, ?, ?, ?, ?, ?)');
    $publishOffering = $pdo->prepare('UPDATE course_offerings SET instructor_name = ?, schedule_published = 1 WHERE offering_id = ?');
    $closeOldSessions = $pdo->prepare("UPDATE attendance_sessions s JOIN class_meetings cm ON cm.meeting_id = s.meeting_id SET s.session_status = 'closed', s.closed_at = NOW() WHERE cm.offering_id = ? AND cm.is_active = 0 AND s.session_status <> 'closed'");

    foreach ($schedulableOfferings as $oid => $state) {
        $offering = $state['offering'];
        $courseCode = (string)$offering['course_code'];
        $sectionCode = (string)$offering['section_code'];
        $programCode = offering_program_code($offering);
        $instructorName = $state['instructor_name'];

        if ($state['failed_reason'] !== null || count($state['placed']) !== $state['expected_blocks']) {
            $unscheduled[] = [
                'offering_id' => $oid,
                'course_code' => $courseCode,
                'section_code' => $sectionCode,
                'reason' => $state['failed_reason'] ?? 'Unable to schedule all weekly sessions.',
            ];
            continue;
        }

        $meetingsForValidation = array_map(
            static fn(array $m): array => [
                'meeting_id' => 0,
                'session_type' => $m['session_type'],
                'day_of_week' => $m['day_of_week'],
                'start_time' => $m['start_time'],
                'end_time' => $m['end_time'],
                'room' => $m['room'],
            ],
            $state['placed']
        );
        $validated = validate_weekly_schedule($meetingsForValidation, $offering, $roomsByNumber);

        $deactivateMeetings->execute([$oid]);
        foreach ($validated as $row) {
            $insertMeeting->execute([
                $row['day_of_week'],
                $row['start_time'],
                $row['end_time'],
                $row['room'],
                $row['session_type'],
                $oid,
            ]);
        }
        $publishOffering->execute([$instructorName, $oid]);
        $closeOldSessions->execute([$oid]);

        $scheduled[] = [
            'offering_id' => $oid,
            'course_code' => $courseCode,
            'section_code' => $sectionCode,
            'program_code' => $programCode,
            'course_category' => effective_session_category($offering, 'lecture'),
            'instructor_name' => $instructorName,
            'meetings' => $validated,
        ];
    }

    return [
        'scheduled' => $scheduled,
        'unscheduled' => $unscheduled,
        'skipped' => $skipped,
        'summary' => [
            'scheduled_count' => count($scheduled),
            'unscheduled_count' => count($unscheduled),
            'skipped_count' => count($skipped),
        ],
    ];
}

<?php
declare(strict_types=1);

require_once __DIR__ . '/attendance_rules.php';
require_once __DIR__ . '/offering_schedules.php';
require_once __DIR__ . '/room_constraints.php';

const ATLAS_SCHEDULE_DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const ATLAS_DAY_START_MINUTE = 420;  // 07:00 AM
const ATLAS_DAY_END_MINUTE = 1080;   // 06:00 PM
const ATLAS_SLOT_STEP_MINUTES = 30;

function format_minutes_hhmm(int $minutes): string
{
    return sprintf('%02d:%02d', intdiv($minutes, 60), $minutes % 60);
}

function split_session_durations(int $totalMinutes, string $sessionType): array
{
    if ($totalMinutes <= 0) {
        return [];
    }
    if ($sessionType === 'laboratory') {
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

    // Lecture: split 3-hour lectures into two 90-minute meetings; keep <= 120m as one block.
    if ($totalMinutes === 180) {
        return [90, 90];
    }
    if ($totalMinutes <= 180) {
        return [$totalMinutes];
    }
    $sessions = (int)ceil($totalMinutes / 120);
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

function offering_blocks_for_generation(array $offering): array
{
    $blocks = [];
    $labMinutes = (int)($offering['laboratory_minutes'] ?? 0);
    $lecMinutes = (int)($offering['lecture_minutes'] ?? 0);

    // Place laboratory sessions first because laboratory rooms are typically scarcer.
    foreach (split_session_durations($labMinutes, 'laboratory') as $duration) {
        $blocks[] = ['session_type' => 'laboratory', 'duration' => $duration];
    }
    foreach (split_session_durations($lecMinutes, 'lecture') as $duration) {
        $blocks[] = ['session_type' => 'lecture', 'duration' => $duration];
    }
    return $blocks;
}

/**
 * Automatically generates and publishes weekly schedules (class_meetings) for course offerings
 * using configured room constraints (Program, Course Category, Laboratory Requirement),
 * room availability, and all existing conflict and contact-hour rules.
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

    // Build occupancy tables from currently published offerings that will NOT be regenerated.
    $roomBusy = [];
    $instructorBusy = [];
    $sectionBusy = [];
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

            $roomBusy[$day][$roomKey][] = [$start, $end];
            if ($instKey !== '') {
                $instructorBusy[$day][$instKey][] = [$start, $end];
            }
            $sectionBusy[$day][$secKey][] = [$start, $end];
            if (isset($roomUsageCount[$meeting['room']])) {
                $roomUsageCount[$meeting['room']]++;
            }
        }
    }

    // Prioritize offerings with laboratory sessions and longer contact hours first (most constrained first).
    usort($targets, static function (array $a, array $b): int {
        $labCmp = ((int)($b['laboratory_minutes'] ?? 0) > 0) <=> ((int)($a['laboratory_minutes'] ?? 0) > 0);
        if ($labCmp !== 0) {
            return $labCmp;
        }
        $totalA = (int)($a['lecture_minutes'] ?? 0) + (int)($a['laboratory_minutes'] ?? 0);
        $totalB = (int)($b['lecture_minutes'] ?? 0) + (int)($b['laboratory_minutes'] ?? 0);
        if ($totalA !== $totalB) {
            return $totalB <=> $totalA;
        }
        return strcmp((string)$a['course_code'] . $a['section_code'], (string)$b['course_code'] . $b['section_code']);
    });

    $scheduled = [];
    $unscheduled = [];
    $skipped = [];

    $deactivateMeetings = $pdo->prepare('UPDATE class_meetings SET is_active = 0 WHERE offering_id = ?');
    $insertMeeting = $pdo->prepare('INSERT INTO class_meetings (day_of_week, start_time, end_time, room, session_type, offering_id) VALUES (?, ?, ?, ?, ?, ?)');
    $publishOffering = $pdo->prepare('UPDATE course_offerings SET instructor_name = ?, schedule_published = 1 WHERE offering_id = ?');
    $closeOldSessions = $pdo->prepare("UPDATE attendance_sessions s JOIN class_meetings cm ON cm.meeting_id = s.meeting_id SET s.session_status = 'closed', s.closed_at = NOW() WHERE cm.offering_id = ? AND cm.is_active = 0 AND s.session_status <> 'closed'");

    foreach ($targets as $offering) {
        $oid = (int)$offering['offering_id'];
        $courseCode = (string)$offering['course_code'];
        $sectionCode = (string)$offering['section_code'];
        $programCode = offering_program_code($offering);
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

        $blocks = offering_blocks_for_generation($offering);
        if (!$blocks) {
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

        $instKey = strtolower($instructorName);
        $secKey = strtolower($sectionCode);
        $placed = [];
        $usedDays = [];
        $failureReason = null;

        foreach ($blocks as $block) {
            $sessionType = $block['session_type'];
            $duration = $block['duration'];
            $eligibleRooms = eligible_rooms_for_session($rooms, $offering, $sessionType);

            if (!$eligibleRooms) {
                $neededCategory = effective_session_category($offering, $sessionType);
                $failureReason = $sessionType === 'laboratory'
                    ? "No eligible laboratory room configured for {$programCode} ({$neededCategory})."
                    : "No eligible room configured for {$programCode} ({$neededCategory}).";
                break;
            }

            // Prefer more specific room constraints first, then balance room utilization.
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

            // Prefer days not yet used by this offering to spread meetings across the week.
            $dayOrder = array_merge(
                array_values(array_filter(ATLAS_SCHEDULE_DAYS, static fn(string $d): bool => !isset($usedDays[$d]))),
                array_values(array_filter(ATLAS_SCHEDULE_DAYS, static fn(string $d): bool => isset($usedDays[$d])))
            );

            $chosen = null;
            foreach ($eligibleRooms as $room) {
                $roomNumber = (string)$room['room_number'];
                $roomKey = strtolower($roomNumber);

                foreach ($dayOrder as $day) {
                    for ($start = ATLAS_DAY_START_MINUTE; $start + $duration <= ATLAS_DAY_END_MINUTE; $start += ATLAS_SLOT_STEP_MINUTES) {
                        $end = $start + $duration;

                        // Check intra-offering overlap.
                        $selfConflict = false;
                        foreach ($placed as $prev) {
                            if ($prev['day_of_week'] === $day && $start < $prev['_end'] && $end > $prev['_start']) {
                                $selfConflict = true;
                                break;
                            }
                        }
                        if ($selfConflict) {
                            continue;
                        }

                        if (intervals_overlap($roomBusy[$day][$roomKey] ?? [], $start, $end)) {
                            continue;
                        }
                        if (intervals_overlap($instructorBusy[$day][$instKey] ?? [], $start, $end)) {
                            continue;
                        }
                        if (intervals_overlap($sectionBusy[$day][$secKey] ?? [], $start, $end)) {
                            continue;
                        }

                        $chosen = [
                            'meeting_id' => 0,
                            'session_type' => $sessionType,
                            'day_of_week' => $day,
                            'start_time' => format_minutes_hhmm($start),
                            'end_time' => format_minutes_hhmm($end),
                            'room' => $roomNumber,
                            '_start' => $start,
                            '_end' => $end,
                        ];
                        break 3;
                    }
                }
            }

            if ($chosen === null) {
                $neededCategory = effective_session_category($offering, $sessionType);
                $failureReason = "No conflict-free time slot available in eligible rooms for {$programCode} {$neededCategory} ({$sessionType}, {$duration}m).";
                break;
            }

            $placed[] = $chosen;
            $usedDays[$chosen['day_of_week']] = true;
        }

        if ($failureReason !== null) {
            $unscheduled[] = [
                'offering_id' => $oid,
                'course_code' => $courseCode,
                'section_code' => $sectionCode,
                'reason' => $failureReason,
            ];
            continue;
        }

        // Validate through the canonical schedule validator before persisting.
        $meetingsForValidation = array_map(
            static fn(array $m): array => [
                'meeting_id' => 0,
                'session_type' => $m['session_type'],
                'day_of_week' => $m['day_of_week'],
                'start_time' => $m['start_time'],
                'end_time' => $m['end_time'],
                'room' => $m['room'],
            ],
            $placed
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
            $day = $row['day_of_week'];
            $start = schedule_minutes($row['start_time']);
            $end = schedule_minutes($row['end_time']);
            $roomBusy[$day][strtolower($row['room'])][] = [$start, $end];
            $instructorBusy[$day][$instKey][] = [$start, $end];
            $sectionBusy[$day][$secKey][] = [$start, $end];
            $roomUsageCount[$row['room']] = ($roomUsageCount[$row['room']] ?? 0) + 1;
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

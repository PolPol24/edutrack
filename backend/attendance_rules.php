<?php
declare(strict_types=1);

require_once __DIR__ . '/room_constraints.php';

// Every published weekly schedule is validated and saved as one offering.
function schedule_minutes(string $time): int
{
    if (!preg_match('/^([01]\d|2[0-3]):([0-5]\d)(?::00)?$/', $time, $match)) {
        throw new DomainException('Use a valid time with minute precision.');
    }
    return (int)$match[1] * 60 + (int)$match[2];
}

function validate_weekly_schedule(array $meetings, array $allocation, array $rooms): array
{
    if ($allocation['lecture_minutes'] === null || $allocation['laboratory_minutes'] === null) {
        throw new DomainException('The course has missing or invalid contact hours. Update its contact hours in the course catalog.');
    }
    if (!$meetings || count($meetings) > 42) throw new DomainException('Provide the complete weekly lecture and laboratory schedule.');
    $totals = ['lecture' => 0, 'laboratory' => 0];
    $normalized = [];
    foreach ($meetings as $row) {
        if (!is_array($row)) throw new DomainException('Invalid meeting.');
        $type = (string)($row['session_type'] ?? '');
        $day = strtolower((string)($row['day_of_week'] ?? ''));
        $room = trim((string)($row['room'] ?? ''));
        if (!isset($totals[$type]) || !in_array($day, ['monday','tuesday','wednesday','thursday','friday','saturday'], true)) {
            throw new DomainException('Choose a day and a lecture or laboratory session type.');
        }
        $start = schedule_minutes((string)($row['start_time'] ?? ''));
        $end = schedule_minutes((string)($row['end_time'] ?? ''));
        if ($start < 420 || $end > 1080 || $end <= $start) throw new DomainException('Classes must start at or after 7:00 AM and end by 6:00 PM.');
        if (!array_key_exists($room, $rooms)) throw new DomainException('Choose a registered room.');
        $roomMeta = is_array($rooms[$room])
            ? $rooms[$room]
            : ['room_number' => $room, 'is_laboratory' => (bool)$rooms[$room], 'allowed_programs' => [], 'allowed_course_categories' => []];
        $eligibilityIssue = room_eligibility_issue($roomMeta, $allocation, $type);
        if ($eligibilityIssue !== null) {
            throw new DomainException($eligibilityIssue);
        }
        foreach ($normalized as $previous) {
            if ($previous['day_of_week'] === $day && $start < schedule_minutes($previous['end_time']) && $end > schedule_minutes($previous['start_time'])) {
                throw new DomainException('This offering has overlapping sessions; the section and instructor cannot attend both.');
            }
        }
        $totals[$type] += $end - $start;
        $normalized[] = ['meeting_id' => (int)($row['meeting_id'] ?? 0), 'session_type' => $type, 'day_of_week' => $day,
            'start_time' => sprintf('%02d:%02d:00', intdiv($start, 60), $start % 60),
            'end_time' => sprintf('%02d:%02d:00', intdiv($end, 60), $end % 60), 'room' => $room];
    }
    if ($totals['lecture'] !== (int)$allocation['lecture_minutes'] || $totals['laboratory'] !== (int)$allocation['laboratory_minutes']) {
        throw new DomainException('Weekly sessions must total exactly ' . $allocation['lecture_minutes'] . ' lecture minutes and ' . $allocation['laboratory_minutes'] . ' laboratory minutes from ' . $allocation['source_reference'] . '.');
    }
    return $normalized;
}


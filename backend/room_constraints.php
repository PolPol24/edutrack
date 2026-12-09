<?php
declare(strict_types=1);

require_once __DIR__ . '/http.php';
require_once __DIR__ . '/programs.php';

const ATLAS_COURSE_CATEGORIES = ['Major', 'GNED'];
const ATLAS_ROOM_COURSE_CATEGORIES = ['Major', 'GNED', 'Laboratory'];

function infer_course_category(string $courseCode): string
{
    $upper = strtoupper(trim($courseCode));
    foreach (['GNED', 'NSTP', 'PATHFIT', 'CVSU'] as $prefix) {
        if (str_starts_with($upper, $prefix)) {
            return 'GNED';
        }
    }
    return 'Major';
}

function normalize_course_category(?string $value, string $courseCode = ''): string
{
    $trimmed = trim((string)$value);
    if ($trimmed === '') {
        return infer_course_category($courseCode);
    }
    foreach (ATLAS_COURSE_CATEGORIES as $canonical) {
        if (strcasecmp($trimmed, $canonical) === 0) {
            return $canonical;
        }
    }
    return infer_course_category($courseCode);
}

function decode_room_list(mixed $raw): array
{
    if ($raw === null || $raw === '') {
        return [];
    }
    if (is_string($raw)) {
        $decoded = json_decode($raw, true);
        if (!is_array($decoded)) {
            return [];
        }
        $raw = $decoded;
    }
    if (!is_array($raw)) {
        return [];
    }
    $result = [];
    $seen = [];
    foreach ($raw as $item) {
        if (!is_string($item)) {
            continue;
        }
        $clean = trim($item);
        if ($clean === '') {
            continue;
        }
        $key = strtolower($clean);
        if (!isset($seen[$key])) {
            $seen[$key] = true;
            $result[] = $clean;
        }
    }
    return $result;
}

function hydrate_room_row(array $row): array
{
    $row['is_laboratory'] = (bool)$row['is_laboratory'];
    $row['allowed_programs'] = decode_room_list($row['allowed_programs'] ?? null);
    $row['allowed_course_categories'] = decode_room_list($row['allowed_course_categories'] ?? null);
    $row['has_kiosk_key'] = !empty($row['kiosk_key_hash']);
    unset($row['kiosk_key_hash'], $row['kiosk_secret_key']);
    return $row;
}

function hydrate_rooms(array $rows): array
{
    return array_map('hydrate_room_row', $rows);
}

function fetch_hydrated_rooms(PDO $pdo): array
{
    return hydrate_rooms($pdo->query('SELECT * FROM rooms ORDER BY room_number')->fetchAll());
}

function validate_room_constraints(PDO $pdo, mixed $allowedPrograms, mixed $allowedCategories, bool $isLaboratory): array
{
    if ($allowedPrograms !== null && !is_array($allowedPrograms)) {
        throw new RequestFailure(422, 'Allowed programs must be a list of program codes.');
    }
    if ($allowedCategories !== null && !is_array($allowedCategories)) {
        throw new RequestFailure(422, 'Allowed course categories must be a list of categories.');
    }

    $validPrograms = [];
    foreach (catalog_programs($pdo) as $program) {
        $validPrograms[strtolower((string)$program['program_code'])] = (string)$program['program_code'];
    }

    $normalizedPrograms = [];
    $seenPrograms = [];
    foreach ($allowedPrograms ?? [] as $item) {
        if (!is_string($item)) {
            throw new RequestFailure(422, 'Choose valid program codes for allowed programs.');
        }
        $key = strtolower(trim($item));
        if ($key === '') {
            continue;
        }
        if (!isset($validPrograms[$key])) {
            throw new RequestFailure(422, "Unknown program code '{$item}' in allowed programs.");
        }
        if (!isset($seenPrograms[$key])) {
            $seenPrograms[$key] = true;
            $normalizedPrograms[] = $validPrograms[$key];
        }
    }
    sort($normalizedPrograms, SORT_STRING);

    $validCategories = [];
    foreach (ATLAS_ROOM_COURSE_CATEGORIES as $cat) {
        $validCategories[strtolower($cat)] = $cat;
    }

    $normalizedCategories = [];
    $seenCategories = [];
    foreach ($allowedCategories ?? [] as $item) {
        if (!is_string($item)) {
            throw new RequestFailure(422, 'Choose valid course categories for allowed course categories.');
        }
        $key = strtolower(trim($item));
        if ($key === '') {
            continue;
        }
        if (!isset($validCategories[$key])) {
            throw new RequestFailure(422, "Unknown course category '{$item}'. Use: " . implode(', ', ATLAS_ROOM_COURSE_CATEGORIES) . '.');
        }
        if (!isset($seenCategories[$key])) {
            $seenCategories[$key] = true;
            $normalizedCategories[] = $validCategories[$key];
        }
    }
    if (in_array('Laboratory', $normalizedCategories, true) && !$isLaboratory) {
        throw new RequestFailure(422, 'Enable Is Laboratory before allowing the Laboratory course category.');
    }

    return [$normalizedPrograms, $normalizedCategories];
}

function effective_session_category(array $offering, string $sessionType): string
{
    if ($sessionType === 'laboratory') {
        return 'Laboratory';
    }
    return normalize_course_category(
        isset($offering['course_category']) ? (string)$offering['course_category'] : null,
        (string)($offering['course_code'] ?? '')
    );
}

function offering_program_code(array $offering): string
{
    if (!empty($offering['program_code'])) {
        return trim((string)$offering['program_code']);
    }
    $section = trim((string)($offering['section_code'] ?? ''));
    if ($section !== '' && preg_match('/^(.+?)-\d+[A-Z]$/i', $section, $match)) {
        return $match[1];
    }
    return '';
}

function list_contains_ci(array $items, string $needle): bool
{
    foreach ($items as $item) {
        if (strcasecmp($item, $needle) === 0) {
            return true;
        }
    }
    return false;
}

function room_eligibility_issue(array $room, array $offering, string $sessionType): ?string
{
    $isLab = (bool)($room['is_laboratory'] ?? false);
    $roomNumber = (string)($room['room_number'] ?? '');

    if ($sessionType === 'laboratory' && !$isLab) {
        return 'Laboratory sessions require a laboratory room.';
    }

    $allowedPrograms = decode_room_list($room['allowed_programs'] ?? []);
    $programCode = offering_program_code($offering);
    if ($allowedPrograms && $programCode !== '' && !list_contains_ci($allowedPrograms, $programCode)) {
        return sprintf(
            'Room %s only allows programs [%s] (offering program is %s).',
            $roomNumber,
            implode(', ', $allowedPrograms),
            $programCode
        );
    }

    $allowedCategories = decode_room_list($room['allowed_course_categories'] ?? []);
    $neededCategory = effective_session_category($offering, $sessionType);
    if ($allowedCategories && !list_contains_ci($allowedCategories, $neededCategory)) {
        return sprintf(
            'Room %s only allows course categories [%s] (session requires %s).',
            $roomNumber,
            implode(', ', $allowedCategories),
            $neededCategory
        );
    }

    return null;
}

function room_match_specificity(array $room, array $offering, string $sessionType): int
{
    $score = 0;
    $allowedPrograms = decode_room_list($room['allowed_programs'] ?? []);
    $allowedCategories = decode_room_list($room['allowed_course_categories'] ?? []);
    $isLab = (bool)($room['is_laboratory'] ?? false);

    if ($allowedCategories) {
        $score += 4;
    }
    if ($allowedPrograms) {
        $score += 4;
    }
    if ($sessionType === 'lecture' && !$isLab) {
        $score += 1;
    }
    if ($sessionType === 'laboratory' && $isLab) {
        $score += 1;
    }
    return $score;
}

function eligible_rooms_for_session(array $rooms, array $offering, string $sessionType): array
{
    $eligible = [];
    foreach ($rooms as $room) {
        if (room_eligibility_issue($room, $offering, $sessionType) === null) {
            $room['_specificity'] = room_match_specificity($room, $offering, $sessionType);
            $eligible[] = $room;
        }
    }
    return $eligible;
}

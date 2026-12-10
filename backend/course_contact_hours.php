<?php
declare(strict_types=1);
require_once __DIR__ . '/enrollment.php';

function validated_course_contact_hours(array $body): ?array
{
    if (!array_key_exists('lecture_hours', $body) && !array_key_exists('laboratory_hours', $body)) return null;
    $hours = [];
    foreach (['lecture_hours', 'laboratory_hours'] as $column) {
        $value = $body[$column] ?? null;
        $valueText = is_int($value) ? (string)$value : (is_string($value) ? trim($value) : '');
        if ($valueText === '' || !preg_match('/^\d{1,3}$/D', $valueText)) {
            throw new RequestFailure(422, 'Enter both lecture and lab hours as whole numbers from 0 to 999 (decimals are not allowed).');
        }
        $hours[] = $valueText;
    }
    return $hours;
}

function seed_course_contact_hours(PDO $pdo): int
{
    $data = json_decode(file_get_contents(__DIR__ . '/../config/course_contact_hours.json'), true, flags: JSON_THROW_ON_ERROR);
    $update = $pdo->prepare("UPDATE courses SET lecture_hours = ?, laboratory_hours = ?, contact_hours_source = 'checklist'
        WHERE course_code = ? AND contact_hours_source = 'unconfigured'");
    $count = 0;
    foreach ($data['courses'] as $course) {
        $update->execute([$course['lecture_hours'], $course['laboratory_hours'], $course['course_code']]);
        $count += $update->rowCount();
    }
    return $count;
}

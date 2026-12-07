<?php
declare(strict_types=1);

function masterlist_student_name(array $student): string
{
    if ($student['last_name'] !== null) {
        $name = $student['last_name'] . ', ' . implode(' ', array_filter([
            $student['first_name'], $student['middle_name'], $student['name_suffix'],
        ]));
    } else {
        $parts = preg_split('/\s+/u', trim($student['full_name']));
        $last = count($parts) > 1 ? array_pop($parts) : '';
        $name = $last === '' ? implode(' ', $parts) : $last . ', ' . implode(' ', $parts);
    }
    return mb_strtoupper($name, 'UTF-8');
}

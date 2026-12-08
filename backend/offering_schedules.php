<?php
declare(strict_types=1);
require_once __DIR__ . '/course_contact_hours.php';

// All offerings inherit hours from their shared course, including existing offerings.
// Schedule times use minute precision; fractional hours round to the nearest minute.
function offering_contact_hours_columns(): string
{
    return "c.lecture_hours, c.laboratory_hours, c.course_type, c.course_category,
        CAST(ROUND(c.lecture_hours * 60) AS UNSIGNED) AS lecture_minutes,
        CAST(ROUND(c.laboratory_hours * 60) AS UNSIGNED) AS laboratory_minutes,
        (c.laboratory_hours > 0) AS has_laboratory,
        CONCAT(c.course_code, ' shared course contact hours') AS source_reference";
}

function current_offerings(PDO $pdo, ?int $student = null): array
{
    $scope = $student !== null ? " AND EXISTS(SELECT 1 FROM enrollments e WHERE e.offering_id=co.offering_id AND e.student_user_id=? AND e.status='approved')" : '';
    $hours = offering_contact_hours_columns();
    $query = $pdo->prepare("SELECT co.offering_id,COALESCE(NULLIF(co.instructor_name,''),i.full_name) AS instructor_name,co.schedule_published,c.course_code,c.course_name AS course_title,
        p.program_id,p.program_code,CONCAT(p.program_code,'-',s.year_level,s.section_letter) AS section_code,co.term_id,
        CASE t.semester WHEN 1 THEN '1st semester' WHEN 2 THEN '2nd semester' ELSE 'Midyear' END AS term_name,
        CONCAT(t.academic_year_start,'-',t.academic_year_start+1) AS year_label, {$hours}
        FROM course_offerings co JOIN courses c ON c.course_id=co.course_id JOIN sections s ON s.section_id=co.section_id
        JOIN programs p ON p.program_id=s.program_id JOIN academic_terms t ON t.term_id=co.term_id
        JOIN academic_settings cfg ON cfg.settings_id=1 AND cfg.academic_year_start=t.academic_year_start AND cfg.semester=t.semester
        LEFT JOIN instructors i ON i.instructor_id=co.instructor_id
        WHERE 1=1 {$scope} ORDER BY c.course_code,s.year_level,s.section_letter");
    $query->execute($student !== null ? [$student] : []);
    return $query->fetchAll();
}

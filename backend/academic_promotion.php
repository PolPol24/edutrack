<?php
declare(strict_types=1);

require_once __DIR__ . '/enrollment.php';

// Called only during midyear advancement, inside the academic settings transaction.
function promote_atlas_academic_year(PDO $pdo, array $term, int $adminId): array
{
    $record = $pdo->prepare('INSERT INTO academic_year_promotions (outgoing_term_id, promoted_by_user_id)
        VALUES (?, ?) ON DUPLICATE KEY UPDATE outgoing_term_id = VALUES(outgoing_term_id)');
    $record->execute([$term['term_id'], $adminId]);
    if (!$record->rowCount()) return ['students_promoted' => 0, 'sections_created' => 0];

    $sections = $pdo->query('SELECT * FROM sections WHERE is_active = TRUE AND year_level BETWEEN 1 AND 3
        ORDER BY section_id FOR UPDATE')->fetchAll();

    // Capture each student's original position before moving anyone to the next roster.
    $students = $pdo->query("SELECT u.user_id, ss.section_id, source.section_id AS source_section_id
        FROM users u LEFT JOIN student_sections ss ON ss.student_user_id = u.user_id
        LEFT JOIN sections source ON source.section_id = ss.section_id AND source.program_id = u.program_id
            AND source.year_level = u.year_level AND source.is_active = TRUE
        LEFT JOIN student_applications a ON a.created_user_id = u.user_id
        WHERE u.role = 'student' AND u.account_status = 'active' AND u.student_number IS NOT NULL
            AND u.program_id IS NOT NULL AND u.year_level BETWEEN 1 AND 3
            AND (a.request_status IS NULL OR a.request_status = 'approved')
        ORDER BY u.user_id FOR UPDATE")->fetchAll();
    foreach ($students as $student) {
        if ($student['section_id'] !== null && $student['source_section_id'] === null) {
            throw new RequestFailure(409, 'A student’s section does not match their program or year level. Correct the section assignment before advancing.');
        }
    }
    $pdo->exec('UPDATE sections SET is_active = FALSE WHERE is_active = TRUE AND year_level BETWEEN 1 AND 3');
    $create = $pdo->prepare('INSERT INTO sections (program_id, year_level, section_letter) VALUES (?, ?, ?)
        ON DUPLICATE KEY UPDATE section_id = LAST_INSERT_ID(section_id)');
    $destinations = [];
    $newSections = 0;
    foreach ($sections as $section) {
        $create->execute([$section['program_id'], (int)$section['year_level'] + 1, $section['section_letter']]);
        if ($create->rowCount() === 1) $newSections++;
        $destinations[$section['section_id']] = (int)$pdo->lastInsertId();
    }
    $promote = $pdo->prepare('UPDATE users SET year_level = year_level + 1 WHERE user_id = ?');
    $move = $pdo->prepare('UPDATE student_sections SET section_id = ? WHERE student_user_id = ?');
    foreach ($students as $student) {
        $promote->execute([$student['user_id']]);
        if ($student['source_section_id'] !== null) $move->execute([$destinations[$student['source_section_id']], $student['user_id']]);
    }
    return ['students_promoted' => count($students), 'sections_created' => $newSections];
}

<?php
declare(strict_types=1);

require_once __DIR__ . '/http.php';

const ATLAS_MAX_SECTIONS_PER_INSTRUCTOR = 3;

function course_instructor_names(PDO $pdo): array
{
    $names = [];
    foreach ($pdo->query('SELECT ci.course_id, i.full_name FROM course_instructors ci
        JOIN instructors i USING(instructor_id) ORDER BY i.full_name, i.instructor_id') as $row) {
        $names[$row['course_id']][] = $row['full_name'];
    }
    return $names;
}

function replace_course_instructors(PDO $pdo, int $courseId, mixed $names): void
{
    if (!is_array($names) || !array_is_list($names) || count($names) > 100) {
        throw new RequestFailure(422, 'Enter instructor names one per line.');
    }
    $normalized = [];
    foreach ($names as $name) {
        if (!is_string($name) || preg_match('/[\p{Cc}\p{Zl}\p{Zp}]/u', $name) !== 0) {
            throw new RequestFailure(422, 'Enter each instructor name on one line.');
        }
        $name = trim(preg_replace('/\p{Zs}+/u', ' ', $name));
        if ($name === '') continue;
        if (mb_strlen($name, 'UTF-8') > 160) throw new RequestFailure(422, 'Instructor names must be 160 characters or fewer.');
        $normalized[mb_strtolower($name, 'UTF-8')] ??= $name;
    }

    $pdo->prepare('DELETE FROM course_instructors WHERE course_id = ?')->execute([$courseId]);
    $instructor = $pdo->prepare('INSERT INTO instructors (full_name) VALUES (?)
        ON DUPLICATE KEY UPDATE instructor_id = LAST_INSERT_ID(instructor_id)');
    $assign = $pdo->prepare('INSERT INTO course_instructors (course_id, instructor_id) VALUES (?, ?)
        ON DUPLICATE KEY UPDATE instructor_id = VALUES(instructor_id)');
    foreach ($normalized as $name) {
        $instructor->execute([$name]);
        $assign->execute([$courseId, $pdo->lastInsertId()]);
    }
}

function prepare_curriculum_offerings(PDO $pdo, array $term): array
{
    $query = $pdo->prepare("SELECT cc.course_id, cc.display_code AS course_code, s.section_id, s.program_id,
        s.year_level, s.section_letter, CONCAT(p.program_code, '-', s.year_level, s.section_letter) AS section_name
        FROM sections s JOIN reference_checklists rc USING(program_id) JOIN programs p USING(program_id)
        JOIN checklist_courses cc ON cc.checklist_id = rc.checklist_id AND cc.year_level = s.year_level
        WHERE cc.semester = ? AND s.is_active = TRUE ORDER BY cc.course_id, p.program_code, s.year_level, s.section_letter");
    $query->execute([$term['semester']]);
    return assign_offering_instructors($pdo, (int)$term['term_id'], $query->fetchAll());
}

function section_instructor_group(array $section): array
{
    $cohort = $section['program_id'] . ':' . $section['year_level'];
    $block = intdiv(ord($section['section_letter']) - ord('A'), ATLAS_MAX_SECTIONS_PER_INSTRUCTOR);
    return [$cohort, $block];
}

// The caller holds the academic settings lock. Both generation and manual offering creation use this allocator.
function assign_offering_instructors(PDO $pdo, int $termId, array $targets): array
{
    if (!$targets) return ['prepared' => 0, 'staffed' => 0, 'pending' => []];
    $pools = [];
    foreach ($pdo->query('SELECT course_id, instructor_id FROM course_instructors') as $entry) {
        $pools[$entry['course_id']][] = (int)$entry['instructor_id'];
    }
    $query = $pdo->prepare('SELECT co.course_id, co.section_id, co.instructor_id, s.program_id, s.year_level, s.section_letter
        FROM course_offerings co JOIN sections s USING(section_id) WHERE co.term_id = ? FOR UPDATE');
    $query->execute([$termId]);
    $existing = [];
    $loads = [];
    $blocks = [];
    foreach ($query as $row) {
        $course = (int)$row['course_id'];
        $instructor = $row['instructor_id'] === null ? null : (int)$row['instructor_id'];
        $existing[$course][$row['section_id']] = $instructor;
        if ($instructor === null) continue;
        [$cohort, $block] = section_instructor_group($row);
        $loads[$course][$instructor] = ($loads[$course][$instructor] ?? 0) + 1;
        $blocks[$course][$cohort][$instructor][$block] = true;
    }

    $groups = [];
    foreach ($targets as $target) {
        $course = (int)$target['course_id'];
        if (isset($existing[$course][$target['section_id']])) continue;
        [$cohort, $block] = section_instructor_group($target);
        $groups[$course][$cohort][$block][] = $target;
    }
    $assign = $pdo->prepare('INSERT INTO course_offerings (course_id, section_id, term_id, instructor_id)
        VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE instructor_id = IFNULL(instructor_id, VALUES(instructor_id))');
    $prepared = 0;
    $staffed = 0;
    $pending = [];
    foreach ($groups as $course => $cohorts) {
        foreach ($cohorts as $cohort => $cohortBlocks) {
            foreach ($cohortBlocks as $block => $sections) {
                $candidates = $pools[$course] ?? [];
                shuffle($candidates);
                $eligible = [];
                foreach ($candidates as $instructor) {
                    $remaining = ATLAS_MAX_SECTIONS_PER_INSTRUCTOR - ($loads[$course][$instructor] ?? 0);
                    $usedBlocks = $blocks[$course][$cohort][$instructor] ?? [];
                    if ($remaining < 1 || ($usedBlocks && !isset($usedBlocks[$block]))) continue;
                    $eligible[] = ['id' => $instructor, 'rank' => [min($remaining, count($sections)), (int)isset($usedBlocks[$block])]];
                }
                // Random among equivalent instructors. Prefer one who can cover the block and keep existing staff when possible.
                usort($eligible, static fn(array $a, array $b): int => $b['rank'] <=> $a['rank']);
                $candidate = 0;
                foreach ($sections as $section) {
                    $instructor = $eligible[$candidate]['id'] ?? null;
                    if ($instructor !== null && ($loads[$course][$instructor] ?? 0) >= ATLAS_MAX_SECTIONS_PER_INSTRUCTOR) {
                        $candidate++;
                        $instructor = $eligible[$candidate]['id'] ?? null;
                    }
                    if ($instructor === null) {
                        $pending[] = ['course_code' => $section['course_code'], 'section' => $section['section_name']];
                        continue;
                    }
                    $sectionId = (int)$section['section_id'];
                    $assign->execute([$course, $sectionId, $termId, $instructor]);
                    if (array_key_exists($sectionId, $existing[$course] ?? [])) $staffed++;
                    else $prepared++;
                    $loads[$course][$instructor] = ($loads[$course][$instructor] ?? 0) + 1;
                    $blocks[$course][$cohort][$instructor][$block] = true;
                }
            }
        }
    }
    return ['prepared' => $prepared, 'staffed' => $staffed, 'pending' => $pending];
}

-- Configurable room assignment constraints and course categories for automated scheduling.
ALTER TABLE rooms
  ADD COLUMN IF NOT EXISTS allowed_programs JSON NULL AFTER is_laboratory,
  ADD COLUMN IF NOT EXISTS allowed_course_categories JSON NULL AFTER allowed_programs;

ALTER TABLE courses
  ADD COLUMN IF NOT EXISTS course_category VARCHAR(32) NOT NULL DEFAULT 'Major' AFTER course_type;

-- Backfill General Education / institutional courses that have not been explicitly categorized.
UPDATE courses
SET course_category = 'GNED'
WHERE course_category = 'Major'
  AND (
    course_code LIKE 'GNED%'
    OR course_code LIKE 'NSTP%'
    OR course_code LIKE 'PATHFIT%'
    OR course_code LIKE 'CVSU%'
  );

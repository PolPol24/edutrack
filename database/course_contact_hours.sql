ALTER TABLE courses
 ADD COLUMN IF NOT EXISTS lecture_hours DECIMAL(5,2) NOT NULL DEFAULT 0,
 ADD COLUMN IF NOT EXISTS laboratory_hours DECIMAL(5,2) NOT NULL DEFAULT 0,
 MODIFY COLUMN lecture_hours DECIMAL(5,2) NOT NULL DEFAULT 0,
 MODIFY COLUMN laboratory_hours DECIMAL(5,2) NOT NULL DEFAULT 0,
 ADD COLUMN IF NOT EXISTS course_type VARCHAR(20)
    GENERATED ALWAYS AS (IF(laboratory_hours = 0, 'lecture_only', 'lecture_lab')) STORED,
 ADD COLUMN IF NOT EXISTS contact_hours_source ENUM('unconfigured', 'checklist', 'manual') NOT NULL DEFAULT 'unconfigured',
 DROP CONSTRAINT IF EXISTS chk_course_contact_hours,
 ADD CONSTRAINT chk_course_contact_hours CHECK (lecture_hours >= 0 AND laboratory_hours >= 0);

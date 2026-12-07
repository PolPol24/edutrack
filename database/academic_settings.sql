CREATE TABLE IF NOT EXISTS academic_settings (
 settings_id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
 academic_year_start SMALLINT UNSIGNED NULL,
 semester TINYINT UNSIGNED NULL,
 updated_by_user_id BIGINT UNSIGNED NULL,
 updated_at DATETIME NULL,
 CHECK (settings_id = 1),
 CHECK (academic_year_start BETWEEN 1900 AND 9998),
 CHECK (semester IN (1, 2, 3)),
 FOREIGN KEY (updated_by_user_id) REFERENCES users(user_id)
) ENGINE=InnoDB;
INSERT IGNORE INTO academic_settings (settings_id) VALUES (1);

ALTER TABLE academic_settings
 ADD COLUMN IF NOT EXISTS course_enrollment_status ENUM('closed', 'ongoing') NOT NULL DEFAULT 'ongoing',
 ADD COLUMN IF NOT EXISTS admission_status ENUM('closed', 'ongoing') NOT NULL DEFAULT 'ongoing';

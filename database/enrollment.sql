CREATE TABLE IF NOT EXISTS academic_terms (
 term_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 academic_year_start SMALLINT UNSIGNED NOT NULL,
 semester TINYINT UNSIGNED NOT NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE KEY uq_atlas_term (academic_year_start, semester),
 CHECK (academic_year_start BETWEEN 1900 AND 9998),
 CHECK (semester BETWEEN 1 AND 3)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS reference_checklists (
 checklist_id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 program_id VARCHAR(10) NOT NULL,
 source_file VARCHAR(100) NOT NULL,
 source_sha256 CHAR(64) NOT NULL,
 credit_threshold_basis ENUM('passed', 'attempted') NOT NULL DEFAULT 'attempted',
 imported_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE KEY uq_reference_program (program_id),
 FOREIGN KEY (program_id) REFERENCES programs(program_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS checklist_courses (
 checklist_id INT UNSIGNED NOT NULL,
 course_id INT UNSIGNED NOT NULL,
 year_level TINYINT UNSIGNED NOT NULL,
 semester TINYINT UNSIGNED NOT NULL,
 display_code VARCHAR(24) NOT NULL,
 display_title VARCHAR(180) NOT NULL,
 source_row SMALLINT UNSIGNED NOT NULL,
 source_credits DECIMAL(5,2) NULL,
 source_prerequisite VARCHAR(255) NOT NULL,
 PRIMARY KEY (checklist_id, course_id),
 FOREIGN KEY (checklist_id) REFERENCES reference_checklists(checklist_id),
 FOREIGN KEY (course_id) REFERENCES courses(course_id),
 CHECK (year_level BETWEEN 1 AND 4), CHECK (semester BETWEEN 1 AND 3)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS course_offerings (
 offering_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 course_id INT UNSIGNED NOT NULL,
 section_id INT UNSIGNED NOT NULL,
 term_id BIGINT UNSIGNED NOT NULL,
 max_slots SMALLINT UNSIGNED NULL,
 offering_status ENUM('open', 'closed') NOT NULL DEFAULT 'open',
 UNIQUE KEY uq_atlas_offering (course_id, section_id, term_id),
 UNIQUE KEY uq_atlas_offering_relation (offering_id, course_id, term_id),
 FOREIGN KEY (course_id) REFERENCES courses(course_id),
 FOREIGN KEY (section_id) REFERENCES sections(section_id),
 FOREIGN KEY (term_id) REFERENCES academic_terms(term_id),
 CHECK (max_slots IS NULL OR max_slots > 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS student_course_results (
 result_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 student_user_id BIGINT UNSIGNED NOT NULL,
 course_id INT UNSIGNED NOT NULL,
 term_id BIGINT UNSIGNED NOT NULL,
 result_status ENUM('passed', 'failed', 'incomplete') NOT NULL,
 recorded_by_user_id BIGINT UNSIGNED NOT NULL,
 recorded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE KEY uq_atlas_result (student_user_id, course_id, term_id),
 FOREIGN KEY (student_user_id) REFERENCES users(user_id),
 FOREIGN KEY (course_id) REFERENCES courses(course_id),
 FOREIGN KEY (term_id) REFERENCES academic_terms(term_id),
 FOREIGN KEY (recorded_by_user_id) REFERENCES users(user_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS enrollment_previews (
 preview_id CHAR(32) NOT NULL PRIMARY KEY,
 student_user_id BIGINT UNSIGNED NOT NULL,
 term_id BIGINT UNSIGNED NOT NULL,
 plan_hash CHAR(64) NOT NULL,
 plan_json LONGTEXT NOT NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 expires_at DATETIME NOT NULL,
 FOREIGN KEY (student_user_id) REFERENCES users(user_id),
 FOREIGN KEY (term_id) REFERENCES academic_terms(term_id),
 KEY ix_preview_student (student_user_id, created_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS enrollment_submissions (
 submission_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 student_user_id BIGINT UNSIGNED NOT NULL,
 term_id BIGINT UNSIGNED NOT NULL,
 section_id INT UNSIGNED NOT NULL,
 preview_id CHAR(32) NOT NULL,
 idempotency_key CHAR(36) NOT NULL,
 plan_hash CHAR(64) NOT NULL,
 total_credits DECIMAL(7,2) UNSIGNED NOT NULL,
 plan_json LONGTEXT NOT NULL,
 confirmed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE KEY uq_atlas_student_term (student_user_id, term_id),
 UNIQUE KEY uq_atlas_idempotency (student_user_id, idempotency_key),
 FOREIGN KEY (student_user_id) REFERENCES users(user_id),
 FOREIGN KEY (term_id) REFERENCES academic_terms(term_id),
 FOREIGN KEY (section_id) REFERENCES sections(section_id),
 FOREIGN KEY (preview_id) REFERENCES enrollment_previews(preview_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS enrollments (
 enrollment_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 submission_id BIGINT UNSIGNED NOT NULL,
 student_user_id BIGINT UNSIGNED NOT NULL,
 offering_id BIGINT UNSIGNED NOT NULL,
 course_id INT UNSIGNED NOT NULL,
 term_id BIGINT UNSIGNED NOT NULL,
 status ENUM('approved', 'cancelled') NOT NULL DEFAULT 'approved',
 is_retake BOOLEAN NOT NULL,
 credits DECIMAL(5,2) UNSIGNED NOT NULL,
 enrolled_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE KEY uq_atlas_enrollment_course (student_user_id, term_id, course_id),
 FOREIGN KEY (submission_id) REFERENCES enrollment_submissions(submission_id),
 FOREIGN KEY (student_user_id) REFERENCES users(user_id),
 FOREIGN KEY (offering_id, course_id, term_id) REFERENCES course_offerings(offering_id, course_id, term_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS enrollment_audit (
 audit_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 actor_user_id BIGINT UNSIGNED NOT NULL,
 student_user_id BIGINT UNSIGNED NULL,
 action VARCHAR(40) NOT NULL,
 details_json LONGTEXT NOT NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY (actor_user_id) REFERENCES users(user_id),
 FOREIGN KEY (student_user_id) REFERENCES users(user_id)
) ENGINE=InnoDB;

ALTER TABLE academic_settings
 ADD COLUMN IF NOT EXISTS grade_submission_open BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE student_course_results
 MODIFY COLUMN result_status ENUM('passed', 'failed', 'incomplete', 'dropped') NOT NULL,
 ADD COLUMN IF NOT EXISTS final_grade ENUM('1.00', '1.25', '1.50', '2.00', '2.50', '3.00', '5.00', 'INC', 'D', '1.75', '2.75') NULL,
 MODIFY COLUMN final_grade ENUM('1.00', '1.25', '1.50', '2.00', '2.50', '3.00', '5.00', 'INC', 'D', '1.75', '2.75') NULL;

ALTER TABLE enrollments
 MODIFY COLUMN status ENUM('approved', 'cancelled', 'graded') NOT NULL DEFAULT 'approved';

CREATE TABLE IF NOT EXISTS instructors (
 instructor_id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 full_name VARCHAR(160) NOT NULL,
 UNIQUE KEY uq_atlas_instructor_name (full_name)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS course_instructors (
 course_id INT UNSIGNED NOT NULL,
 instructor_id INT UNSIGNED NOT NULL,
 PRIMARY KEY (course_id, instructor_id),
 FOREIGN KEY (course_id) REFERENCES courses(course_id) ON DELETE CASCADE,
 FOREIGN KEY (instructor_id) REFERENCES instructors(instructor_id)
) ENGINE=InnoDB;

ALTER TABLE course_offerings
 ADD COLUMN IF NOT EXISTS instructor_id INT UNSIGNED NULL,
 ADD INDEX IF NOT EXISTS ix_atlas_offering_instructor_load (term_id, course_id, instructor_id),
 ADD CONSTRAINT FOREIGN KEY IF NOT EXISTS fk_atlas_offering_instructor (instructor_id) REFERENCES instructors(instructor_id);

CREATE TABLE IF NOT EXISTS academic_year_promotions (
 outgoing_term_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
 promoted_by_user_id BIGINT UNSIGNED NOT NULL,
 promoted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY (outgoing_term_id) REFERENCES academic_terms(term_id),
 FOREIGN KEY (promoted_by_user_id) REFERENCES users(user_id)
) ENGINE=InnoDB;

ALTER TABLE sections
 ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE,
 ADD COLUMN IF NOT EXISTS active_section_letter CHAR(1)
    GENERATED ALWAYS AS (IF(is_active, section_letter, NULL)) STORED,
 DROP INDEX IF EXISTS uq_section,
 ADD UNIQUE INDEX IF NOT EXISTS uq_active_section (program_id, year_level, active_section_letter);

CREATE TABLE IF NOT EXISTS enrollment_dropped_courses (
 submission_id BIGINT UNSIGNED NOT NULL,
 student_user_id BIGINT UNSIGNED NOT NULL,
 course_id INT UNSIGNED NOT NULL,
 term_id BIGINT UNSIGNED NOT NULL,
 dropped_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY (submission_id, course_id),
 UNIQUE KEY uq_atlas_dropped_course (student_user_id, term_id, course_id),
 KEY ix_dropped_student_course (student_user_id, course_id),
 FOREIGN KEY (submission_id) REFERENCES enrollment_submissions(submission_id) ON DELETE CASCADE,
 FOREIGN KEY (student_user_id) REFERENCES users(user_id),
 FOREIGN KEY (course_id) REFERENCES courses(course_id),
 FOREIGN KEY (term_id) REFERENCES academic_terms(term_id)
) ENGINE=InnoDB;

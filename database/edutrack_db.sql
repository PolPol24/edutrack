-- ============================================================================
-- EduTrack database schema and seed data
-- Tables are defined before their dependents to preserve foreign-key order.
-- ============================================================================

CREATE DATABASE IF NOT EXISTS edutrack_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE edutrack_db;

-- 1. Academic structure
CREATE TABLE IF NOT EXISTS departments (
  department_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  department_code VARCHAR(20) NOT NULL,
  department_name VARCHAR(120) NOT NULL,
  college_name VARCHAR(160) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (department_id),
  UNIQUE KEY uq_departments_code (department_code),
  UNIQUE KEY uq_departments_name (department_name)
) ENGINE=InnoDB;



CREATE TABLE IF NOT EXISTS programs (
  program_id VARCHAR(10) NOT NULL,
  program_code VARCHAR(20) NOT NULL,
  program_name VARCHAR(160) NOT NULL,
  department_id BIGINT UNSIGNED NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (program_id),
  UNIQUE KEY uq_programs_code (program_code),
  UNIQUE KEY uq_programs_name (program_name),
  CONSTRAINT fk_programs_department
    FOREIGN KEY (department_id) REFERENCES departments (department_id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS academic_years (
  academic_year_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  year_label VARCHAR(20) NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  is_current BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (academic_year_id),
  UNIQUE KEY uq_academic_years_label (year_label),
  CONSTRAINT chk_academic_year_dates CHECK (end_date > start_date)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS academic_terms (
  term_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  academic_year_id BIGINT UNSIGNED NOT NULL,
  term_name VARCHAR(40) NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  enrollment_start DATE NULL,
  enrollment_end DATE NULL,
  term_status ENUM('upcoming', 'active', 'completed') NOT NULL DEFAULT 'upcoming',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (term_id),
  UNIQUE KEY uq_terms_year_name (academic_year_id, term_name),
  CONSTRAINT chk_term_dates CHECK (end_date > start_date),
  CONSTRAINT chk_term_enrollment_dates CHECK (
    enrollment_start IS NULL OR enrollment_end IS NULL OR enrollment_end >= enrollment_start
  ),
  CONSTRAINT fk_terms_academic_year
    FOREIGN KEY (academic_year_id) REFERENCES academic_years (academic_year_id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

-- 2. User accounts and profiles
CREATE TABLE IF NOT EXISTS users (
  user_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  full_name VARCHAR(160) NOT NULL,
  email VARCHAR(254) NOT NULL,
  personal_email VARCHAR(254) NULL,
  password_hash VARCHAR(255) NOT NULL,
  phone VARCHAR(40) NULL,
  address VARCHAR(255) NULL,
  student_number VARCHAR(30) NULL,
  first_name VARCHAR(80) NULL,
  last_name VARCHAR(80) NULL,
  name_suffix VARCHAR(20) NULL,
  date_of_birth DATE NULL,
  program_id VARCHAR(10) NULL,
  year_level TINYINT UNSIGNED NULL,
  student_status ENUM('active', 'on_leave', 'graduated', 'withdrawn') NULL,
  is_irregular BOOLEAN NOT NULL DEFAULT FALSE,
  employee_number VARCHAR(30) NULL,
  department_id BIGINT UNSIGNED NULL,
  office VARCHAR(160) NULL,
  hire_date DATE NULL,
  role ENUM('student', 'registrar', 'admin') NOT NULL,
  account_status ENUM('active', 'suspended') NOT NULL DEFAULT 'active',
  must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
  email_verified_at DATETIME NULL,
  last_login_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id),
  UNIQUE KEY uq_users_email (email),
  UNIQUE KEY uq_users_student_number (student_number),
  UNIQUE KEY uq_users_employee_number (employee_number),
  KEY ix_users_role_status (role, account_status),
  KEY ix_users_program_status (program_id, student_status),
  KEY ix_users_department (department_id),
  CONSTRAINT chk_users_year_level CHECK (year_level IS NULL OR year_level BETWEEN 1 AND 4),
  CONSTRAINT fk_users_program
    FOREIGN KEY (program_id) REFERENCES programs (program_id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_users_department
    FOREIGN KEY (department_id) REFERENCES departments (department_id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS student_number_sequences (
  school_year CHAR(4) NOT NULL,
  last_number INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (school_year)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS student_registration_requests (
  request_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  student_number VARCHAR(30) NULL,
  first_name VARCHAR(80) NOT NULL,
  last_name VARCHAR(80) NOT NULL,
  name_suffix VARCHAR(20) NULL,
  date_of_birth DATE NOT NULL,
  program_id VARCHAR(10) NOT NULL,
  year_level TINYINT UNSIGNED NOT NULL,
  email VARCHAR(254) NOT NULL,
  phone VARCHAR(40) NULL,
  application_details JSON NULL,
  password_hash VARCHAR(255) NULL,
  request_status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
  reviewed_by_user_id BIGINT UNSIGNED NULL,
  reviewed_at DATETIME NULL,
  created_user_id BIGINT UNSIGNED NULL,
  processing_fee_receipt_required TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  pending_student_number VARCHAR(30) GENERATED ALWAYS AS (IF(request_status = 'pending', student_number, NULL)) STORED,
  pending_email VARCHAR(254) GENERATED ALWAYS AS (IF(request_status = 'pending', email, NULL)) STORED,
  PRIMARY KEY (request_id),
  UNIQUE KEY uq_registration_pending_student_number (pending_student_number),
  UNIQUE KEY uq_registration_pending_email (pending_email),
  KEY ix_registration_status_created (request_status, created_at),
  KEY ix_registration_program_year (program_id, year_level),
  CONSTRAINT chk_registration_year_level CHECK (year_level BETWEEN 1 AND 4),
  CONSTRAINT fk_registration_program
    FOREIGN KEY (program_id) REFERENCES programs (program_id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_registration_reviewer
    FOREIGN KEY (reviewed_by_user_id) REFERENCES users (user_id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_registration_created_user
    FOREIGN KEY (created_user_id) REFERENCES users (user_id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS student_registration_request_files (
  file_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  request_id BIGINT UNSIGNED NOT NULL,
  file_type ENUM('document', 'photo', 'processing_fee_receipt') NOT NULL,
  slot_number TINYINT UNSIGNED NOT NULL DEFAULT 1,
  original_filename VARCHAR(255) NOT NULL,
  storage_filename VARCHAR(40) NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  size_bytes INT UNSIGNED NOT NULL,
  uploaded_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (file_id),
  UNIQUE KEY uq_registration_request_file_slot (request_id, file_type, slot_number),
  UNIQUE KEY uq_registration_request_file_storage (storage_filename),
  CONSTRAINT chk_registration_request_file_slot CHECK (
    (file_type = 'document' AND slot_number BETWEEN 1 AND 3)
    OR (file_type <> 'document' AND slot_number = 1)
  ),
  CONSTRAINT fk_registration_request_files_request
    FOREIGN KEY (request_id) REFERENCES student_registration_requests (request_id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS student_document_registration_requests (
  request_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  student_user_id BIGINT UNSIGNED NOT NULL,
  term_id BIGINT UNSIGNED NOT NULL,
  request_status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
  submitted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed_by_user_id BIGINT UNSIGNED NULL,
  reviewed_at DATETIME NULL,
  decision_note VARCHAR(500) NULL,
  PRIMARY KEY (request_id),
  KEY ix_student_doc_requests_status_date (request_status, submitted_at),
  KEY ix_student_doc_requests_student_term (student_user_id, term_id),
  CONSTRAINT fk_student_doc_requests_student FOREIGN KEY (student_user_id) REFERENCES users (user_id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_student_doc_requests_term FOREIGN KEY (term_id) REFERENCES academic_terms (term_id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_student_doc_requests_reviewer FOREIGN KEY (reviewed_by_user_id) REFERENCES users (user_id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS student_registration_documents (
  document_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  request_id BIGINT UNSIGNED NOT NULL,
  slot_number TINYINT UNSIGNED NOT NULL,
  original_filename VARCHAR(255) NOT NULL,
  storage_filename CHAR(36) NOT NULL,
  size_bytes INT UNSIGNED NOT NULL,
  uploaded_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (document_id),
  UNIQUE KEY uq_registration_document_slot (request_id, slot_number),
  UNIQUE KEY uq_registration_document_storage (storage_filename),
  CONSTRAINT chk_registration_document_slot CHECK (slot_number BETWEEN 1 AND 3),
  CONSTRAINT fk_registration_documents_request FOREIGN KEY (request_id) REFERENCES student_document_registration_requests (request_id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

-- 3. Courses, curriculum, and sections
CREATE TABLE IF NOT EXISTS courses (
  course_id VARCHAR(10) NOT NULL,
  course_code VARCHAR(20) NOT NULL,
  course_title VARCHAR(180) NOT NULL,
  description TEXT NULL,
  units TINYINT UNSIGNED NOT NULL,
  department_id BIGINT UNSIGNED NULL,
  course_status ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (course_id),
  UNIQUE KEY uq_courses_code (course_code),
  KEY ix_courses_status (course_status),
  CONSTRAINT chk_course_units CHECK (units BETWEEN 1 AND 6),
  CONSTRAINT fk_courses_department
    FOREIGN KEY (department_id) REFERENCES departments (department_id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS program_courses (
  program_id VARCHAR(10) NOT NULL,
  course_id VARCHAR(10) NOT NULL,
  is_required BOOLEAN NOT NULL DEFAULT TRUE,
  recommended_year TINYINT UNSIGNED NULL,
  recommended_semester TINYINT UNSIGNED NULL,
  PRIMARY KEY (program_id, course_id),
  CONSTRAINT chk_program_course_year CHECK (
    recommended_year IS NULL OR recommended_year BETWEEN 1 AND 4
  ),
  CONSTRAINT chk_program_course_semester CHECK (
    recommended_semester IS NULL OR recommended_semester BETWEEN 1 AND 2
  ),
  CONSTRAINT fk_program_courses_program
    FOREIGN KEY (program_id) REFERENCES programs (program_id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_program_courses_course
    FOREIGN KEY (course_id) REFERENCES courses (course_id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS course_offerings (
  offering_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  course_number VARCHAR(20) NULL,
  course_id VARCHAR(10) NOT NULL,
  term_id BIGINT UNSIGNED NOT NULL,
  section_code VARCHAR(30) NOT NULL,
  instructor_name VARCHAR(160) NULL,
  capacity SMALLINT UNSIGNED NOT NULL DEFAULT 10,
  offering_status ENUM('open', 'closed', 'cancelled') NOT NULL DEFAULT 'open',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (offering_id),
  UNIQUE KEY uq_course_offerings_course_number (course_number),
  UNIQUE KEY uq_offering_term_section (course_id, term_id, section_code),
  UNIQUE KEY uq_offering_id_term (offering_id, term_id),
  KEY ix_offerings_term_status (term_id, offering_status),
  CONSTRAINT chk_offering_capacity CHECK (capacity > 0),
  CONSTRAINT fk_offerings_course
    FOREIGN KEY (course_id) REFERENCES courses (course_id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_offerings_term
    FOREIGN KEY (term_id) REFERENCES academic_terms (term_id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS class_meetings (
  meeting_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  offering_id BIGINT UNSIGNED NOT NULL,
  day_of_week ENUM('monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday') NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  room VARCHAR(100) NULL,
  PRIMARY KEY (meeting_id),
  KEY ix_meetings_offering_day (offering_id, day_of_week),
  CONSTRAINT chk_class_meeting_time CHECK (end_time > start_time),
  CONSTRAINT fk_meetings_offering
    FOREIGN KEY (offering_id) REFERENCES course_offerings (offering_id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS student_section_assignments (
  student_user_id BIGINT UNSIGNED NOT NULL,
  term_id BIGINT UNSIGNED NOT NULL,
  section_code CHAR(1) NOT NULL,
  assigned_by_user_id BIGINT UNSIGNED NULL,
  assigned_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (student_user_id, term_id),
  KEY ix_student_section_term (term_id, section_code),
  CONSTRAINT chk_student_section_code CHECK (section_code IN ('A', 'B', 'C', 'D', 'E')),
  CONSTRAINT fk_student_section_student FOREIGN KEY (student_user_id) REFERENCES users (user_id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_student_section_term FOREIGN KEY (term_id) REFERENCES academic_terms (term_id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_student_section_assigner FOREIGN KEY (assigned_by_user_id) REFERENCES users (user_id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

-- 4. Enrollment
CREATE TABLE IF NOT EXISTS enrollments (
  enrollment_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  request_code VARCHAR(24) NOT NULL,
  student_user_id BIGINT UNSIGNED NOT NULL,
  offering_id BIGINT UNSIGNED NOT NULL,
  enrollment_status ENUM('pending', 'approved', 'rejected', 'cancelled') NOT NULL DEFAULT 'pending',
  requested_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed_by_user_id BIGINT UNSIGNED NULL,
  reviewed_at DATETIME NULL,
  decision_note VARCHAR(500) NULL,
  PRIMARY KEY (enrollment_id),
  UNIQUE KEY uq_enrollments_request_code (request_code),
  UNIQUE KEY uq_enrollments_student_offering (student_user_id, offering_id),
  UNIQUE KEY uq_enrollment_id_offering (enrollment_id, offering_id),
  KEY ix_enrollments_status_requested (enrollment_status, requested_at),
  KEY ix_enrollments_offering_status (offering_id, enrollment_status),
  CONSTRAINT fk_enrollments_student
    FOREIGN KEY (student_user_id) REFERENCES users (user_id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_enrollments_offering
    FOREIGN KEY (offering_id) REFERENCES course_offerings (offering_id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_enrollments_reviewer
    FOREIGN KEY (reviewed_by_user_id) REFERENCES users (user_id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS course_prerequisites (
  program_id VARCHAR(10) NOT NULL, course_id VARCHAR(10) NOT NULL, prerequisite_course_id VARCHAR(10) NOT NULL,
  PRIMARY KEY (program_id, course_id, prerequisite_course_id),
  CONSTRAINT fk_course_prereq_program FOREIGN KEY (program_id) REFERENCES programs (program_id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_course_prereq_course FOREIGN KEY (course_id) REFERENCES courses (course_id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_course_prereq_required FOREIGN KEY (prerequisite_course_id) REFERENCES courses (course_id) ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS student_course_results (
  result_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, student_user_id BIGINT UNSIGNED NOT NULL,
  course_id VARCHAR(10) NOT NULL, term_id BIGINT UNSIGNED NOT NULL,
  result_status ENUM('passed', 'failed', 'incomplete') NOT NULL,
  recorded_by_user_id BIGINT UNSIGNED NOT NULL, recorded_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (result_id), UNIQUE KEY uq_student_course_result (student_user_id, course_id, term_id),
  CONSTRAINT fk_student_result_user FOREIGN KEY (student_user_id) REFERENCES users (user_id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_student_result_course FOREIGN KEY (course_id) REFERENCES courses (course_id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_student_result_term FOREIGN KEY (term_id) REFERENCES academic_terms (term_id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_student_result_recorder FOREIGN KEY (recorded_by_user_id) REFERENCES users (user_id) ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

-- 5. Application settings
CREATE TABLE IF NOT EXISTS system_settings (
  setting_key VARCHAR(100) NOT NULL,
  setting_value JSON NOT NULL,
  description VARCHAR(255) NULL,
  updated_by_user_id BIGINT UNSIGNED NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (setting_key),
  CONSTRAINT fk_settings_updated_by
    FOREIGN KEY (updated_by_user_id) REFERENCES users (user_id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

-- 6. Seed data: departments and academic programs
INSERT INTO departments (department_code, department_name, college_name)
VALUES
  ('IS', 'Information Systems', 'College of Computing'),
  ('CS', 'Computer Science', 'College of Computing'),
  ('IT', 'Information Technology', 'College of Computing'),
  ('GE', 'General Education', 'College of Arts and Sciences')
ON DUPLICATE KEY UPDATE
  department_name = VALUES(department_name),
  college_name = VALUES(college_name);

INSERT INTO programs (program_id, program_code, program_name, department_id)
SELECT seed.program_id, seed.program_code, seed.program_name, departments.department_id
FROM (
  SELECT 'IS-01' AS program_id, 'BSIS' AS program_code, 'BS Information Systems' AS program_name, 'IS' AS department_code
  UNION ALL SELECT 'CS-02', 'BSCS', 'BS Computer Science', 'CS'
  UNION ALL SELECT 'IT-03', 'BSIT', 'BS Information Technology', 'IT'
) AS seed
JOIN departments ON departments.department_code = seed.department_code
ON DUPLICATE KEY UPDATE
  program_id = VALUES(program_id),
  program_name = VALUES(program_name),
  department_id = VALUES(department_id);

-- Seed data: academic calendar
INSERT INTO academic_years (year_label, start_date, end_date, is_current)
VALUES ('2026-2027', '2026-08-01', '2027-06-30', TRUE)
ON DUPLICATE KEY UPDATE
  start_date = VALUES(start_date),
  end_date = VALUES(end_date),
  is_current = VALUES(is_current);

UPDATE academic_years
SET is_current = FALSE
WHERE year_label <> '2026-2027' AND is_current = TRUE;

UPDATE academic_terms t
JOIN academic_years y ON y.academic_year_id = t.academic_year_id
SET t.term_status = 'completed'
WHERE y.year_label <> '2026-2027' AND t.term_status = 'active';

INSERT INTO academic_terms (
  academic_year_id, term_name, start_date, end_date,
  enrollment_start, enrollment_end, term_status
)
SELECT academic_year_id, '1st semester', '2026-08-01', '2026-12-20',
  '2026-07-01', '2026-08-15', 'active'
FROM academic_years
WHERE year_label = '2026-2027'
ON DUPLICATE KEY UPDATE
  start_date = VALUES(start_date),
  end_date = VALUES(end_date),
  enrollment_start = VALUES(enrollment_start),
  enrollment_end = VALUES(enrollment_end),
  term_status = VALUES(term_status);

INSERT INTO academic_terms (
  academic_year_id, term_name, start_date, end_date,
  enrollment_start, enrollment_end, term_status
)
SELECT academic_year_id, '2nd semester', '2027-01-05', '2027-05-30',
  '2026-12-01', '2027-01-15', 'upcoming'
FROM academic_years
WHERE year_label = '2026-2027'
ON DUPLICATE KEY UPDATE
  start_date = VALUES(start_date),
  end_date = VALUES(end_date),
  enrollment_start = VALUES(enrollment_start),
  enrollment_end = VALUES(enrollment_end),
  term_status = VALUES(term_status);

-- Course catalog, curriculum, offerings, and meeting data are imported from
-- database/schedules/ay2026-2027-1st-semester.tsv using
-- database/import_ay2026_2027_first_semester.php after schema setup.

-- Seed data: application defaults
INSERT INTO system_settings (setting_key, setting_value, description)
VALUES
  ('institution_name', JSON_QUOTE('EduTrack University'), 'Name displayed throughout the application.'),
  ('email_notifications', JSON_EXTRACT('true', '$'), 'Whether account and system email notifications are enabled.'),
  ('two_factor_required_for_admins', JSON_EXTRACT('true', '$'), 'Whether administrators must use two-step verification.'),
  ('session_timeout_minutes', JSON_EXTRACT('30', '$'), 'User session timeout in minutes.'),
  ('maintenance_mode', JSON_EXTRACT('false', '$'), 'Whether the application is in maintenance mode.')
ON DUPLICATE KEY UPDATE
  description = VALUES(description);

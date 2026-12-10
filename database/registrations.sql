CREATE TABLE IF NOT EXISTS programs (
  program_id VARCHAR(10) NOT NULL,
  program_code VARCHAR(12) NOT NULL,
  program_name VARCHAR(120) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  PRIMARY KEY (program_id),
  UNIQUE KEY uq_program_code (program_code)
) ENGINE=InnoDB;

INSERT IGNORE INTO programs (program_id, program_code, program_name) VALUES
  ('CS-02', 'BSCS', 'BS Computer Science'),
  ('IT-03', 'BSIT', 'BS Information Technology');

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS student_number CHAR(9) NULL,
  ADD COLUMN IF NOT EXISTS program_id VARCHAR(10) NULL,
  ADD COLUMN IF NOT EXISTS year_level TINYINT UNSIGNED NULL,
  ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS password_version INT UNSIGNED NOT NULL DEFAULT 0,
  ADD UNIQUE KEY IF NOT EXISTS uq_users_student_number (student_number);

CREATE TABLE IF NOT EXISTS student_number_sequences (
  school_year CHAR(4) NOT NULL,
  last_number INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (school_year)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS student_applications (
  request_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  first_name VARCHAR(80) NOT NULL,
  last_name VARCHAR(80) NOT NULL,
  date_of_birth DATE NOT NULL,
  email VARCHAR(254) NOT NULL,
  phone VARCHAR(40) NOT NULL,
  program_id VARCHAR(10) NOT NULL,
  year_level TINYINT UNSIGNED NOT NULL DEFAULT 1,
  application_details JSON NOT NULL,
  request_status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
  review_note VARCHAR(500) NULL,
  reviewed_by_user_id BIGINT UNSIGNED NULL,
  created_user_id BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed_at DATETIME NULL,
  open_email VARCHAR(254) GENERATED ALWAYS AS (
    IF(request_status IN ('pending', 'approved'), email, NULL)
  ) STORED,
  PRIMARY KEY (request_id),
  UNIQUE KEY uq_application_open_email (open_email),
  UNIQUE KEY uq_application_created_user (created_user_id),
  KEY ix_application_status_created (request_status, created_at),
  CONSTRAINT fk_application_program FOREIGN KEY (program_id) REFERENCES programs (program_id),
  CONSTRAINT fk_application_reviewer FOREIGN KEY (reviewed_by_user_id) REFERENCES users (user_id),
  CONSTRAINT fk_application_student FOREIGN KEY (created_user_id) REFERENCES users (user_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS student_application_files (
  file_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  request_id BIGINT UNSIGNED NOT NULL,
  file_kind VARCHAR(40) NOT NULL,
  original_name VARCHAR(255) NOT NULL,
  storage_name CHAR(36) NOT NULL,
  mime_type VARCHAR(30) NOT NULL,
  size_bytes INT UNSIGNED NOT NULL,
  PRIMARY KEY (file_id),
  UNIQUE KEY uq_application_file_kind (request_id, file_kind),
  UNIQUE KEY uq_application_storage_name (storage_name),
  CONSTRAINT fk_application_file_request FOREIGN KEY (request_id) REFERENCES student_applications (request_id)
) ENGINE=InnoDB;

ALTER TABLE student_applications
  MODIFY COLUMN request_status ENUM('pending', 'approved', 'rejected', 'revision_required') NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS year_level TINYINT UNSIGNED NOT NULL DEFAULT 1 AFTER program_id,
  ADD COLUMN IF NOT EXISTS revision_reasons JSON NULL,
  ADD COLUMN IF NOT EXISTS revision_number INT UNSIGNED NOT NULL DEFAULT 0,
  MODIFY COLUMN open_email VARCHAR(254) GENERATED ALWAYS AS (
    IF(request_status IN ('pending', 'approved', 'revision_required'), email, NULL)
  ) STORED;

CREATE TABLE IF NOT EXISTS profile_edit_requests (
  edit_request_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  application_id BIGINT UNSIGNED NOT NULL,
  changes JSON NOT NULL,
  status ENUM('pending', 'granted', 'rejected') NOT NULL DEFAULT 'pending',
  rejection_reason VARCHAR(500) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed_at DATETIME NULL,
  reviewed_by_user_id BIGINT UNSIGNED NULL,
  pending_application_id BIGINT UNSIGNED GENERATED ALWAYS AS (IF(status = 'pending', application_id, NULL)) STORED,
  PRIMARY KEY (edit_request_id),
  UNIQUE KEY uq_pending_profile_edit (pending_application_id),
  KEY ix_profile_edits_status (status, edit_request_id),
  CONSTRAINT fk_profile_edit_application FOREIGN KEY (application_id) REFERENCES student_applications (request_id),
  CONSTRAINT fk_profile_edit_reviewer FOREIGN KEY (reviewed_by_user_id) REFERENCES users (user_id)
) ENGINE=InnoDB;

ALTER TABLE profile_edit_requests
  ADD COLUMN IF NOT EXISTS rejection_reason VARCHAR(500) NULL AFTER status;

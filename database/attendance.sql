ALTER TABLE courses ADD COLUMN IF NOT EXISTS has_laboratory BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE course_offerings ADD COLUMN IF NOT EXISTS instructor_name VARCHAR(160) NULL, ADD COLUMN IF NOT EXISTS schedule_published BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE checklist_courses ADD COLUMN IF NOT EXISTS lecture_minutes SMALLINT UNSIGNED NULL, ADD COLUMN IF NOT EXISTS laboratory_minutes SMALLINT UNSIGNED NULL, ADD COLUMN IF NOT EXISTS contact_reference VARCHAR(255) NULL;
CREATE TABLE IF NOT EXISTS rooms (room_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,room_number VARCHAR(100) NOT NULL UNIQUE,room_name VARCHAR(160) NULL,is_laboratory BOOLEAN NOT NULL DEFAULT FALSE,allowed_programs JSON NULL,allowed_course_categories JSON NULL,kiosk_secret_key VARCHAR(12) NULL,kiosk_key_hash VARCHAR(255) NULL,kiosk_key_updated_at DATETIME NULL) ENGINE=InnoDB;
ALTER TABLE rooms ADD COLUMN IF NOT EXISTS allowed_programs JSON NULL AFTER is_laboratory, ADD COLUMN IF NOT EXISTS allowed_course_categories JSON NULL AFTER allowed_programs, ADD COLUMN IF NOT EXISTS kiosk_secret_key VARCHAR(12) NULL AFTER allowed_course_categories, ADD COLUMN IF NOT EXISTS kiosk_key_hash VARCHAR(255) NULL AFTER kiosk_secret_key, ADD COLUMN IF NOT EXISTS kiosk_key_updated_at DATETIME NULL AFTER kiosk_key_hash;
CREATE TABLE IF NOT EXISTS scheduling_lock (lock_id TINYINT UNSIGNED PRIMARY KEY) ENGINE=InnoDB;
INSERT IGNORE INTO scheduling_lock VALUES(1);
CREATE TABLE IF NOT EXISTS class_meetings (meeting_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,offering_id BIGINT UNSIGNED NOT NULL,day_of_week ENUM('monday','tuesday','wednesday','thursday','friday','saturday') NOT NULL,start_time TIME NOT NULL,end_time TIME NOT NULL,room VARCHAR(100) NOT NULL,session_type ENUM('lecture','laboratory') NOT NULL,is_active BOOLEAN NOT NULL DEFAULT TRUE,FOREIGN KEY(offering_id) REFERENCES course_offerings(offering_id),FOREIGN KEY(room) REFERENCES rooms(room_number) ON UPDATE CASCADE,CHECK(end_time>start_time),CHECK(start_time>='07:00:00' AND end_time<='18:00:00')) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS attendance_settings (
  setting_id TINYINT UNSIGNED NOT NULL,
  grace_minutes SMALLINT UNSIGNED NOT NULL DEFAULT 10,
  attendance_window_minutes SMALLINT UNSIGNED NOT NULL DEFAULT 360,
  face_similarity_threshold DECIMAL(3,2) NOT NULL DEFAULT 0.50,
  face_quality_threshold DECIMAL(3,2) NOT NULL DEFAULT 0.60,
  updated_by_user_id BIGINT UNSIGNED NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (setting_id),
  CONSTRAINT chk_attendance_settings_singleton CHECK (setting_id = 1),
  CONSTRAINT chk_attendance_grace CHECK (grace_minutes <= 60),
  CONSTRAINT chk_attendance_window CHECK (attendance_window_minutes BETWEEN 15 AND 480),
  CONSTRAINT chk_face_similarity_threshold CHECK (face_similarity_threshold BETWEEN 0.30 AND 0.90),
  CONSTRAINT chk_face_quality_threshold CHECK (face_quality_threshold BETWEEN 0.40 AND 0.95),
  CONSTRAINT fk_attendance_settings_updater FOREIGN KEY (updated_by_user_id) REFERENCES users (user_id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS attendance_kiosks (
  kiosk_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  kiosk_name VARCHAR(120) NOT NULL,
  room VARCHAR(100) NOT NULL,
  secret_hash CHAR(64) NOT NULL,
  kiosk_status ENUM('active', 'revoked') NOT NULL DEFAULT 'active',
  created_by_user_id BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(room) REFERENCES rooms(room_number) ON UPDATE CASCADE,
  PRIMARY KEY (kiosk_id),
  UNIQUE KEY uq_attendance_kiosks_room (room),
  KEY ix_attendance_kiosks_status (kiosk_status),
  CONSTRAINT fk_attendance_kiosks_creator FOREIGN KEY (created_by_user_id) REFERENCES users (user_id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS attendance_sessions (
  session_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  meeting_id BIGINT UNSIGNED NOT NULL,
  kiosk_id BIGINT UNSIGNED NOT NULL,
  session_date DATE NOT NULL,
  starts_at DATETIME NOT NULL,
  ends_at DATETIME NOT NULL,
  attendance_deadline DATETIME NOT NULL,
  grace_minutes SMALLINT UNSIGNED NOT NULL DEFAULT 10,
  session_status ENUM('active', 'paused', 'closed') NOT NULL DEFAULT 'active',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  closed_at DATETIME NULL,
  absences_finalized_at DATETIME NULL,
  PRIMARY KEY (session_id),
  UNIQUE KEY uq_attendance_meeting_date (meeting_id, session_date),
  KEY ix_attendance_sessions_status_dates (session_status, starts_at, attendance_deadline),
  KEY ix_attendance_sessions_kiosk_date (kiosk_id, session_date),
  CONSTRAINT chk_attendance_session_dates CHECK (ends_at > starts_at AND attendance_deadline >= starts_at),
  CONSTRAINT fk_attendance_sessions_meeting FOREIGN KEY (meeting_id) REFERENCES class_meetings (meeting_id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_attendance_sessions_kiosk FOREIGN KEY (kiosk_id) REFERENCES attendance_kiosks (kiosk_id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS attendance_records (
  attendance_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  session_id BIGINT UNSIGNED NOT NULL,
  student_user_id BIGINT UNSIGNED NOT NULL,
  attendance_status ENUM('present', 'late', 'excused', 'absent') NOT NULL,
  verification_method ENUM('face', 'staff_verified', 'system') NOT NULL,
  checked_in_at DATETIME NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (attendance_id),
  UNIQUE KEY uq_attendance_session_student (session_id, student_user_id),
  KEY ix_attendance_records_status (attendance_status, session_id),
  KEY ix_attendance_records_student_time (student_user_id, checked_in_at),
  CONSTRAINT fk_attendance_records_session FOREIGN KEY (session_id) REFERENCES attendance_sessions (session_id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_attendance_records_student FOREIGN KEY (student_user_id) REFERENCES users (user_id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS attendance_audit_logs (
  audit_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  attendance_id BIGINT UNSIGNED NOT NULL,
  actor_user_id BIGINT UNSIGNED NOT NULL,
  previous_status ENUM('present', 'late', 'excused', 'absent') NULL,
  new_status ENUM('present', 'late', 'excused', 'absent') NOT NULL,
  reason VARCHAR(500) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (audit_id),
  KEY ix_attendance_audit_record_created (attendance_id, created_at),
  CONSTRAINT fk_attendance_audit_record FOREIGN KEY (attendance_id) REFERENCES attendance_records (attendance_id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_attendance_audit_actor FOREIGN KEY (actor_user_id) REFERENCES users (user_id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;
INSERT IGNORE INTO attendance_settings(setting_id) VALUES(1);
CREATE TABLE IF NOT EXISTS compreface_student_faces (
  student_user_id BIGINT UNSIGNED NOT NULL,
  compreface_subject VARCHAR(100) NOT NULL,
  template_status ENUM('active', 'revoked') NOT NULL DEFAULT 'active',
  consent_at DATETIME NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (student_user_id),
  UNIQUE KEY uq_compreface_student_subject (compreface_subject),
  KEY ix_compreface_student_faces_status (template_status),
  CONSTRAINT fk_compreface_student_faces_student FOREIGN KEY (student_user_id) REFERENCES users (user_id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;


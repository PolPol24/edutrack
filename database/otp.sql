-- Email OTP verification, rate limiting, and audit logging schema for EduTrack Atlas

ALTER TABLE student_applications
  ADD COLUMN IF NOT EXISTS email_verified_at DATETIME NULL AFTER email;

CREATE TABLE IF NOT EXISTS email_otps (
  otp_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  purpose ENUM('application_verification', 'password_reset') NOT NULL,
  target_email VARCHAR(254) NOT NULL,
  user_id BIGINT UNSIGNED NULL,
  otp_hash VARCHAR(255) NOT NULL,
  attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
  max_attempts TINYINT UNSIGNED NOT NULL DEFAULT 3,
  status ENUM('active', 'verified', 'consumed', 'expired', 'invalidated') NOT NULL DEFAULT 'active',
  verification_token_hash CHAR(64) NULL,
  verification_token_expires_at DATETIME NULL,
  expires_at DATETIME NOT NULL,
  verified_at DATETIME NULL,
  consumed_at DATETIME NULL,
  ip_address VARCHAR(45) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (otp_id),
  UNIQUE KEY uq_email_otps_verification_token (verification_token_hash),
  KEY ix_email_otps_purpose_email_status (purpose, target_email, status, created_at),
  KEY ix_email_otps_purpose_user_status (purpose, user_id, status, created_at),
  KEY ix_email_otps_expires (expires_at),
  CONSTRAINT fk_email_otps_user FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS otp_rate_limits (
  rate_limit_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  purpose ENUM('application_verification', 'password_reset') NOT NULL,
  subject_hash CHAR(64) NOT NULL,
  ip_address VARCHAR(45) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (rate_limit_id),
  KEY ix_otp_rate_limits_subject (purpose, subject_hash, created_at),
  KEY ix_otp_rate_limits_ip (purpose, ip_address, created_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS otp_audit_logs (
  audit_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  event_type ENUM(
    'OTP Requested',
    'OTP Verified',
    'OTP Expired',
    'Password Reset Completed',
    'Application Email Verified'
  ) NOT NULL,
  purpose ENUM('application_verification', 'password_reset') NOT NULL,
  otp_id BIGINT UNSIGNED NULL,
  user_id BIGINT UNSIGNED NULL,
  application_id BIGINT UNSIGNED NULL,
  target_email VARCHAR(254) NULL,
  ip_address VARCHAR(45) NULL,
  details JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (audit_id),
  KEY ix_otp_audit_event_created (event_type, created_at),
  KEY ix_otp_audit_user (user_id, created_at),
  KEY ix_otp_audit_application (application_id, created_at),
  CONSTRAINT fk_otp_audit_otp FOREIGN KEY (otp_id) REFERENCES email_otps (otp_id) ON DELETE SET NULL,
  CONSTRAINT fk_otp_audit_user FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE SET NULL,
  CONSTRAINT fk_otp_audit_application FOREIGN KEY (application_id) REFERENCES student_applications (request_id) ON DELETE SET NULL
) ENGINE=InnoDB;

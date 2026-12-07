CREATE TABLE IF NOT EXISTS student_notifications (
  notification_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  event_key VARCHAR(100) NOT NULL,
  title VARCHAR(160) NOT NULL,
  message VARCHAR(500) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  seen_at DATETIME NULL,
  UNIQUE KEY uq_notification_event (event_key),
  KEY ix_notification_owner (user_id, notification_id),
  CONSTRAINT fk_notification_student FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;

INSERT IGNORE INTO student_notifications (user_id, event_key, title, message, created_at)
SELECT created_user_id, CONCAT('application_approved:', request_id), 'Application approved',
 'Your application has been approved. You can now access your student profile.', COALESCE(reviewed_at, created_at)
FROM student_applications WHERE request_status = 'approved' AND created_user_id IS NOT NULL;

INSERT IGNORE INTO student_notifications (user_id, event_key, title, message, created_at)
SELECT a.created_user_id, CONCAT('profile_edit_granted:', r.edit_request_id), 'Profile edit request granted',
 'Your requested information changes have been granted and applied to your student profile.', COALESCE(r.reviewed_at, r.created_at)
FROM profile_edit_requests r JOIN student_applications a ON a.request_id = r.application_id
WHERE r.status = 'granted' AND a.created_user_id IS NOT NULL;

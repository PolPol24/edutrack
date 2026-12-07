CREATE TABLE IF NOT EXISTS schema_migrations (
  migration_id VARCHAR(100) NOT NULL PRIMARY KEY
) ENGINE=InnoDB;

START TRANSACTION;
INSERT IGNORE INTO schema_migrations (migration_id)
SELECT 'existing-students-bscs' FROM programs WHERE program_id = 'CS-02';
SET @apply_bscs_backfill = ROW_COUNT();

UPDATE users u
LEFT JOIN student_applications a ON a.created_user_id = u.user_id
SET u.program_id = 'CS-02'
WHERE @apply_bscs_backfill = 1
  AND u.role = 'student'
  AND (u.student_number IS NOT NULL OR a.request_status = 'approved')
  AND (u.program_id IS NULL OR u.program_id <> 'CS-02');
SELECT ROW_COUNT() AS assigned_to_bscs;
COMMIT;

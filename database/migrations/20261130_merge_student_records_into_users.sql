DELIMITER $$
DROP PROCEDURE IF EXISTS migrate_student_records_into_users$$
CREATE PROCEDURE migrate_student_records_into_users()
BEGIN
  DECLARE irregular_column_exists INT DEFAULT 0;
  DECLARE student_records_exists INT DEFAULT 0;
  DECLARE results_table_exists INT DEFAULT 0;
  DECLARE old_results_foreign_key_exists INT DEFAULT 0;

  SELECT COUNT(*) INTO irregular_column_exists
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'users'
    AND COLUMN_NAME = 'is_irregular';

  IF irregular_column_exists = 0 THEN
    ALTER TABLE users
      ADD COLUMN is_irregular BOOLEAN NOT NULL DEFAULT FALSE AFTER student_status;
  END IF;

  SELECT COUNT(*) INTO student_records_exists
  FROM information_schema.TABLES
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'student_records';

  IF student_records_exists > 0 THEN
    UPDATE users u
    JOIN student_records sr ON sr.user_id = u.user_id
    SET u.student_number = sr.student_number,
        u.program_id = sr.program_id,
        u.year_level = sr.year_level,
        u.student_status = sr.student_status,
        u.is_irregular = sr.is_irregular
    WHERE u.role = 'student';
  END IF;

  SELECT COUNT(*) INTO results_table_exists
  FROM information_schema.TABLES
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'student_course_results';

  IF results_table_exists > 0 THEN
    SELECT COUNT(*) INTO old_results_foreign_key_exists
    FROM information_schema.KEY_COLUMN_USAGE
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'student_course_results'
      AND CONSTRAINT_NAME = 'fk_student_result_student'
      AND REFERENCED_TABLE_NAME = 'student_records';

    IF old_results_foreign_key_exists > 0 THEN
      ALTER TABLE student_course_results
        DROP FOREIGN KEY fk_student_result_student,
        ADD CONSTRAINT fk_student_result_user
          FOREIGN KEY (student_user_id) REFERENCES users (user_id)
          ON UPDATE CASCADE ON DELETE RESTRICT;
    END IF;
  END IF;

  IF student_records_exists > 0 THEN
    DROP TABLE student_records;
  END IF;
END$$
CALL migrate_student_records_into_users()$$
DROP PROCEDURE migrate_student_records_into_users$$
DELIMITER ;

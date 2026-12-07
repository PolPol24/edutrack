CREATE TABLE IF NOT EXISTS courses (
  course_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  course_code VARCHAR(24) NOT NULL,
  course_description VARCHAR(255) NOT NULL,
  credits DECIMAL(5,2) UNSIGNED NOT NULL,
  PRIMARY KEY (course_id),
  UNIQUE KEY uq_courses_code (course_code),
  CONSTRAINT chk_courses_credits CHECK (credits >= 0)
) ENGINE=InnoDB;

ALTER TABLE courses
  ADD COLUMN IF NOT EXISTS course_name VARCHAR(160) NULL AFTER course_code,
  MODIFY COLUMN course_description TEXT NOT NULL,
  DROP CONSTRAINT IF EXISTS chk_courses_credits,
  ADD CONSTRAINT chk_courses_credits CHECK (credits >= 0);

UPDATE courses SET course_name = COALESCE(NULLIF(LEFT(TRIM(course_description), 160), ''), course_code)
WHERE course_name IS NULL;

ALTER TABLE courses MODIFY COLUMN course_name VARCHAR(160) NOT NULL;

CREATE TABLE IF NOT EXISTS course_programs (
  course_id INT UNSIGNED NOT NULL,
  program_id VARCHAR(10) NOT NULL,
  PRIMARY KEY (course_id, program_id),
  CONSTRAINT fk_course_program_course FOREIGN KEY (course_id) REFERENCES courses (course_id) ON DELETE CASCADE,
  CONSTRAINT fk_course_program_program FOREIGN KEY (program_id) REFERENCES programs (program_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS course_prerequisites (
  course_id INT UNSIGNED NOT NULL,
  prerequisite_course_id INT UNSIGNED NOT NULL,
  PRIMARY KEY (course_id, prerequisite_course_id),
  CONSTRAINT fk_course_prerequisite_course FOREIGN KEY (course_id) REFERENCES courses (course_id) ON DELETE CASCADE,
  CONSTRAINT fk_course_prerequisite_required FOREIGN KEY (prerequisite_course_id) REFERENCES courses (course_id) ON DELETE RESTRICT,
  CONSTRAINT chk_no_self_prerequisite CHECK (course_id <> prerequisite_course_id)
) ENGINE=InnoDB;

ALTER TABLE course_programs
  ADD COLUMN IF NOT EXISTS minimum_year TINYINT UNSIGNED NULL,
  ADD COLUMN IF NOT EXISTS minimum_credit_percent TINYINT UNSIGNED NULL;

CREATE TABLE IF NOT EXISTS course_program_prerequisites (
  course_id INT UNSIGNED NOT NULL,
  program_id VARCHAR(10) NOT NULL,
  prerequisite_course_id INT UNSIGNED NOT NULL,
  PRIMARY KEY (course_id, program_id, prerequisite_course_id),
  CONSTRAINT fk_program_rule_course FOREIGN KEY (course_id, program_id) REFERENCES course_programs (course_id, program_id) ON DELETE CASCADE,
  CONSTRAINT fk_program_rule_prerequisite FOREIGN KEY (prerequisite_course_id) REFERENCES courses (course_id),
  CONSTRAINT chk_program_rule_no_self CHECK (course_id <> prerequisite_course_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS bscs_course_prerequisites (
  course_id INT UNSIGNED NOT NULL,
  program_id VARCHAR(10) NOT NULL,
  prerequisite_course_id INT UNSIGNED NOT NULL,
  PRIMARY KEY (course_id, program_id, prerequisite_course_id),
  CONSTRAINT fk_bscs_prerequisite_assignment FOREIGN KEY (course_id, program_id)
    REFERENCES course_programs (course_id, program_id) ON DELETE CASCADE,
  CONSTRAINT fk_bscs_prerequisite_course FOREIGN KEY (prerequisite_course_id)
    REFERENCES courses (course_id) ON DELETE RESTRICT,
  CONSTRAINT chk_bscs_prerequisite_no_self CHECK (course_id <> prerequisite_course_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS bsit_course_prerequisites (
  course_id INT UNSIGNED NOT NULL,
  program_id VARCHAR(10) NOT NULL,
  prerequisite_course_id INT UNSIGNED NOT NULL,
  PRIMARY KEY (course_id, program_id, prerequisite_course_id),
  CONSTRAINT fk_bsit_prerequisite_assignment FOREIGN KEY (course_id, program_id)
    REFERENCES course_programs (course_id, program_id) ON DELETE CASCADE,
  CONSTRAINT fk_bsit_prerequisite_course FOREIGN KEY (prerequisite_course_id)
    REFERENCES courses (course_id) ON DELETE RESTRICT,
  CONSTRAINT chk_bsit_prerequisite_no_self CHECK (course_id <> prerequisite_course_id)
) ENGINE=InnoDB;

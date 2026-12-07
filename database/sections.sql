CREATE TABLE IF NOT EXISTS sections (
  section_id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  program_id VARCHAR(10) NOT NULL,
  year_level TINYINT UNSIGNED NOT NULL,
  section_letter CHAR(1) NOT NULL,
  UNIQUE KEY uq_section (program_id, year_level, section_letter),
  FOREIGN KEY (program_id) REFERENCES programs(program_id),
  CHECK (year_level BETWEEN 1 AND 4)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS student_sections (
  student_user_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
  section_id INT UNSIGNED NOT NULL,
  FOREIGN KEY (student_user_id) REFERENCES users(user_id),
  FOREIGN KEY (section_id) REFERENCES sections(section_id) ON DELETE CASCADE
) ENGINE=InnoDB;

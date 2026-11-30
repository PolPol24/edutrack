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

INSERT INTO student_registration_request_files
  (file_id, request_id, file_type, slot_number, original_filename, storage_filename,
   mime_type, size_bytes, uploaded_at)
SELECT document_id, request_id, 'document', slot_number, original_filename,
       storage_filename, 'application/pdf', size_bytes, uploaded_at
FROM student_registration_request_documents;

INSERT INTO student_registration_request_files
  (request_id, file_type, slot_number, original_filename, storage_filename,
   mime_type, size_bytes, uploaded_at)
SELECT request_id, 'photo', 1, original_filename, storage_filename,
       mime_type, size_bytes, uploaded_at
FROM student_registration_request_photos;

INSERT INTO student_registration_request_files
  (request_id, file_type, slot_number, original_filename, storage_filename,
   mime_type, size_bytes, uploaded_at)
SELECT request_id, 'processing_fee_receipt', 1, original_filename,
       storage_filename, mime_type, size_bytes, uploaded_at
FROM student_registration_request_processing_fee_receipts;

DROP TABLE student_registration_request_documents;
DROP TABLE student_registration_request_photos;
DROP TABLE student_registration_request_processing_fee_receipts;

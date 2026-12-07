<?php
declare(strict_types=1);
function require_open_admission(PDO $pdo, bool $lock = false): void {
 $query = $pdo->query('SELECT admission_status FROM academic_settings WHERE settings_id = 1' . ($lock ? ' LOCK IN SHARE MODE' : ''));
 if ($query->fetchColumn() !== 'ongoing') throw new RequestFailure(403, 'Enrollment is currently closed. Please wait for the next admission period to enroll.');
}

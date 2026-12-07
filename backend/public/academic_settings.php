<?php
declare(strict_types=1);
require_once __DIR__ . '/../session_auth.php';
require_once __DIR__ . '/../grades.php';
try {
 $method = $_SERVER['REQUEST_METHOD'] ?? '';
 if ($method === 'GET' && ($_GET['view'] ?? '') === 'public') {
  $row = rebuild_database()->query('SELECT admission_status, course_enrollment_status FROM academic_settings WHERE settings_id = 1')->fetch();
  respond(200, ['settings' => $row]);
 }
 if ($method === 'GET') {
  $viewer = atlas_session_account();
  if (!$viewer) throw new RequestFailure(401, 'Please sign in to continue.');
  session_write_close();
 } elseif ($method === 'PATCH') {
  $viewer = require_atlas_role('admin');
 } else {
  header('Allow: GET, PATCH');
  throw new RequestFailure(405, 'This request method is unavailable.');
 }
 $pdo = rebuild_database();
 $advance = null;
 if ($method === 'PATCH') {
  $body = request_json();
  $pdo->beginTransaction();
  $current = enrollment_settings($pdo);
  $year = $body['academic_year_start'] ?? ($current['academic_year_start'] === null ? null : (int)$current['academic_year_start']);
  $semester = $body['semester'] ?? ($current['semester'] === null ? null : (int)$current['semester']);
  if (isset($body['action'])) {
   if ($body['action'] !== 'advance_term') throw new RequestFailure(422, 'Choose a valid configuration action.');
   $advance = prepare_academic_term_advance($pdo, $current, (int)$viewer['user_id'], $body);
   $year = $advance['year'];
   $semester = $advance['semester'];
  }
  $course = $advance['course_enrollment_status'] ?? ($body['course_enrollment_status'] ?? $current['course_enrollment_status']);
  $admission = $advance['admission_status'] ?? ($body['admission_status'] ?? $current['admission_status']);
  $gradeSubmission = $advance !== null ? $advance['grade_submission_open']
      : (array_key_exists('grade_submission_open', $body) ? $body['grade_submission_open'] : (bool)$current['grade_submission_open']);
  if (!is_bool($gradeSubmission)) throw new RequestFailure(422, 'Choose whether grade submission is open.');
  if (!in_array($course, ['ongoing', 'closed'], true) || !in_array($admission, ['ongoing', 'closed'], true)) throw new RequestFailure(422, 'Choose closed or ongoing for each enrollment status.');
  if ((array_key_exists('academic_year_start', $body) || array_key_exists('semester', $body)) && (!is_int($year) || $year < 1900 || $year > 9998 || !in_array($semester, [1, 2, 3], true))) {
   throw new RequestFailure(422, 'Enter a starting year from 1900 to 9998 and select first, second, or midyear semester.');
  }
  if (!$advance && (int)$current['semester'] === 3
      && $year === (int)$current['academic_year_start'] + 1 && $semester === 1 && enrollment_term($pdo, $current)) {
   throw new RequestFailure(409, 'Use Advance to next term and confirm to promote students from midyear.');
  }
  $query = $pdo->prepare('UPDATE academic_settings SET academic_year_start = ?, semester = ?, course_enrollment_status = ?, admission_status = ?, grade_submission_open = ?, updated_by_user_id = ?, updated_at = NOW() WHERE settings_id = 1');
  $query->execute([$year, $semester, $course, $admission, (int)$gradeSubmission, (int)$viewer['user_id']]);
  if ($year && $semester) $pdo->prepare('INSERT IGNORE INTO academic_terms(academic_year_start,semester) VALUES (?,?)')->execute([$year,$semester]);
  enrollment_audit($pdo,(int)$viewer['user_id'],null,'academic_settings_changed',['before'=>$current,'after'=>['academic_year_start'=>$year,'semester'=>$semester,'course_enrollment_status'=>$course,'admission_status'=>$admission,'grade_submission_open'=>$gradeSubmission],'advance'=>$advance]);
  $pdo->commit();
 }
 $row = $pdo->query('SELECT academic_year_start, semester, course_enrollment_status, admission_status, grade_submission_open FROM academic_settings WHERE settings_id = 1')->fetch();
 $response = ['settings' => ['course_enrollment_status' => $row['course_enrollment_status'], 'admission_status' => $row['admission_status'], 'academic_year_start' => $row['academic_year_start'] === null ? null : (int)$row['academic_year_start'], 'semester' => $row['semester'] === null ? null : (int)$row['semester'], 'grade_submission_open' => (bool)$row['grade_submission_open']]];
 if ($advance) $response['incomplete_grades_created'] = $advance['incomplete_grades_created'];
 if (isset($advance['students_promoted'])) {
  $response['students_promoted'] = $advance['students_promoted'];
  $response['sections_created'] = $advance['sections_created'];
 }
 respond(200, $response);
} catch (Throwable $error) {
 if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack();
 if ($error instanceof RequestFailure) respond($error->status, ['error' => $error->getMessage()]);
 error_log($error->getMessage());
 respond(500, ['error' => 'Academic settings are temporarily unavailable.']);
}

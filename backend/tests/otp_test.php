<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once __DIR__ . '/../otp.php';

function assert_true(bool $condition, string $message): void
{
    if (!$condition) {
        throw new RuntimeException('ASSERTION FAILED: ' . $message);
    }
}

function assert_failure(callable $fn, int $expectedStatus, string $message): RequestFailure
{
    try {
        $fn();
    } catch (RequestFailure $error) {
        if ($error->status !== $expectedStatus) {
            throw new RuntimeException("ASSERTION FAILED ({$message}): expected HTTP {$expectedStatus}, got {$error->status} ({$error->getMessage()})");
        }
        return $error;
    }
    throw new RuntimeException("ASSERTION FAILED ({$message}): expected RequestFailure({$expectedStatus}) but succeeded.");
}

$pdo = rebuild_database();
$runId = bin2hex(random_bytes(4));
$applicantEmail = "otp.applicant.{$runId}@example.com";
$studentPersonalEmail = "otp.student.personal.{$runId}@example.com";
$studentSchoolEmail = "otp.student.{$runId}@edutrack.edu";
$studentNumber = '9' . str_pad((string)random_int(10000000, 99999999), 8, '0', STR_PAD_LEFT);
$unknownIdentifier = "nonexistent.{$runId}@edutrack.edu";

$sentEmails = [];
$mockTransport = static function (string $url, array $headers, array $payload) use (&$sentEmails): array {
    $sentEmails[] = ['url' => $url, 'headers' => $headers, 'payload' => $payload];
    return ['status' => 200, 'body' => '{"id":"re_test_123"}'];
};

$extractOtp = static function (array $emailPayload): string {
    if (!preg_match('/\b(\d{6})\b/', $emailPayload['text'], $match)) {
        throw new RuntimeException('Could not extract 6-digit OTP from email body.');
    }
    return $match[1];
};

$createdUserId = null;
$createdAppId = null;

try {
    // -------------------------------------------------------------------------
    // 1. Freshman Application Email Verification
    // -------------------------------------------------------------------------
    $res = request_application_email_otp($pdo, $applicantEmail, null, $mockTransport);
    assert_true($res['sent'] === true, 'Application OTP should be sent');
    assert_true(count($sentEmails) === 1, 'Exactly one email should be sent');
    $firstPayload = $sentEmails[0]['payload'];
    assert_true($firstPayload['to'] === [$applicantEmail], 'Application OTP must be sent to contact email');
    assert_true(str_contains($firstPayload['text'], '5 minutes'), 'Email must include 5-minute expiration notice');
    assert_true(str_contains($firstPayload['text'], 'ignore this email'), 'Email must include security notice');
    $otp1 = $extractOtp($firstPayload);

    // Ensure only hashed OTP is stored (never plaintext)
    $storedHash = $pdo->prepare('SELECT otp_hash FROM email_otps WHERE target_email = ? ORDER BY otp_id DESC LIMIT 1');
    $storedHash->execute([$applicantEmail]);
    $hashVal = (string)$storedHash->fetchColumn();
    assert_true($hashVal !== '' && $hashVal !== $otp1 && password_verify($otp1, $hashVal), 'OTP must be stored hashed');

    // Wrong OTP 3 times -> invalidates OTP
    $wrongCode = $otp1 === '000000' ? '111111' : '000000';
    assert_failure(fn () => verify_application_email_otp($pdo, $applicantEmail, $wrongCode), 422, 'Attempt 1 wrong');
    assert_failure(fn () => verify_application_email_otp($pdo, $applicantEmail, $wrongCode), 422, 'Attempt 2 wrong');
    assert_failure(fn () => verify_application_email_otp($pdo, $applicantEmail, $wrongCode), 422, 'Attempt 3 wrong invalidates');
    assert_failure(fn () => verify_application_email_otp($pdo, $applicantEmail, $otp1), 422, 'Correct code rejected after 3 failed attempts');

    // Request #2 -> test expiration and OTP Expired audit log
    request_application_email_otp($pdo, $applicantEmail, null, $mockTransport);
    $otp2 = $extractOtp(end($sentEmails)['payload']);
    $pdo->prepare("UPDATE email_otps SET expires_at = DATE_SUB(NOW(), INTERVAL 1 SECOND) WHERE target_email = ? AND status = 'active'")
        ->execute([$applicantEmail]);
    assert_failure(fn () => verify_application_email_otp($pdo, $applicantEmail, $otp2), 422, 'Expired OTP must be rejected');

    $expiredLog = $pdo->prepare("SELECT COUNT(*) FROM otp_audit_logs WHERE event_type = 'OTP Expired' AND target_email = ?");
    $expiredLog->execute([$applicantEmail]);
    assert_true((int)$expiredLog->fetchColumn() === 1, 'OTP Expired audit event must be logged');

    // Request #3 -> verify successfully
    request_application_email_otp($pdo, $applicantEmail, null, $mockTransport);
    $otp3 = $extractOtp(end($sentEmails)['payload']);

    // Request #4 within 15 minutes -> rate limited (HTTP 429)
    assert_failure(
        fn () => request_application_email_otp($pdo, $applicantEmail, null, $mockTransport),
        429,
        '4th OTP request within 15 minutes must be rate-limited'
    );

    // Verify OTP #3
    $verified = verify_application_email_otp($pdo, $applicantEmail, $otp3);
    assert_true($verified['verified'] === true && !empty($verified['verification_token']), 'Valid OTP must return verification token');
    // Single-use OTP check
    assert_failure(fn () => verify_application_email_otp($pdo, $applicantEmail, $otp3), 422, 'OTP must be single-use');

    // Consume verification token inside transaction (simulating submit_registration)
    $pdo->beginTransaction();
    $consumedId = consume_application_email_verification($pdo, $applicantEmail, $verified['verification_token']);
    $pdo->commit();
    assert_true($consumedId > 0, 'Verification token must be consumable once');

    // Replay verification token -> must fail
    $pdo->beginTransaction();
    assert_failure(
        fn () => consume_application_email_verification($pdo, $applicantEmail, $verified['verification_token']),
        422,
        'Verification token must be single-use'
    );
    $pdo->rollBack();

    // Check Application Email Verified & OTP Verified audit logs
    $appAudit = $pdo->prepare(
        "SELECT event_type FROM otp_audit_logs WHERE target_email = ? ORDER BY audit_id"
    );
    $appAudit->execute([$applicantEmail]);
    $events = $appAudit->fetchAll(PDO::FETCH_COLUMN);
    assert_true(in_array('OTP Requested', $events, true), 'OTP Requested logged');
    assert_true(in_array('OTP Expired', $events, true), 'OTP Expired logged');
    assert_true(in_array('OTP Verified', $events, true), 'OTP Verified logged');
    assert_true(in_array('Application Email Verified', $events, true), 'Application Email Verified logged');

    // -------------------------------------------------------------------------
    // 2. Forgot Password Recovery
    // -------------------------------------------------------------------------
    $programId = (string)$pdo->query('SELECT program_id FROM programs LIMIT 1')->fetchColumn();
    $oldPassword = 'OldPassword123!';
    $newPassword = 'NewPassword456!';

    $pdo->prepare(
        "INSERT INTO users (full_name, email, password_hash, role, account_status, student_number, program_id, year_level, must_change_password, password_version)
         VALUES (?, ?, ?, 'student', 'active', ?, ?, 1, TRUE, 3)"
    )->execute(['OTP Test Student', $studentSchoolEmail, password_hash($oldPassword, PASSWORD_DEFAULT), $studentNumber, $programId]);
    $createdUserId = (int)$pdo->lastInsertId();

    $pdo->prepare(
        "INSERT INTO student_applications (first_name, last_name, date_of_birth, email, email_verified_at, phone, program_id, application_details, request_status, created_user_id)
         VALUES ('OTP', 'Student', '2005-01-01', ?, NOW(), '09171234567', ?, '{}', 'approved', ?)"
    )->execute([$studentPersonalEmail, $programId, $createdUserId]);
    $createdAppId = (int)$pdo->lastInsertId();

    // No account enumeration for unknown identifier
    $sentBefore = count($sentEmails);
    $unknownRes = request_password_reset_otp($pdo, $unknownIdentifier, $mockTransport);
    assert_true($unknownRes['message'] === OTP_FORGOT_PASSWORD_GENERIC_MESSAGE, 'Unknown account must return generic message');
    assert_true(count($sentEmails) === $sentBefore, 'Unknown account must not send any email');

    // Rate limit works even for unknown identifier (no enumeration)
    request_password_reset_otp($pdo, $unknownIdentifier, $mockTransport);
    request_password_reset_otp($pdo, $unknownIdentifier, $mockTransport);
    assert_failure(
        fn () => request_password_reset_otp($pdo, $unknownIdentifier, $mockTransport),
        429,
        'Rate limit applies to unknown identifiers too'
    );

    // Request by Student Number -> must send to student_applications.email, NOT users.email
    $resetReq1 = request_password_reset_otp($pdo, $studentNumber, $mockTransport);
    assert_true($resetReq1['message'] === OTP_FORGOT_PASSWORD_GENERIC_MESSAGE, 'Existing account must return same generic message');
    $resetEmailPayload = end($sentEmails)['payload'];
    assert_true($resetEmailPayload['to'] === [$studentPersonalEmail], 'Forgot password OTP MUST be sent to student_applications.email');
    assert_true(!in_array($studentSchoolEmail, $resetEmailPayload['to'], true), 'Forgot password OTP MUST NEVER be sent to users.email');

    // Request by Institutional Email -> also sends to student_applications.email
    request_password_reset_otp($pdo, $studentSchoolEmail, $mockTransport);
    $resetEmailPayload2 = end($sentEmails)['payload'];
    assert_true($resetEmailPayload2['to'] === [$studentPersonalEmail], 'Institutional email lookup must still send to student_applications.email');
    $resetOtp = $extractOtp($resetEmailPayload2);

    // Wrong OTP gives generic error
    $err = assert_failure(
        fn () => verify_password_reset_otp($pdo, $studentNumber, $resetOtp === '000000' ? '111111' : '000000'),
        422,
        'Wrong password reset OTP must fail'
    );
    assert_true($err->getMessage() === OTP_PASSWORD_RESET_INVALID_MESSAGE, 'Wrong OTP must return generic message');

    // Verify correct OTP
    $verifiedReset = verify_password_reset_otp($pdo, $studentNumber, $resetOtp);
    assert_true($verifiedReset['verified'] === true && !empty($verifiedReset['reset_token']), 'Valid password reset OTP must return reset_token');

    // Weak password must be rejected before consuming token
    assert_failure(
        fn () => complete_password_reset($pdo, $verifiedReset['reset_token'], 'weakpass1'),
        422,
        'Weak password must be rejected during password reset'
    );

    // Complete password reset
    $resetDone = complete_password_reset($pdo, $verifiedReset['reset_token'], $newPassword);
    assert_true($resetDone['reset'] === true, 'Password reset must succeed');

    // Verify password updated, must_change_password = false, and password_version incremented (3 -> 4)
    $userRow = $pdo->prepare('SELECT password_hash, must_change_password, password_version FROM users WHERE user_id = ?');
    $userRow->execute([$createdUserId]);
    $u = $userRow->fetch();
    assert_true(password_verify($newPassword, $u['password_hash']), 'New password hash must verify');
    assert_true(!password_verify($oldPassword, $u['password_hash']), 'Old password hash must no longer verify');
    assert_true((int)$u['password_version'] === 4, 'password_version must increment from 3 to 4 to invalidate existing sessions');
    assert_true((int)$u['must_change_password'] === 0, 'must_change_password must be cleared');

    // Reusing reset_token must fail (single-use)
    assert_failure(
        fn () => complete_password_reset($pdo, $verifiedReset['reset_token'], 'AnotherPass789!'),
        422,
        'Reset token must be single-use'
    );

    // Check Password Reset Completed audit log
    $pwAudit = $pdo->prepare(
        "SELECT event_type FROM otp_audit_logs WHERE user_id = ? ORDER BY audit_id"
    );
    $pwAudit->execute([$createdUserId]);
    $pwEvents = $pwAudit->fetchAll(PDO::FETCH_COLUMN);
    assert_true(in_array('OTP Requested', $pwEvents, true), 'Password reset OTP Requested logged');
    assert_true(in_array('OTP Verified', $pwEvents, true), 'Password reset OTP Verified logged');
    assert_true(in_array('Password Reset Completed', $pwEvents, true), 'Password Reset Completed logged');

    echo "ALL OTP & FORGOT PASSWORD TESTS PASSED!\n";
} finally {
    // Clean up test data
    $pdo->prepare('DELETE FROM otp_audit_logs WHERE target_email IN (?, ?)')->execute([$applicantEmail, $studentPersonalEmail]);
    $pdo->prepare('DELETE FROM email_otps WHERE target_email IN (?, ?)')->execute([$applicantEmail, $studentPersonalEmail]);
    $hashes = [
        otp_rate_limit_subject_hash(OTP_PURPOSE_APPLICATION, $applicantEmail),
        otp_rate_limit_subject_hash(OTP_PURPOSE_PASSWORD_RESET, 'id:' . $unknownIdentifier),
        otp_rate_limit_subject_hash(OTP_PURPOSE_PASSWORD_RESET, 'id:' . strtolower($studentNumber)),
        otp_rate_limit_subject_hash(OTP_PURPOSE_PASSWORD_RESET, 'id:' . strtolower($studentSchoolEmail)),
    ];
    if ($createdUserId !== null) {
        $hashes[] = otp_rate_limit_subject_hash(OTP_PURPOSE_PASSWORD_RESET, 'user:' . $createdUserId);
    }
    $placeholders = implode(',', array_fill(0, count($hashes), '?'));
    $pdo->prepare("DELETE FROM otp_rate_limits WHERE subject_hash IN ({$placeholders})")->execute($hashes);
    if ($createdAppId !== null) {
        $pdo->prepare('DELETE FROM student_applications WHERE request_id = ?')->execute([$createdAppId]);
    }
    if ($createdUserId !== null) {
        $pdo->prepare('DELETE FROM users WHERE user_id = ?')->execute([$createdUserId]);
    }
}

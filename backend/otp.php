<?php
declare(strict_types=1);

require_once __DIR__ . '/database.php';
require_once __DIR__ . '/http.php';
require_once __DIR__ . '/email_service.php';

const OTP_PURPOSE_APPLICATION = 'application_verification';
const OTP_PURPOSE_PASSWORD_RESET = 'password_reset';

const OTP_TTL_SECONDS = 300; // 5 minutes
const OTP_MAX_ATTEMPTS = 3;
const OTP_RATE_LIMIT_MAX_REQUESTS = 3;
const OTP_RATE_LIMIT_WINDOW_MINUTES = 15;
const OTP_APPLICATION_TOKEN_TTL_MINUTES = 30;
const OTP_PASSWORD_RESET_TOKEN_TTL_MINUTES = 10;

const OTP_FORGOT_PASSWORD_GENERIC_MESSAGE = 'If the account exists, a verification code has been sent.';
const OTP_PASSWORD_RESET_INVALID_MESSAGE = 'The verification code is invalid or has expired.';

function otp_client_ip(): string
{
    $ip = $_SERVER['REMOTE_ADDR'] ?? '127.0.0.1';
    return substr(is_string($ip) ? trim($ip) : '127.0.0.1', 0, 45);
}

function generate_numeric_otp(): string
{
    return str_pad((string)random_int(0, 999999), 6, '0', STR_PAD_LEFT);
}

function normalize_otp_email(string $rawEmail): string
{
    $email = strtolower(trim($rawEmail));
    if ($email === '' || strlen($email) > 254 || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        throw new RequestFailure(422, 'Enter a valid contact email address.');
    }
    return $email;
}

function normalize_otp_code(mixed $rawOtp, string $errorMessage = 'Enter the 6-digit verification code.'): string
{
    if (!is_string($rawOtp)) {
        throw new RequestFailure(422, $errorMessage);
    }
    $code = trim($rawOtp);
    if (!preg_match('/^\d{6}$/', $code)) {
        throw new RequestFailure(422, $errorMessage);
    }
    return $code;
}

function log_otp_audit(
    PDO $pdo,
    string $eventType,
    string $purpose,
    ?int $otpId = null,
    ?int $userId = null,
    ?int $applicationId = null,
    ?string $targetEmail = null,
    ?string $ipAddress = null,
    ?array $details = null
): void {
    $stmt = $pdo->prepare(
        'INSERT INTO otp_audit_logs (event_type, purpose, otp_id, user_id, application_id, target_email, ip_address, details)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    );
    $stmt->execute([
        $eventType,
        $purpose,
        $otpId,
        $userId,
        $applicationId,
        $targetEmail,
        $ipAddress ?? otp_client_ip(),
        $details !== null ? json_encode($details, JSON_THROW_ON_ERROR) : null,
    ]);
}

function otp_rate_limit_subject_hash(string $purpose, string $subjectKey): string
{
    return hash('sha256', $purpose . '|' . strtolower(trim($subjectKey)));
}

function count_recent_otp_requests(PDO $pdo, string $purpose, string $subjectKey): int
{
    $hash = otp_rate_limit_subject_hash($purpose, $subjectKey);
    $stmt = $pdo->prepare(
        'SELECT COUNT(*) FROM otp_rate_limits
         WHERE purpose = ? AND subject_hash = ? AND created_at >= DATE_SUB(NOW(), INTERVAL ? MINUTE)'
    );
    $stmt->execute([$purpose, $hash, OTP_RATE_LIMIT_WINDOW_MINUTES]);
    return (int)$stmt->fetchColumn();
}

function record_otp_rate_limit_hit(PDO $pdo, string $purpose, string $subjectKey, string $ipAddress): int
{
    $hash = otp_rate_limit_subject_hash($purpose, $subjectKey);
    $stmt = $pdo->prepare(
        'INSERT INTO otp_rate_limits (purpose, subject_hash, ip_address) VALUES (?, ?, ?)'
    );
    $stmt->execute([$purpose, $hash, $ipAddress]);
    return (int)$pdo->lastInsertId();
}

function enforce_otp_rate_limit(PDO $pdo, string $purpose, string $subjectKey, string $ipAddress): int
{
    if (count_recent_otp_requests($pdo, $purpose, $subjectKey) >= OTP_RATE_LIMIT_MAX_REQUESTS) {
        throw new RequestFailure(
            429,
            'Too many verification code requests. Please wait 15 minutes before requesting another code.'
        );
    }
    return record_otp_rate_limit_hit($pdo, $purpose, $subjectKey, $ipAddress);
}

function request_application_email_otp(
    PDO $pdo,
    string $rawEmail,
    ?int $ownerUserId = null,
    ?callable $emailTransport = null
): array {
    $email = normalize_otp_email($rawEmail);
    $ip = otp_client_ip();

    // Ensure the email is not already used as a login email on another account
    $userCheck = $pdo->prepare('SELECT user_id FROM users WHERE email = ?');
    $userCheck->execute([$email]);
    $existingUserId = $userCheck->fetchColumn();
    if ($existingUserId !== false && (int)$existingUserId !== $ownerUserId) {
        throw new RequestFailure(409, 'This contact email is already used to sign in to another account.');
    }

    // Ensure no other open application already uses this contact email
    if ($ownerUserId === null) {
        $appCheck = $pdo->prepare('SELECT request_id FROM student_applications WHERE open_email = ? LIMIT 1');
        $appCheck->execute([$email]);
        if ($appCheck->fetchColumn() !== false) {
            throw new RequestFailure(409, 'This contact email already has an open application.');
        }
    } else {
        $appCheck = $pdo->prepare(
            'SELECT request_id FROM student_applications WHERE open_email = ? AND (created_user_id IS NULL OR created_user_id <> ?) LIMIT 1'
        );
        $appCheck->execute([$email, $ownerUserId]);
        if ($appCheck->fetchColumn() !== false) {
            throw new RequestFailure(409, 'Another open application already uses this contact email.');
        }
    }

    $rateLimitId = enforce_otp_rate_limit($pdo, OTP_PURPOSE_APPLICATION, $email, $ip);

    $otpCode = generate_numeric_otp();
    $otpHash = password_hash($otpCode, PASSWORD_DEFAULT);

    $pdo->beginTransaction();
    try {
        $invalidate = $pdo->prepare(
            "UPDATE email_otps SET status = 'invalidated'
             WHERE purpose = ? AND target_email = ? AND status = 'active'"
        );
        $invalidate->execute([OTP_PURPOSE_APPLICATION, $email]);

        $insert = $pdo->prepare(
            "INSERT INTO email_otps (purpose, target_email, user_id, otp_hash, attempts, max_attempts, status, expires_at, ip_address)
             VALUES (?, ?, ?, ?, 0, ?, 'active', DATE_ADD(NOW(), INTERVAL ? SECOND), ?)"
        );
        $insert->execute([
            OTP_PURPOSE_APPLICATION,
            $email,
            $ownerUserId,
            $otpHash,
            OTP_MAX_ATTEMPTS,
            OTP_TTL_SECONDS,
            $ip,
        ]);
        $otpId = (int)$pdo->lastInsertId();
        $pdo->commit();
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $error;
    }

    try {
        send_otp_email($email, $otpCode, OTP_PURPOSE_APPLICATION, $emailTransport);
    } catch (Throwable $error) {
        // Invalidate the unsent OTP and refund the rate-limit hit so transient provider issues don't lock out the applicant
        $pdo->prepare("UPDATE email_otps SET status = 'invalidated' WHERE otp_id = ?")->execute([$otpId]);
        $pdo->prepare('DELETE FROM otp_rate_limits WHERE rate_limit_id = ?')->execute([$rateLimitId]);
        throw $error;
    }

    log_otp_audit($pdo, 'OTP Requested', OTP_PURPOSE_APPLICATION, $otpId, $ownerUserId, null, $email, $ip);

    return [
        'sent' => true,
        'email' => $email,
        'expires_in_seconds' => OTP_TTL_SECONDS,
        'message' => 'A 6-digit verification code has been sent to ' . $email . '. It expires in 5 minutes.',
    ];
}

function verify_application_email_otp(PDO $pdo, string $rawEmail, mixed $rawOtp): array
{
    $email = normalize_otp_email($rawEmail);
    $otpCode = normalize_otp_code($rawOtp);
    $ip = otp_client_ip();

    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare(
            "SELECT otp_id, user_id, otp_hash, attempts, max_attempts,
                    TIMESTAMPDIFF(SECOND, NOW(), expires_at) AS seconds_left
             FROM email_otps
             WHERE purpose = ? AND target_email = ? AND status = 'active'
             ORDER BY otp_id DESC
             LIMIT 1
             FOR UPDATE"
        );
        $stmt->execute([OTP_PURPOSE_APPLICATION, $email]);
        $row = $stmt->fetch();

        if (!$row) {
            $pdo->commit();
            throw new RequestFailure(422, 'No active verification code was found. Please request a new code.');
        }

        $otpId = (int)$row['otp_id'];
        $userId = $row['user_id'] !== null ? (int)$row['user_id'] : null;

        if ((int)$row['seconds_left'] <= 0) {
            $pdo->prepare("UPDATE email_otps SET status = 'expired' WHERE otp_id = ?")->execute([$otpId]);
            log_otp_audit($pdo, 'OTP Expired', OTP_PURPOSE_APPLICATION, $otpId, $userId, null, $email, $ip);
            $pdo->commit();
            throw new RequestFailure(422, 'The verification code has expired. Please request a new code.');
        }

        $attempts = (int)$row['attempts'];
        $maxAttempts = (int)$row['max_attempts'];
        if ($attempts >= $maxAttempts) {
            $pdo->prepare("UPDATE email_otps SET status = 'invalidated' WHERE otp_id = ?")->execute([$otpId]);
            $pdo->commit();
            throw new RequestFailure(422, 'Maximum verification attempts reached. Please request a new code.');
        }

        $newAttempts = $attempts + 1;
        if (!password_verify($otpCode, $row['otp_hash'])) {
            $exhausted = $newAttempts >= $maxAttempts;
            $pdo->prepare('UPDATE email_otps SET attempts = ?, status = ? WHERE otp_id = ?')
                ->execute([$newAttempts, $exhausted ? 'invalidated' : 'active', $otpId]);
            $pdo->commit();
            if ($exhausted) {
                throw new RequestFailure(422, 'Maximum verification attempts reached. Please request a new code.');
            }
            $remaining = $maxAttempts - $newAttempts;
            throw new RequestFailure(422, "Invalid verification code. {$remaining} attempt" . ($remaining === 1 ? '' : 's') . ' remaining.');
        }

        $verificationToken = bin2hex(random_bytes(32));
        $tokenHash = hash('sha256', $verificationToken);

        $pdo->prepare(
            "UPDATE email_otps
             SET attempts = ?, status = 'verified', verified_at = NOW(),
                 verification_token_hash = ?,
                 verification_token_expires_at = DATE_ADD(NOW(), INTERVAL ? MINUTE)
             WHERE otp_id = ?"
        )->execute([$newAttempts, $tokenHash, OTP_APPLICATION_TOKEN_TTL_MINUTES, $otpId]);

        log_otp_audit($pdo, 'OTP Verified', OTP_PURPOSE_APPLICATION, $otpId, $userId, null, $email, $ip);
        log_otp_audit($pdo, 'Application Email Verified', OTP_PURPOSE_APPLICATION, $otpId, $userId, null, $email, $ip);

        $pdo->commit();

        return [
            'verified' => true,
            'email' => $email,
            'verification_token' => $verificationToken,
            'message' => 'Your contact email has been verified.',
        ];
    } catch (RequestFailure $error) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $error;
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $error;
    }
}

/**
 * Consume a verified application email OTP token inside an active database transaction.
 * Returns the consumed otp_id.
 */
function consume_application_email_verification(PDO $pdo, string $email, mixed $rawToken): int
{
    $normalizedEmail = strtolower(trim($email));
    if (!is_string($rawToken) || !preg_match('/^[a-f0-9]{64}$/', $rawToken)) {
        throw new RequestFailure(422, 'Verify your contact email address before submitting your application.');
    }

    $tokenHash = hash('sha256', $rawToken);
    $stmt = $pdo->prepare(
        "SELECT otp_id FROM email_otps
         WHERE purpose = ? AND target_email = ? AND status = 'verified'
           AND verification_token_hash = ? AND verification_token_expires_at > NOW()
         LIMIT 1
         FOR UPDATE"
    );
    $stmt->execute([OTP_PURPOSE_APPLICATION, $normalizedEmail, $tokenHash]);
    $otpId = $stmt->fetchColumn();
    if ($otpId === false) {
        throw new RequestFailure(422, 'Verify your contact email address before submitting your application.');
    }

    $pdo->prepare("UPDATE email_otps SET status = 'consumed', consumed_at = NOW() WHERE otp_id = ?")
        ->execute([(int)$otpId]);

    return (int)$otpId;
}

/**
 * Locate an active student and their verified personal contact email (student_applications.email).
 * Never uses users.email as the OTP destination.
 */
function find_student_for_password_reset(PDO $pdo, string $identifier): ?array
{
    $normalized = strtolower(trim($identifier));
    if ($normalized === '' || strlen($normalized) > 254) {
        return null;
    }

    $stmt = $pdo->prepare(
        "SELECT u.user_id, u.student_number, u.email AS institutional_email,
                a.request_id AS application_id, a.email AS contact_email
         FROM users u
         JOIN student_applications a ON a.created_user_id = u.user_id
         WHERE u.role = 'student'
           AND u.account_status = 'active'
           AND a.email IS NOT NULL
           AND a.email <> ''
           AND (LOWER(u.student_number) = ? OR LOWER(u.email) = ?)
         LIMIT 1"
    );
    $stmt->execute([$normalized, $normalized]);
    $row = $stmt->fetch();
    if (!$row) {
        return null;
    }
    return [
        'user_id' => (int)$row['user_id'],
        'student_number' => $row['student_number'],
        'institutional_email' => $row['institutional_email'],
        'application_id' => (int)$row['application_id'],
        'contact_email' => strtolower(trim((string)$row['contact_email'])),
    ];
}

function request_password_reset_otp(PDO $pdo, mixed $rawIdentifier, ?callable $emailTransport = null): array
{
    if (!is_string($rawIdentifier)) {
        throw new RequestFailure(422, 'Enter your student number or institutional email.');
    }
    $identifier = strtolower(trim($rawIdentifier));
    if ($identifier === '' || strlen($identifier) > 254) {
        throw new RequestFailure(422, 'Enter your student number or institutional email.');
    }

    $ip = otp_client_ip();

    // Rate-limit BEFORE account lookup to prevent account enumeration
    $identifierRateLimitId = enforce_otp_rate_limit($pdo, OTP_PURPOSE_PASSWORD_RESET, 'id:' . $identifier, $ip);

    $student = find_student_for_password_reset($pdo, $identifier);
    if (!$student) {
        // Never reveal whether the account exists
        return [
            'sent' => true,
            'message' => OTP_FORGOT_PASSWORD_GENERIC_MESSAGE,
        ];
    }

    $userSubjectKey = 'user:' . $student['user_id'];
    if (count_recent_otp_requests($pdo, OTP_PURPOSE_PASSWORD_RESET, $userSubjectKey) >= OTP_RATE_LIMIT_MAX_REQUESTS) {
        // Enforce per-user limit without revealing that two identifiers map to the same account
        return [
            'sent' => true,
            'message' => OTP_FORGOT_PASSWORD_GENERIC_MESSAGE,
        ];
    }
    $userRateLimitId = record_otp_rate_limit_hit($pdo, OTP_PURPOSE_PASSWORD_RESET, $userSubjectKey, $ip);

    $contactEmail = $student['contact_email'];
    $otpCode = generate_numeric_otp();
    $otpHash = password_hash($otpCode, PASSWORD_DEFAULT);

    $pdo->beginTransaction();
    try {
        $pdo->prepare(
            "UPDATE email_otps SET status = 'invalidated'
             WHERE purpose = ? AND user_id = ? AND status = 'active'"
        )->execute([OTP_PURPOSE_PASSWORD_RESET, $student['user_id']]);

        $pdo->prepare(
            "INSERT INTO email_otps (purpose, target_email, user_id, otp_hash, attempts, max_attempts, status, expires_at, ip_address)
             VALUES (?, ?, ?, ?, 0, ?, 'active', DATE_ADD(NOW(), INTERVAL ? SECOND), ?)"
        )->execute([
            OTP_PURPOSE_PASSWORD_RESET,
            $contactEmail,
            $student['user_id'],
            $otpHash,
            OTP_MAX_ATTEMPTS,
            OTP_TTL_SECONDS,
            $ip,
        ]);
        $otpId = (int)$pdo->lastInsertId();
        $pdo->commit();
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $error;
    }

    try {
        send_otp_email($contactEmail, $otpCode, OTP_PURPOSE_PASSWORD_RESET, $emailTransport);
    } catch (Throwable $error) {
        $pdo->prepare("UPDATE email_otps SET status = 'invalidated' WHERE otp_id = ?")->execute([$otpId]);
        $pdo->prepare('DELETE FROM otp_rate_limits WHERE rate_limit_id IN (?, ?)')->execute([$identifierRateLimitId, $userRateLimitId]);
        throw $error;
    }

    log_otp_audit(
        $pdo,
        'OTP Requested',
        OTP_PURPOSE_PASSWORD_RESET,
        $otpId,
        $student['user_id'],
        $student['application_id'],
        $contactEmail,
        $ip
    );

    return [
        'sent' => true,
        'message' => OTP_FORGOT_PASSWORD_GENERIC_MESSAGE,
    ];
}

function verify_password_reset_otp(PDO $pdo, mixed $rawIdentifier, mixed $rawOtp): array
{
    if (!is_string($rawIdentifier) || trim($rawIdentifier) === '' || strlen(trim($rawIdentifier)) > 254) {
        throw new RequestFailure(422, OTP_PASSWORD_RESET_INVALID_MESSAGE);
    }
    $identifier = strtolower(trim($rawIdentifier));
    $otpCode = normalize_otp_code($rawOtp, OTP_PASSWORD_RESET_INVALID_MESSAGE);
    $ip = otp_client_ip();

    $student = find_student_for_password_reset($pdo, $identifier);
    if (!$student) {
        throw new RequestFailure(422, OTP_PASSWORD_RESET_INVALID_MESSAGE);
    }

    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare(
            "SELECT otp_id, target_email, otp_hash, attempts, max_attempts,
                    TIMESTAMPDIFF(SECOND, NOW(), expires_at) AS seconds_left
             FROM email_otps
             WHERE purpose = ? AND user_id = ? AND status = 'active'
             ORDER BY otp_id DESC
             LIMIT 1
             FOR UPDATE"
        );
        $stmt->execute([OTP_PURPOSE_PASSWORD_RESET, $student['user_id']]);
        $row = $stmt->fetch();

        if (!$row) {
            $pdo->commit();
            throw new RequestFailure(422, OTP_PASSWORD_RESET_INVALID_MESSAGE);
        }

        $otpId = (int)$row['otp_id'];
        $targetEmail = (string)$row['target_email'];

        if ((int)$row['seconds_left'] <= 0) {
            $pdo->prepare("UPDATE email_otps SET status = 'expired' WHERE otp_id = ?")->execute([$otpId]);
            log_otp_audit(
                $pdo,
                'OTP Expired',
                OTP_PURPOSE_PASSWORD_RESET,
                $otpId,
                $student['user_id'],
                $student['application_id'],
                $targetEmail,
                $ip
            );
            $pdo->commit();
            throw new RequestFailure(422, OTP_PASSWORD_RESET_INVALID_MESSAGE);
        }

        $attempts = (int)$row['attempts'];
        $maxAttempts = (int)$row['max_attempts'];
        if ($attempts >= $maxAttempts) {
            $pdo->prepare("UPDATE email_otps SET status = 'invalidated' WHERE otp_id = ?")->execute([$otpId]);
            $pdo->commit();
            throw new RequestFailure(422, OTP_PASSWORD_RESET_INVALID_MESSAGE);
        }

        $newAttempts = $attempts + 1;
        if (!password_verify($otpCode, $row['otp_hash'])) {
            $exhausted = $newAttempts >= $maxAttempts;
            $pdo->prepare('UPDATE email_otps SET attempts = ?, status = ? WHERE otp_id = ?')
                ->execute([$newAttempts, $exhausted ? 'invalidated' : 'active', $otpId]);
            $pdo->commit();
            throw new RequestFailure(422, OTP_PASSWORD_RESET_INVALID_MESSAGE);
        }

        $resetToken = bin2hex(random_bytes(32));
        $tokenHash = hash('sha256', $resetToken);

        $pdo->prepare(
            "UPDATE email_otps
             SET attempts = ?, status = 'verified', verified_at = NOW(),
                 verification_token_hash = ?,
                 verification_token_expires_at = DATE_ADD(NOW(), INTERVAL ? MINUTE)
             WHERE otp_id = ?"
        )->execute([$newAttempts, $tokenHash, OTP_PASSWORD_RESET_TOKEN_TTL_MINUTES, $otpId]);

        log_otp_audit(
            $pdo,
            'OTP Verified',
            OTP_PURPOSE_PASSWORD_RESET,
            $otpId,
            $student['user_id'],
            $student['application_id'],
            $targetEmail,
            $ip
        );

        $pdo->commit();

        return [
            'verified' => true,
            'reset_token' => $resetToken,
            'message' => 'Verification code confirmed. Enter your new password.',
        ];
    } catch (RequestFailure $error) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $error;
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $error;
    }
}

function complete_password_reset(PDO $pdo, mixed $rawResetToken, mixed $newPassword): array
{
    if (!is_string($rawResetToken) || !preg_match('/^[a-f0-9]{64}$/', $rawResetToken)) {
        throw new RequestFailure(422, 'Your password reset session has expired. Please request a new verification code.');
    }
    if (
        !is_string($newPassword) ||
        mb_strlen($newPassword, 'UTF-8') < 12 ||
        strlen($newPassword) > 72 ||
        str_contains($newPassword, "\0") ||
        !preg_match('/[A-Z]/', $newPassword) ||
        !preg_match('/[a-z]/', $newPassword) ||
        !preg_match('/[0-9]/', $newPassword) ||
        !preg_match('/[^A-Za-z0-9]/', $newPassword)
    ) {
        throw new RequestFailure(
            422,
            'Choose a strong password of at least 12 characters (max 72 bytes) with uppercase, lowercase, a number, and a special character.'
        );
    }

    $tokenHash = hash('sha256', $rawResetToken);
    $ip = otp_client_ip();

    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare(
            "SELECT o.otp_id, o.user_id, o.target_email, a.request_id AS application_id
             FROM email_otps o
             LEFT JOIN student_applications a ON a.created_user_id = o.user_id
             WHERE o.purpose = ? AND o.status = 'verified'
               AND o.verification_token_hash = ?
               AND o.verification_token_expires_at > NOW()
             LIMIT 1
             FOR UPDATE"
        );
        $stmt->execute([OTP_PURPOSE_PASSWORD_RESET, $tokenHash]);
        $row = $stmt->fetch();

        if (!$row || $row['user_id'] === null) {
            $pdo->commit();
            throw new RequestFailure(422, 'Your password reset session has expired. Please request a new verification code.');
        }

        $otpId = (int)$row['otp_id'];
        $userId = (int)$row['user_id'];
        $applicationId = $row['application_id'] !== null ? (int)$row['application_id'] : null;

        $update = $pdo->prepare(
            "UPDATE users
             SET password_hash = ?, must_change_password = FALSE, password_version = password_version + 1
             WHERE user_id = ? AND account_status = 'active'"
        );
        $update->execute([password_hash($newPassword, PASSWORD_DEFAULT), $userId]);

        if ($update->rowCount() !== 1) {
            $pdo->rollBack();
            throw new RequestFailure(422, 'Unable to reset the password for this account.');
        }

        $pdo->prepare("UPDATE email_otps SET status = 'consumed', consumed_at = NOW() WHERE otp_id = ?")
            ->execute([$otpId]);

        log_otp_audit(
            $pdo,
            'Password Reset Completed',
            OTP_PURPOSE_PASSWORD_RESET,
            $otpId,
            $userId,
            $applicationId,
            (string)$row['target_email'],
            $ip
        );

        $pdo->commit();

        return [
            'reset' => true,
            'message' => 'Your password has been reset. You can now sign in with your new password.',
        ];
    } catch (RequestFailure $error) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $error;
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $error;
    }
}

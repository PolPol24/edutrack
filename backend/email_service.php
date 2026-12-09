<?php
declare(strict_types=1);

require_once __DIR__ . '/http.php';

/**
 * Load key-value pairs from a dotenv file if present.
 */
function load_dotenv_values(string $path): array
{
    if (!is_file($path) || !is_readable($path)) {
        return [];
    }
    $values = [];
    $lines = file($path, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    if ($lines === false) {
        return [];
    }
    foreach ($lines as $line) {
        $trimmed = trim($line);
        if ($trimmed === '' || str_starts_with($trimmed, '#')) {
            continue;
        }
        $pos = strpos($trimmed, '=');
        if ($pos === false) {
            continue;
        }
        $key = trim(substr($trimmed, 0, $pos));
        $value = trim(substr($trimmed, $pos + 1));
        if ($key === '') {
            continue;
        }
        if (strlen($value) >= 2 && (
            ($value[0] === '"' && $value[strlen($value) - 1] === '"') ||
            ($value[0] === "'" && $value[strlen($value) - 1] === "'")
        )) {
            $value = substr($value, 1, -1);
        }
        $values[$key] = $value;
    }
    return $values;
}

function resend_env_value(string $key, string $default = ''): string
{
    $env = getenv($key);
    if ($env !== false && trim($env) !== '') {
        return trim($env);
    }
    if (isset($_ENV[$key]) && is_string($_ENV[$key]) && trim($_ENV[$key]) !== '') {
        return trim($_ENV[$key]);
    }

    static $dotenv = null;
    if ($dotenv === null) {
        $root = dirname(__DIR__);
        $dotenv = array_merge(
            load_dotenv_values($root . '/.env'),
            load_dotenv_values($root . '/.env.local')
        );
    }
    if (isset($dotenv[$key]) && trim($dotenv[$key]) !== '') {
        return trim($dotenv[$key]);
    }
    return $default;
}

function resend_config(): array
{
    return [
        'api_key' => resend_env_value('RESEND_API_KEY'),
        'from' => resend_env_value('RESEND_FROM_EMAIL', 'EduTrack Atlas <onboarding@resend.dev>'),
        'api_url' => resend_env_value('RESEND_API_URL', 'https://api.resend.com/emails'),
    ];
}

function build_otp_email_payload(string $toEmail, string $otpCode, string $purpose, string $from): array
{
    $isPasswordReset = $purpose === 'password_reset';
    $subject = $isPasswordReset
        ? 'EduTrack Verification Code — Password Reset'
        : 'EduTrack Verification Code — Freshman Application';

    $intro = $isPasswordReset
        ? 'Use the verification code below to reset your EduTrack Atlas password.'
        : 'Use the verification code below to verify your contact email address for your EduTrack Atlas freshman application.';

    $text = implode("\n", [
        'EduTrack Verification Code',
        '',
        $intro,
        '',
        'Your verification code is:',
        '',
        $otpCode,
        '',
        'This code expires in 5 minutes.',
        '',
        'If you did not initiate this request, please ignore this email.',
    ]);

    $safeCode = htmlspecialchars($otpCode, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    $safeIntro = htmlspecialchars($intro, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');

    $html = <<<HTML
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>EduTrack Verification Code</title>
</head>
<body style="margin:0;padding:24px;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
    <tr>
      <td style="background:#0f172a;padding:24px 28px;color:#ffffff;">
        <p style="margin:0;font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#93c5fd;font-weight:700;">EduTrack Atlas</p>
        <h1 style="margin:8px 0 0;font-size:20px;line-height:1.3;font-weight:700;">EduTrack Verification Code</h1>
      </td>
    </tr>
    <tr>
      <td style="padding:28px;">
        <p style="margin:0 0 18px;font-size:15px;line-height:1.6;color:#334155;">{$safeIntro}</p>
        <p style="margin:0 0 10px;font-size:13px;font-weight:600;color:#475569;">Your verification code is:</p>
        <div style="margin:0 0 20px;padding:16px 20px;background:#f1f5f9;border:1px solid #cbd5e1;border-radius:12px;text-align:center;">
          <span style="font-size:32px;font-weight:800;letter-spacing:0.28em;color:#0f172a;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;">{$safeCode}</span>
        </div>
        <p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#334155;"><strong>Expiration Notice:</strong> This code expires in 5 minutes and can only be used once.</p>
        <p style="margin:0;font-size:13px;line-height:1.6;color:#64748b;">If you did not initiate this request, please ignore this email.</p>
      </td>
    </tr>
  </table>
</body>
</html>
HTML;

    return [
        'from' => $from,
        'to' => [$toEmail],
        'subject' => $subject,
        'text' => $text,
        'html' => $html,
    ];
}

/**
 * Send an OTP email through the Resend Email API.
 *
 * @param callable|null $transport Optional test transport: fn(string $url, array $headers, array $payload): array{status:int, body:string}
 */
function send_otp_email(string $toEmail, string $otpCode, string $purpose, ?callable $transport = null): array
{
    $config = resend_config();
    $payload = build_otp_email_payload($toEmail, $otpCode, $purpose, $config['from']);

    if ($transport !== null) {
        $result = $transport($config['api_url'], [
            'Authorization: Bearer ' . ($config['api_key'] ?: 'test'),
            'Content-Type: application/json',
        ], $payload);
        $status = (int)($result['status'] ?? 0);
        if ($status < 200 || $status >= 300) {
            throw new RequestFailure(503, 'Unable to send the verification email right now. Please try again later.');
        }
        return ['status' => $status, 'body' => $result['body'] ?? ''];
    }

    if ($config['api_key'] === '') {
        error_log('[edutrack-otp] RESEND_API_KEY is not configured.');
        throw new RequestFailure(503, 'Email verification is not configured on this server. Please contact the administrator.');
    }

    if (!function_exists('curl_init')) {
        error_log('[edutrack-otp] PHP cURL extension is required for Resend API.');
        throw new RequestFailure(503, 'Email delivery is temporarily unavailable.');
    }

    $encoded = json_encode($payload, JSON_THROW_ON_ERROR);
    $ch = curl_init($config['api_url']);
    if ($ch === false) {
        throw new RequestFailure(503, 'Email delivery is temporarily unavailable.');
    }

    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => $encoded,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 15,
        CURLOPT_CONNECTTIMEOUT => 8,
        CURLOPT_HTTPHEADER => [
            'Authorization: Bearer ' . $config['api_key'],
            'Content-Type: application/json',
            'User-Agent: EduTrack-Atlas/1.0',
        ],
    ]);

    $responseBody = curl_exec($ch);
    $curlError = curl_error($ch);
    $statusCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    if ($responseBody === false || $curlError !== '') {
        error_log('[edutrack-otp] Resend cURL error: ' . $curlError);
        throw new RequestFailure(503, 'Unable to send the verification email right now. Please try again later.');
    }

    if ($statusCode < 200 || $statusCode >= 300) {
        error_log('[edutrack-otp] Resend API HTTP ' . $statusCode . ': ' . $responseBody);
        throw new RequestFailure(503, 'Unable to send the verification email right now. Please try again later.');
    }

    return ['status' => $statusCode, 'body' => (string)$responseBody];
}

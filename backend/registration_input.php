<?php
declare(strict_types=1);

require_once __DIR__ . '/http.php';

function registration_config(): array
{
    static $configuration = null;
    return $configuration ??= json_decode(
        file_get_contents(__DIR__ . '/../config/registration.json'),
        true,
        flags: JSON_THROW_ON_ERROR,
    );
}

function validated_registration(): array
{
    $payload = $_POST['registration_data'] ?? null;
    if (!is_string($payload) || strlen($payload) > 40000) {
        throw new RequestFailure(422, 'Complete the freshman application form.');
    }
    $input = json_decode($payload, true);
    if (!is_array($input)) {
        throw new RequestFailure(422, 'The application details are invalid.');
    }

    $data = [];
    foreach ([...registration_config()['groups'], ['fields' => registration_config()['programChoices']]] as $group) {
        foreach ($group['fields'] as $field) {
            $key = $field['key'];
            $value = validated_registration_value($field, $input[$key] ?? '');
            if ($value !== '') {
                $data[$key] = $value;
            }
        }
    }
    validate_registration_name($data);
    validate_shs_strand($data);
    if ($data['shs_strand'] !== 'Other') {
        unset($data['shs_strand_other']);
    }
    return $data;
}

function validate_shs_strand(array $values): void
{
    if (($values['shs_strand'] ?? '') === 'Other' && empty($values['shs_strand_other'])) {
        throw new RequestFailure(422, 'Specify your Senior High School strand.');
    }
}

function validated_registration_value(array $field, mixed $raw): string
{
    if (!is_string($raw)) {
        throw new RequestFailure(422, "Enter a valid value for {$field['label']}.");
    }
    $value = trim($raw);
    $key = $field['key'];
    $label = $field['label'];
    if ($value === '') {
        if ($field['required'] ?? true) {
            throw new RequestFailure(422, "Enter {$label}.");
        }
        return '';
    }
    if (!mb_check_encoding($value, 'UTF-8') || str_contains($value, "\0") ||
        mb_strlen($value, 'UTF-8') > ($field['maxLength'] ?? 300)) {
        throw new RequestFailure(422, "Check the length and characters in {$label}.");
    }
    if (isset($field['options']) && !in_array($value, $field['options'], true)) {
        throw new RequestFailure(422, "Choose a valid value for {$label}.");
    }
    $type = $field['type'] ?? 'text';
    $valid = match ($type) {
        'name' => preg_match('/^[\p{L}\p{M} .\x27’\-]+$/uD', $value),
        'alpha' => preg_match('/^[\p{L}\p{M} ,.\x27’\-\/()&]+$/uD', $value),
        'alpha_textarea' => preg_match('/^[\p{L}\p{M}\s,.\x27’\-\/()&]+$/uD', $value),
        'tel' => preg_match('/^\d{11}$/D', $value),
        'numeric' => preg_match('/^\d{1,3}$/D', $value) && (int)$value > 0,
        'decimal' => preg_match('/^\d{1,3}(?:\.\d)?$/D', $value),
        'year' => preg_match('/^\d{4}$/D', $value),
        'email' => filter_var($value, FILTER_VALIDATE_EMAIL),
        'date' => valid_birth_date($value, $field['min']),
        default => true,
    };
    if (!$valid) {
        $message = match ($type) {
            'name', 'alpha', 'alpha_textarea' => "Use only alphabetical characters for {$label} (numbers are not allowed).",
            'tel' => "Enter an 11-digit numeric phone number for {$label}.",
            'numeric' => "Use only numerical characters for {$label}.",
            'year' => "Enter a 4-digit numeric year for {$label}.",
            default => "Enter a valid value for {$label}.",
        };
        throw new RequestFailure(422, $message);
    }
    return $key === 'email' ? strtolower($value) : $value;
}

function registration_full_name(array $values): string
{
    return implode(' ', array_filter([
        $values['first_name'] ?? '', $values['middle_name'] ?? '', $values['last_name'] ?? '', $values['name_suffix'] ?? '',
    ]));
}

function validate_registration_name(array $values): void
{
    if (mb_strlen(registration_full_name($values), 'UTF-8') > 160) {
        throw new RequestFailure(422, 'The full name must be 160 characters or fewer.');
    }
}

function valid_birth_date(string $date, string $minimum): bool
{
    $zone = new DateTimeZone('Asia/Taipei');
    $day = DateTimeImmutable::createFromFormat('!Y-m-d', $date, $zone);
    return $day !== false && $day->format('Y-m-d') === $date &&
        $date >= $minimum && $day <= new DateTimeImmutable('today', $zone);
}

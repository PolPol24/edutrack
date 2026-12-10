<?php
declare(strict_types=1);
require_once __DIR__ . '/notifications.php';

require_once __DIR__ . '/registrations.php';

function profile_edit_fields(): array
{
    $fields = [];
    foreach (registration_config()['groups'] as $group) {
        foreach ($group['fields'] as $field) {
            if ($field['key'] !== 'program_id') {
                $fields[$field['key']] = $field;
            }
        }
    }
    return $fields + [
        'high_school' => ['key' => 'high_school', 'label' => 'High school'],
        'high_school_year_graduated' => ['key' => 'high_school_year_graduated', 'label' => 'High school graduation year', 'type' => 'year'],
    ];
}

function approved_profile_for_edit(PDO $pdo, int $studentId): array
{
    $query = $pdo->prepare("SELECT * FROM student_applications WHERE created_user_id = ? AND request_status = 'approved' FOR UPDATE");
    $query->execute([$studentId]);
    $application = $query->fetch();
    if (!$application) {
        throw new RequestFailure(404, 'No approved profile was found.');
    }
    return $application;
}

function profile_edit_values(array $application): array
{
    $details = json_decode($application['application_details'], true, flags: JSON_THROW_ON_ERROR);
    return array_intersect_key(array_replace($details, $application), profile_edit_fields());
}

function submit_profile_edit(PDO $pdo, int $studentId, mixed $proposed): int
{
    $fields = profile_edit_fields();
    if (!is_array($proposed) || count($proposed) > count($fields)) {
        throw new RequestFailure(422, 'Choose fields to edit.');
    }
    $pdo->beginTransaction();
    $application = approved_profile_for_edit($pdo, $studentId);
    $values = profile_edit_values($application);
    $changes = [];
    foreach ($proposed as $key => $raw) {
        if (!isset($fields[$key])) {
            throw new RequestFailure(422, 'One of the selected fields cannot be edited here.');
        }
        $value = validated_registration_value($fields[$key], $raw);
        $previous = $values[$key] ?? '';
        if ($value !== $previous) {
            $changes[] = ['field' => $key, 'before' => $previous, 'after' => $value];
            $values[$key] = $value;
        }
    }
    if (!$changes) {
        throw new RequestFailure(422, 'Change at least one field before submitting.');
    }
    validate_registration_name($values);
    validate_shs_strand($values);
    if (in_array('email', array_column($changes, 'field'), true)) {
        require_available_contact_email($pdo, $values['email'], $studentId);
    }

    $insert = $pdo->prepare('INSERT INTO profile_edit_requests (application_id, changes) VALUES (?, ?)');
    try {
        $insert->execute([$application['request_id'], json_encode($changes, JSON_THROW_ON_ERROR)]);
    } catch (PDOException $error) {
        if ((int)($error->errorInfo[1] ?? 0) === 1062) {
            throw new RequestFailure(409, 'You already have a pending edit request.');
        }
        throw $error;
    }
    $id = (int)$pdo->lastInsertId();
    $pdo->commit();
    return $id;
}

function ensure_profile_edit_rejection_column(PDO $pdo): void
{
    static $checked = false;
    if ($checked) {
        return;
    }
    $column = $pdo->query("SHOW COLUMNS FROM profile_edit_requests LIKE 'rejection_reason'")->fetch();
    if (!$column) {
        $pdo->exec('ALTER TABLE profile_edit_requests ADD COLUMN rejection_reason VARCHAR(500) NULL AFTER status');
    }
    $checked = true;
}

function profile_edit_requests(PDO $pdo, string $status, ?int $studentId, int $before): array
{
    ensure_profile_edit_rejection_column($pdo);
    $filters = [];
    $params = [];
    if ($studentId !== null) {
        $filters[] = 'a.created_user_id = ?';
        $params[] = $studentId;
    }
    if ($status !== 'all') {
        $filters[] = 'r.status = ?';
        $params[] = $status;
    }
    if ($before > 0) {
        $filters[] = 'r.edit_request_id < ?';
        $params[] = $before;
    }
    $where = $filters ? ' WHERE ' . implode(' AND ', $filters) : '';
    $query = $pdo->prepare(
        "SELECT r.edit_request_id, r.changes, r.status, r.rejection_reason, r.created_at, u.full_name, u.student_number
         FROM profile_edit_requests r
         JOIN student_applications a ON a.request_id = r.application_id
         JOIN users u ON u.user_id = a.created_user_id"
        . $where . " ORDER BY r.edit_request_id DESC LIMIT 26"
    );
    $query->execute($params);
    $rows = $query->fetchAll();
    $hasMore = count($rows) > 25;
    if ($hasMore) {
        array_pop($rows);
    }
    foreach ($rows as &$row) {
        $row['changes'] = json_decode($row['changes'], true, flags: JSON_THROW_ON_ERROR);
    }
    unset($row);
    return ['requests' => $rows, 'hasMore' => $hasMore];
}

function apply_profile_edit(PDO $pdo, array $application, array $changes): void
{
    $studentId = (int)$application['created_user_id'];
    $values = profile_edit_values($application);
    foreach ($changes as $change) {
        $key = $change['field'];
        if (($values[$key] ?? '') !== $change['before']) {
            throw new RequestFailure(409, 'This profile changed after the request was submitted. Reject this request so the student can submit a new one.');
        }
        if ($change['after'] === '') {
            unset($values[$key]);
        } else {
            $values[$key] = $change['after'];
        }
        if ($key === 'email') {
            require_available_contact_email($pdo, $change['after'], $studentId);
        }
    }
    validate_registration_name($values);
    validate_shs_strand($values);
    $details = json_decode($application['application_details'], true, flags: JSON_THROW_ON_ERROR);
    // Retain older profile data outside the current form.
    $values = $values + ['program_id' => $application['program_id']] + array_diff_key($details, profile_edit_fields());
    $record = registration_record_from_values($values);
    $update = $pdo->prepare(
        'UPDATE student_applications SET first_name = :first_name, last_name = :last_name,
            date_of_birth = :date_of_birth, email = :email, phone = :phone, application_details = :application_details
         WHERE request_id = :request_id'
    );
    unset($record['program_id']);
    try {
        $update->execute($record + ['request_id' => $application['request_id']]);
    } catch (PDOException $error) {
        if ((int)($error->errorInfo[1] ?? 0) === 1062) {
            throw new RequestFailure(409, 'Another application already uses the proposed contact email.');
        }
        throw $error;
    }
    $name = $pdo->prepare('UPDATE users SET full_name = ? WHERE user_id = ?');
    $name->execute([registration_name($record), $studentId]);
}

function review_profile_edit(PDO $pdo, int $id, string $status, int $reviewerId, string $rejectionReason = ''): void
{
    $reason = null;
    if ($status === 'rejected') {
        $trimmed = trim($rejectionReason);
        if ($trimmed === '') {
            throw new RequestFailure(422, 'Enter a reason for rejecting this profile edit request.');
        }
        if (!mb_check_encoding($trimmed, 'UTF-8') || str_contains($trimmed, "\0") || mb_strlen($trimmed, 'UTF-8') > 500) {
            throw new RequestFailure(422, 'Rejection reason must be 500 characters or fewer.');
        }
        $reason = $trimmed;
    }

    ensure_profile_edit_rejection_column($pdo);
    $pdo->beginTransaction();
    $lookup = $pdo->prepare(
        'SELECT a.created_user_id FROM profile_edit_requests r
         JOIN student_applications a ON a.request_id = r.application_id WHERE r.edit_request_id = ?'
    );
    $lookup->execute([$id]);
    $studentId = $lookup->fetchColumn();
    if (!$studentId) {
        throw new RequestFailure(404, 'This edit request is unavailable.');
    }
    // Lock the application before the request, in the same order as submission.
    $application = approved_profile_for_edit($pdo, (int)$studentId);
    $query = $pdo->prepare('SELECT changes, status FROM profile_edit_requests WHERE edit_request_id = ? FOR UPDATE');
    $query->execute([$id]);
    $request = $query->fetch();
    if (!$request || $request['status'] !== 'pending') {
        throw new RequestFailure(409, 'This edit request has already been reviewed.');
    }
    if ($status === 'granted') {
        apply_profile_edit($pdo, $application, json_decode($request['changes'], true, flags: JSON_THROW_ON_ERROR));
    }
    $update = $pdo->prepare(
        'UPDATE profile_edit_requests SET status = ?, rejection_reason = ?, reviewed_at = NOW(), reviewed_by_user_id = ? WHERE edit_request_id = ?'
    );
    $update->execute([$status, $reason, $reviewerId, $id]);
    $reviewerQuery = $pdo->prepare('SELECT full_name FROM users WHERE user_id = ?');
    $reviewerQuery->execute([$reviewerId]);
    $reviewerName = trim((string)($reviewerQuery->fetchColumn() ?: ''));
    $byRegistrar = $reviewerName !== '' ? " by Registrar {$reviewerName}" : '';
    if ($status === 'granted') {
        create_student_notification(
            $pdo,
            (int)$studentId,
            'profile_edit_granted:' . $id,
            'Profile edit request granted',
            "Your requested information changes have been granted{$byRegistrar} and applied to your student profile."
        );
    } elseif ($status === 'rejected') {
        create_student_notification(
            $pdo,
            (int)$studentId,
            'profile_edit_rejected:' . $id,
            'Profile edit request rejected',
            "Your requested information changes were rejected{$byRegistrar}. Reason: {$reason}"
        );
    }
    $pdo->commit();
}

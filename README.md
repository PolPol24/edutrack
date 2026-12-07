# EduTrack Atlas

This branch starts with sign-in, sign-out, and server-side access checks for the Student, Registrar, and Administrator portals. The original application is available on `main`, including snapshot `aa144bb`.

**Atlas** is the shorthand for the rebuild on `codex/edutrack-rebuild`. Its sign-in layout, portal navigation, and dashboard styles follow the original EduTrack design.

## Run locally

Run these commands from this checkout with XAMPP MariaDB running on port 3306.

1. Run `npm ci` to install the frontend dependencies.
2. Run `C:\xampp\php\php.exe backend/setup_test.php` to apply the Atlas schema, including registration tables and demo programs, and seed three demo accounts. Rerunning setup preserves existing records in the Atlas test schema.
3. In one terminal, run `C:\xampp\php\php.exe -d post_max_size=45M -d upload_max_filesize=10M -d upload_tmp_dir= -d display_errors=Off -d display_startup_errors=Off -S 127.0.0.1:8085 -t backend/public`.
4. In another terminal, run `npm run dev`. Open [EduTrack local preview](http://127.0.0.1:3002).

For a production preview, run `npm start` from this Atlas checkout. Its `prestart` script builds the current source into `.next` before starting port 3002, so restarting cannot restore an older enrollment interface. Atlas uses `.next` for both building and serving; the former `.next-validation` folder is not a deployment target. Keep the PHP server on port 8085 running as well.

The rebuild database connection uses local XAMPP defaults. Set `EDUTRACK_REBUILD_DB_PORT`, `EDUTRACK_REBUILD_DB_USER`, or `EDUTRACK_REBUILD_DB_PASSWORD` in the environment if your MariaDB settings differ. Both the setup command and the PHP API target the rebuild schema.

### Demo accounts

Each fictional account uses the password `password` in the local Atlas test database. Setup upgrades the old demo sign-ins in place.

| Portal | Email |
| --- | --- |
| Student | `student@edutrack.edu` |
| Registrar | `registrar@edutrack.edu` |
| Administrator | `admin@edutrack.edu` |

### Freshman registration

1. Open [Freshman application](http://127.0.0.1:3002/register) and submit fictional details, a sign-in password, and five sample files. The fee receipt is a test screenshot.
2. Sign in with the generated EduTrack email shown after submission and the password from the application. The student dashboard shows its status while a decision is pending.
3. Sign in as the registrar and open [Enrollment → Admission](http://127.0.0.1:3002/registrar/enrollment/admission). Approval assigns a student number and unlocks the rest of the student portal. Sending an application for revision requires one or more reasons.
4. The applicant sees those reasons on their dashboard and can edit and resubmit the same application. Any file they leave in place stays attached.
5. Open [Profile](http://127.0.0.1:3002/student/profile) after approval to review the application, download submitted files, or print and save a PDF.

Atlas generates a login address from the initials of each given name, the first middle initial, and the surname. Jefferson Michael Riosa Tan becomes `jmrtan@edutrack.edu`. When a student record already has those name initials (J.M.R.T.), Atlas uses the first two letters of the applicant’s first given name, giving `jemrtan@edutrack.edu`. If the selected address is already in use, Atlas adds a number starting at 2. The contact email on the application is stored separately. Issued login addresses stay the same through revisions and approval. For applications submitted before sign-in was added, approval or a request for revision can issue temporary credentials for the registrar to hand over. Atlas stores registration uploads in `backend/.application-uploads`. Email delivery and face enrollment are outside this phase.

### Curriculum auto-enrollment (Atlas, port 3002)

Courses have shared `lecture_hours` and `laboratory_hours` contact-hour columns, independent of credits and program mappings. The database generates `course_type`: `lecture_only` when lab hours are zero, otherwise `lecture_lab`. Admins edit hours in Courses; the registrar course catalog shows the same values. Apply this to an existing Atlas installation with `C:\xampp\php\php.exe backend/setup_course_hours.php`; regular enrollment setup also includes the migration. Setup initializes unconfigured courses and preserves subsequent manual changes.

Automatically prepared and manually created offerings inherit the shared hours through `course_offerings.course_id`. Offering management displays those hours and the derived type. Schedule reads and publication validation use these same course values, converting to whole minutes with `ROUND(hours * 60)`, rather than the older per-program checklist minute columns. Existing offerings reflect course-hour edits without regeneration; no per-section copy of the hours is maintained. Scheduling still requires complete weekly sessions, with no lab sessions permitted when the course has zero lab hours. Course-hour changes do not move existing class meetings automatically.

`database/extract_course_hours.py <source-directory>` reproduces `config/course_contact_hours.json` from the two original checklists, checking their file hashes and existing curriculum row mappings. The common value uses the source row with the greatest LAB hours, then greatest LEC hours for ties, preserving a real source pair rather than combining two rows. This resolves DCIT 23 to 1 LEC / 6 LAB, ITEC 50 and ITEC 80/85 to 2 LEC / 3 LAB for both programs. Blank contact-hour cells and the source's -1 orientation placeholder become zero; another source's positive values take precedence. COSC 199, ITEC 199, ITEC 200A, and ITEC 200B have both hour columns blank and initialize to 0/0, hence pure lecture under the requested zero-lab rule; the source does not establish their actual contact durations. Practicum title hours are not interpreted as weekly lecture/lab time. Provenance and original values remain in the JSON extract. There are 36 lab courses and 40 pure-lecture courses across the 76 shared catalog identities.

Apply `C:\xampp\php\php.exe backend/setup_enrollment.php` from this checkout to an existing Atlas database. Fresh setup also runs it. It targets **edutrack_rebuild_test** only; it does not alter the original EduTrack database or branch. Rerunning it preserves current courses, prerequisite rules, outcomes, offerings, and confirmations.

1. Administrator: set the academic year and semester in **Configuration**, including midyear when applicable. Set **Course enrollment status** to Open. Admission has a separate switch.
2. Registrar: assign an approved student to the matching program/year section in **Sections**.
3. Registrar: open **Enrollment → Course**, then **Prepare section offerings**. This creates the active semester's checklist offerings for existing sections. Manage capacity/status or add earlier-year offerings for retakes. Blank capacity means unlimited seats.
4. Registrar: record verified prior outcomes under **Past academic results**. These are pass/fail/incomplete outcomes, not numerical grades. Updates are audited. Current/future terms cannot satisfy prerequisites.
5. Student: open [Enrollment](http://127.0.0.1:3002/student/enrollment). The page generates the default curriculum, eligible retakes, blocked subjects with reasons, completed exclusions, and credit total. Confirm all eligible subjects once. There is no individual subject selection.

All prerequisites use Atlas's existing program-specific tables, including for ordinary current-year courses. A prior valid pass excludes a subject and satisfies its dependents; a late-entered older failure does not reverse that pass. A retake requires an open offering in the active term and may use another teaching section in the same program without changing the student's home section. Incomplete results require registrar resolution.

Previewing reserves no seats. Confirmation locks the enrollment configuration, student/section, curriculum/rules, and offerings; rechecks academic evidence, capacity, term, and the open/closed switch; and saves the full eligible selection and audit event in one transaction. Previews expire after 15 minutes. Changed previews require review again. A unique student/term submission, unique student/term/course records, and idempotency keys prevent duplicate enrollment, including response-loss retries. Closing enrollment blocks new previews and confirmations while existing receipts remain readable. Current-term section reassignment is blocked after confirmation.

Checklist provenance is in `config/checklists.json` (57 BSCS and 52 BSIT rows, file SHA-256 and source rows). `database/extract_checklists.py <source-directory>` reproduces those curriculum-only extracts with openpyxl; student names and grade cells are excluded. `config/enrollment_catalog.json` supplies missing catalog records on fresh installs from the already resolved Atlas catalog; it never overwrites existing catalog assignments or rules.

The source files have inconsistent printed codes/totals. The import retains their display codes/titles while mapping FITT to PATHFIT, GED 03 to GNED 03, and the BSIT Filipino/gender codes to the existing Atlas course identities (`GNED 10 → GNED 11`, `GNED 11 → GNED 12`, `GNED 12 → GNED 10`). Effective credits come from the current Atlas catalog: orientation is 0 and BSCS ITEC 85 is 3 despite its blank checklist credit cell. Do not calculate credits from contact hours or printed subtotals. Existing registrar-managed prerequisite rules are authoritative and are not replaced by workbook text.

Percentage requirements default to distinct prior **attempted** curriculum credits because the source says “units taken”; the registrar can select **passed** credits under the approved institutional policy. Each course counts once, excludes the active/future terms, and contributes its catalog credits. No fixed 21-credit readiness requirement is imposed. Atlas does not yet have class-meeting schedules or an institutional overload policy; timetable conflict and overload enforcement require those inputs before being enabled. Confirmed receipts are immutable through this workflow; staff amendments are a separate future feature.

Verification:

```powershell
C:\xampp\php\php.exe backend/tests/enrollment_test.php
C:\xampp\php\php.exe backend/tests/course_contact_hours_test.php
C:\xampp\php\php.exe backend/tests/offering_hours_test.php
python backend/tests/enrollment_http_test.py
npm run lint
```

The PHP suite rolls back all fixture records/settings. The HTTP suite uses temporary students/section/offerings, tests simultaneous duplicate confirmation and competition for the last seat on port 3002, then removes its fixtures. It requires configured, open Atlas enrollment and both local servers running.

### Attendance navigation (port 3002)

The running Atlas worktree has its own navigation and backend. Attendance tabs
are integrated here: Students have My Schedule. Registrar has Class Schedules
and Attendance. Admin has Class Schedules, Attendance, and Rooms. Kiosk
Management is a tab inside Admin Configuration. The kiosk client launch button
appears only beside Dark Mode on the login page. Mobile users open More for the
complete portal tab list. Applicant-only
accounts retain the existing admission access restrictions.

Apply `php backend/setup_attendance.php` to create the attendance structures and
load contact hours by the existing checklist source rows. It preserves current
enrollments and program-specific catalog mappings. Admins add rooms, identify
laboratories, and publish complete offering schedules. No artificial schedules
or room assignments are created during setup. Personal schedules and attendance
derive from approved course offerings in the configured academic period.

The module uses the existing Atlas session and `/api/attendance` proxy to
`backend/public/attendance.php`. Student and registrar room/schedule views are
read-only; mutation checks remain server-side. Configure a private
`backend/attendance_local_config.php` from its example, or use
`EDUTRACK_KIOSK_SECRET_HASH`, `EDUTRACK_COMPREFACE_URL`, and
`EDUTRACK_COMPREFACE_API_KEY`. No default kiosk key is provided. The CompreFace
recognition service stays on localhost. The scanner and configuration APIs
verify device credentials and/or the secret key before returning access.

### University room directory

Run `php backend/seed_rooms.php` to apply the supplied December 8 room list.
It creates 57 rooms: 50 lecture rooms and 7 laboratories. The eight split
numbers use A/B suffixes, with no unsuffixed parent room. Laboratory names
are stored separately from the room number so schedule/kiosk references keep
the canonical room code. Existing assignments to an unsplit parent prevent
that seed operation until the A/B assignment is resolved.

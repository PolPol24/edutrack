"""Exercise the running Atlas API with isolated, temporary student records."""
import concurrent.futures
import http.cookiejar
import json
import os
from pathlib import Path
import ssl
import subprocess
import urllib.error
import urllib.request
import uuid

root = Path(__file__).resolve().parents[2]
php = os.environ.get("ATLAS_PHP", "C:/xampp/php/php.exe")
base = os.environ.get("ATLAS_TEST_URL", "https://127.0.0.1:3001")
https_handler = urllib.request.HTTPSHandler(context=ssl._create_unverified_context())


def database(code):
    result = subprocess.run([php], input="<?php\nrequire 'backend/database.php';\n" + code,
                            text=True, cwd=root, capture_output=True, check=True)
    return json.loads(result.stdout)


def request(opener, path, body=None, method=None):
    data = None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(base + path, data=data, method=method,
                                 headers={"Content-Type": "application/json"} if data else {})
    try:
        with opener.open(req, timeout=90) as response:
            return response.status, json.load(response)
    except urllib.error.HTTPError as error:
        return error.code, json.load(error)


fixture = None
clients = []
checks = 0
staffing_tag = "HTTP " + uuid.uuid4().hex[:12].upper()
staff_course_id = None


def verify(condition, label):
    global checks
    if not condition:
        raise AssertionError(label)
    checks += 1
    print("PASS " + label)


try:
    fixture = database(r"""
$p=rebuild_database(); $p->beginTransaction();
try {
 $settings=$p->query('SELECT * FROM academic_settings WHERE settings_id=1 FOR UPDATE')->fetch();
 if ($settings['course_enrollment_status']!=='ongoing') throw new RuntimeException('Open Atlas course enrollment before running this HTTP test.');
 $q=$p->prepare('SELECT term_id FROM academic_terms WHERE academic_year_start=? AND semester=?'); $q->execute([$settings['academic_year_start'],$settings['semester']]); $term=$q->fetchColumn();
 if (!$term) throw new RuntimeException('Configure the Atlas academic term first.');
 $q=$p->prepare("SELECT MIN(cc.year_level) FROM checklist_courses cc JOIN reference_checklists rc USING(checklist_id) WHERE rc.program_id='CS-02' AND cc.semester=?"); $q->execute([$settings['semester']]); $year=$q->fetchColumn();
 $letters=$p->prepare("SELECT section_letter FROM sections WHERE program_id='CS-02' AND year_level=?"); $letters->execute([$year]); $used=$letters->fetchAll(PDO::FETCH_COLUMN);
 $letter=null; foreach (range('Z','A') as $candidate) if (!in_array($candidate,$used,true)) { $letter=$candidate; break; }
 if (!$letter) throw new RuntimeException('No unused test section letter.');
 $p->prepare("INSERT INTO sections(program_id,year_level,section_letter) VALUES ('CS-02',?,?)")->execute([$year,$letter]); $section=(int)$p->lastInsertId();
 $deleteLetter=null; foreach (range('Z','A') as $candidate) if ($candidate!==$letter && !in_array($candidate,$used,true)) { $deleteLetter=$candidate; break; }
 if (!$deleteLetter) throw new RuntimeException('No unused deletion test section letter.');
 $p->prepare("INSERT INTO sections(program_id,year_level,section_letter) VALUES ('CS-02',?,?)")->execute([$year,$deleteLetter]); $deleteSection=(int)$p->lastInsertId();
 $p->prepare("INSERT INTO course_offerings(course_id,section_id,term_id,max_slots) SELECT cc.course_id,?,?,1 FROM checklist_courses cc JOIN reference_checklists rc USING(checklist_id) WHERE rc.program_id='CS-02' AND cc.year_level=? AND cc.semester=?")->execute([$section,$term,$year,$settings['semester']]);
 $users=[]; $password=bin2hex(random_bytes(16));
 for ($i=0;$i<2;$i++) {
  $email=bin2hex(random_bytes(12)).'@example.invalid';
  $p->prepare("INSERT INTO users(full_name,email,password_hash,role,student_number,program_id,year_level) VALUES ('Atlas HTTP test',?,?,'student',?,'CS-02',?)")->execute([$email,password_hash($password,PASSWORD_DEFAULT),(string)random_int(900000000,999999999),$year]);
  $id=(int)$p->lastInsertId(); $p->prepare('INSERT INTO student_sections(student_user_id,section_id) VALUES (?,?)')->execute([$id,$section]); $users[]=['id'=>$id,'email'=>$email];
 }
 $email=bin2hex(random_bytes(12)).'@example.invalid';
 $p->prepare("INSERT INTO users(full_name,email,password_hash,role) VALUES ('Atlas staff HTTP test',?,?,'registrar')")->execute([$email,password_hash($password,PASSWORD_DEFAULT)]);
 $registrar=['id'=>(int)$p->lastInsertId(),'email'=>$email];
 $email=bin2hex(random_bytes(12)).'@example.invalid';
 $p->prepare("INSERT INTO users(full_name,email,password_hash,role) VALUES ('Atlas admin HTTP test',?,?,'admin')")->execute([$email,password_hash($password,PASSWORD_DEFAULT)]);
 $admin=['id'=>(int)$p->lastInsertId(),'email'=>$email];
 $q=$p->prepare('SELECT course_id FROM course_offerings WHERE section_id=? ORDER BY course_id LIMIT 1'); $q->execute([$section]); $course=(int)$q->fetchColumn();
 $p->prepare('INSERT INTO course_offerings(course_id,section_id,term_id) VALUES (?,?,?)')->execute([$course,$deleteSection,$term]);
 $p->commit(); echo json_encode(['section'=>$section,'delete_section'=>$deleteSection,'users'=>$users,'password'=>$password,'registrar'=>$registrar,'admin'=>$admin,'course'=>$course]);
} catch (Throwable $e) { $p->rollBack(); throw $e; }
""")
    anonymous = urllib.request.build_opener(https_handler)
    verify(request(anonymous, "/api/enrollment")[0] == 401, "anonymous enrollment access is rejected")
    registrar = urllib.request.build_opener(https_handler, urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    clients.append(registrar)
    verify(request(registrar, "/api/session", {"email": fixture["registrar"]["email"], "password": fixture["password"]})[0] == 200,
           "temporary registrar can sign in")
    status, management = request(registrar, "/api/enrollment-management")
    verify(status == 200 and management["checklists"] and management["offerings"], "registrar management loads checklists and current offerings")
    verify(request(registrar, "/api/enrollment-management", {"action": "offering", "section_id": fixture["section"],
                   "course_id": fixture["course"], "max_slots": 1, "offering_status": "open"})[0] == 200,
           "registrar can manage the temporary teaching offering")
    verify(request(registrar, "/api/enrollment-management", {"action": "result"})[0] == 422,
           "registrar result input is validated")
    with registrar.open(base + "/registrar/enrollment/course", timeout=90) as page:
        verify(page.status == 200 and "Course enrollment" in page.read().decode(), "the Atlas registrar enrollment route renders")
    grade_status, grade_roster = request(registrar, "/api/grades")
    verify(grade_status == 200 and grade_roster["grades"].get("1.75") == "passed" and grade_roster["grades"].get("2.75") == "passed",
           "the registrar Grades API serves the requested scale")
    section = next(section for section in grade_roster["sections"] if section["section_id"] == fixture["section"])
    verify(len(section["students"]) == 2 and section["program_code"] == "BSCS", "the program roster includes both students on their section masterlist")
    verify(request(registrar, "/api/grades", {"action": "remove", "enrollment_id": 1})[0] == 403,
           "the registrar cannot remove a submitted grade")
    verify(request(registrar, "/api/grades?view=history")[0] == 403,
           "the registrar cannot access admin grade history management")
    verify(request(registrar, "/api/grades?view=history", {"action": "history_add"})[0] == 403,
           "the registrar cannot write admin grade history")
    with registrar.open(base + "/registrar/grades", timeout=90) as page:
        verify(page.status == 200 and "Submit grades by program and section" in page.read().decode(), "the Atlas registrar Grades route renders")
    request(registrar, "/api/session", method="DELETE")
    clients.remove(registrar)
    for user in fixture["users"]:
        client = urllib.request.build_opener(https_handler, urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
        clients.append(client)
        verify(request(client, "/api/session", {"email": user["email"], "password": fixture["password"]})[0] == 200,
               "temporary student can sign in")
    with clients[0].open(base + "/student/dashboard", timeout=90) as page:
        dashboard = page.read().decode()
        verify(page.status == 200 and 'href="/student/enrollment"' in dashboard,
               "the running Atlas student navigation includes Enrollment")
        verify('href="/student/grades"' in dashboard, "the running Atlas student navigation includes Grades")
    verify(request(clients[0], "/api/grades")[0] == 403, "students cannot load the registrar grade roster")
    verify(request(clients[0], "/api/grades?view=history")[0] == 403, "students cannot access admin grade history")
    student_grade_status, history = request(clients[0], "/api/grades?view=student")
    verify(student_grade_status == 200 and history["results"] == [], "the student's new grade history is private and empty")
    with clients[0].open(base + "/student/grades", timeout=90) as page:
        verify(page.status == 200 and "No course results have been recorded yet" in page.read().decode(), "the Atlas student Grades route renders")
    status, context = request(clients[0], "/api/enrollment")
    verify(status == 200 and context["available"], "live context resolves the configured term and assigned section")
    verify(context["conditional"] is None, "live enrollment reports no pending conditional review before confirmation")
    verify(request(clients[0], "/api/enrollment", {"action": "confirm_conditional", "plan_hash": "0" * 64})[0] == 409,
           "a conditional confirmation requires a reviewed existing enrollment")
    previews = []
    for client in clients:
        status, preview = request(client, "/api/enrollment", {"action": "preview"})
        verify(status == 200 and preview["plan"]["approved"], "live preview generates curriculum subjects")
        previews.append(preview)
    body = {"action": "confirm", "preview_id": previews[0]["preview_id"],
            "plan_hash": previews[0]["plan"]["plan_hash"], "idempotency_key": str(uuid.uuid4())}
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as executor:
        responses = list(executor.map(lambda _: request(clients[0], "/api/enrollment", body), range(2)))
    verify(all(status == 200 for status, _ in responses), "simultaneous duplicate confirmations succeed idempotently")
    receipt = responses[0][1]["receipt"]
    verify(responses[1][1]["receipt"]["submission_id"] == receipt["submission_id"], "duplicate submissions return one receipt")
    second_body = {"action": "confirm", "preview_id": previews[1]["preview_id"],
                   "plan_hash": previews[1]["plan"]["plan_hash"], "idempotency_key": str(uuid.uuid4())}
    verify(request(clients[1], "/api/enrollment", second_body)[0] == 409, "a competing stale preview cannot consume the final seat")
    status, saved = request(clients[0], "/api/enrollment")
    verify(status == 200 and saved["receipt"]["submission_id"] == receipt["submission_id"], "reloading returns the saved confirmation")
    verify(request(clients[0], "/api/enrollment-management")[0] == 403, "student cannot access registrar enrollment controls")
    with clients[0].open(base + "/student/enrollment", timeout=90) as page:
        verify(page.status == 200 and "Enrollment" in page.read().decode(), "the Atlas student enrollment route renders")
    admin = urllib.request.build_opener(https_handler, urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    verify(request(admin, "/api/session", {"email": fixture["admin"]["email"], "password": fixture["password"]})[0] == 200,
           "temporary administrator can sign in")
    try:
        with admin.open(base + "/admin/grade-history", timeout=90) as page:
            verify(page.status == 200 and "Manage students’ grades across academic terms" in page.read().decode(),
                   "the admin grade history page renders")
        with admin.open(base + "/registrar/grades", timeout=90) as page:
            verify(page.status == 200 and "Review and correct submitted grades" in page.read().decode(), "admin can access the shared Grades tab")
        with admin.open(base + "/admin/configuration", timeout=90) as page:
            markup = page.read().decode()
            verify(page.status == 200 and "Confirm advance" in markup, "configuration renders the term confirmation dialog")
            verify("Course enrollment will open, freshman admission will be set to Ongoing, and faculty grade submission will close." in markup,
                   "the confirmation dialog explains the next-term defaults")
        _, current_settings = request(admin, "/api/academic-settings")
        active_term = current_settings["settings"]
        if active_term["semester"] == 3:
            verify(request(admin, "/api/academic-settings", {"academic_year_start": active_term["academic_year_start"] + 1,
                           "semester": 1}, method="PATCH")[0] == 409, "manual midyear changes cannot bypass confirmed promotion")
        instructors = [staffing_tag + " One", staffing_tag + " Two"]
        course_body = {"course_code": staffing_tag, "course_name": "HTTP staffing test",
                       "course_description": "", "credits": 3, "program_ids": ["CS-02"], "instructors": instructors,
                       "lecture_hours": 2, "laboratory_hours": 3}
        status, created = request(admin, "/api/courses", course_body)
        verify(status == 201, "admin can save two instructors on the same course")
        staff_course_id = int(created["course_id"])
        status, catalog = request(admin, "/api/courses")
        enrolled_course = next(course for course in catalog["courses"] if course["course_id"] == staff_course_id)
        verify(status == 200 and set(enrolled_course["instructors"]) == set(instructors), "course catalog returns both instructor names")
        verify(enrolled_course["lecture_hours"] == 2 and enrolled_course["laboratory_hours"] == 3
               and enrolled_course["course_type"] == "lecture_lab", "course API saves contact hours and derives the lab classification")
        status, registrar_catalog = request(registrar, "/api/session", {"email": fixture["registrar"]["email"], "password": fixture["password"]})
        verify(status == 200, "registrar can sign in to inspect shared course hours")
        status, registrar_catalog = request(registrar, "/api/courses?view=registrar")
        registrar_course = next(course for course in registrar_catalog["courses"] if course["course_id"] == staff_course_id)
        verify(status == 200 and registrar_course["lecture_hours"] == 2 and registrar_course["laboratory_hours"] == 3,
               "registrar catalog returns the same shared lecture and lab hours")
        verify(request(admin, "/api/courses", {**course_body, "course_id": staff_course_id, "laboratory_hours": 0}, method="PATCH")[0] == 200,
               "admin can change lab contact hours to zero")
        _, refreshed_catalog = request(admin, "/api/courses")
        changed = next(course for course in refreshed_catalog["courses"] if course["course_id"] == staff_course_id)
        verify(changed["course_type"] == "lecture_only" and changed["laboratory_hours"] == 0 and changed["credits"] == 3,
               "zero lab hours becomes pure lecture without changing credits")
        verify(request(admin, "/api/courses", {**course_body, "course_id": staff_course_id, "laboratory_hours": -1}, method="PATCH")[0] == 422,
               "the API rejects negative lab time")
        legacy_body = {key: value for key, value in course_body.items() if key not in ["lecture_hours", "laboratory_hours"]}
        verify(request(admin, "/api/courses", {**legacy_body, "course_id": staff_course_id}, method="PATCH")[0] == 200,
               "legacy course edits remain compatible without contact-hour fields")
        _, refreshed_catalog = request(admin, "/api/courses")
        changed = next(course for course in refreshed_catalog["courses"] if course["course_id"] == staff_course_id)
        verify(changed["lecture_hours"] == 2 and changed["laboratory_hours"] == 0,
               "omitted contact-hour fields preserve saved values")
        status, _ = request(registrar, "/api/session", {"email": fixture["registrar"]["email"], "password": fixture["password"]})
        verify(status == 200, "registrar can sign back in to prepare the test offering")
        clients.append(registrar)
        verify(request(registrar, "/api/enrollment-management", {"action": "offering", "section_id": fixture["section"],
                       "course_id": staff_course_id, "max_slots": 10, "offering_status": "open"})[0] == 200,
               "a newly prepared offering picks an instructor from the course pool")
        status, catalog = request(registrar, "/api/enrollment-management")
        offering = next(item for item in catalog["offerings"] if item["course_id"] == staff_course_id and item["section_id"] == fixture["section"])
        verify(status == 200 and offering["instructor_name"] in instructors, "the offering list shows the single assigned instructor")
        verify(float(offering["lecture_hours"]) == 2 and float(offering["laboratory_hours"]) == 0
               and offering["course_type"] == "lecture_only", "manual offerings inherit the course's shared lecture and lab hours")
        verify(request(admin, "/api/courses", {**course_body, "course_id": staff_course_id}, method="PATCH")[0] == 200,
               "admin can restore lab hours after preparing an offering")
        status, updated_management = request(registrar, "/api/enrollment-management")
        updated_offering = next(item for item in updated_management["offerings"] if item["offering_id"] == offering["offering_id"])
        verify(status == 200 and float(updated_offering["lecture_hours"]) == 2
               and float(updated_offering["laboratory_hours"]) == 3 and int(updated_offering["laboratory_minutes"]) == 180
               and updated_offering["course_type"] == "lecture_lab",
               "existing offerings reflect shared course-hour changes without regeneration")
        verify(request(admin, "/api/academic-settings", {"action": "advance_term", "expected_year": 0, "expected_semester": 0}, method="PATCH")[0] == 409,
               "the live advance endpoint rejects stale term selections")
        delete_section = int(fixture["delete_section"])
        verify(request(clients[1], "/api/sections", {"section_id": delete_section}, method="DELETE")[0] == 403,
               "students cannot delete sections or their offerings")
        verify(request(registrar, "/api/sections", {"action": "assign", "section_id": delete_section,
                       "student_user_id": fixture["users"][1]["id"]}, method="PATCH")[0] == 200,
               "an unconfirmed student can be assigned to the deletion test section")
        verify(request(registrar, "/api/sections", {"section_id": delete_section}, method="DELETE")[0] == 200,
               "registrar can delete a section with an assigned course offering")
        deletion_state = database(f"""
$p=rebuild_database(); echo json_encode([
 'section'=>(int)$p->query('SELECT COUNT(*) FROM sections WHERE section_id={delete_section}')->fetchColumn(),
 'offerings'=>(int)$p->query('SELECT COUNT(*) FROM course_offerings WHERE section_id={delete_section}')->fetchColumn(),
 'assignments'=>(int)$p->query('SELECT COUNT(*) FROM student_sections WHERE section_id={delete_section}')->fetchColumn(),
 'other_offerings'=>(int)$p->query('SELECT COUNT(*) FROM course_offerings WHERE section_id={int(fixture["section"])}')->fetchColumn(),
 'audit'=>(int)$p->query("SELECT COUNT(*) FROM enrollment_audit WHERE action='section_deleted' AND actor_user_id={int(fixture["registrar"]["id"])} AND JSON_VALUE(details_json, '$.section_id')={delete_section}")->fetchColumn()
]);
""")
        verify(deletion_state["section"] == deletion_state["offerings"] == deletion_state["assignments"] == 0,
               "section deletion removes its offerings and student assignments together")
        verify(deletion_state["other_offerings"] > 0 and deletion_state["audit"] == 1,
               "section deletion preserves other sections' offerings and records an audit event")
        verify(request(admin, "/api/sections", {"section_id": delete_section}, method="DELETE")[0] == 404,
               "repeated section deletion returns not found")
        history_url = f'/api/grades?view=history&student_id={fixture["users"][1]["id"]}'
        status, managed_history = request(admin, history_url)
        verify(status == 200 and managed_history["student"]["section_name"] is None,
               "admin can manage grade history for a student without a section")
        history_body = {"action": "history_add", "student_id": fixture["users"][1]["id"],
                        "course_id": fixture["course"], "term_id": managed_history["terms"][0]["term_id"], "grade": "5.00"}
        verify(request(admin, "/api/grades?view=history", history_body)[0] == 200,
               "admin can add grade history without an enrollment record")
        verify(request(admin, "/api/grades?view=history", history_body)[0] == 409,
               "duplicate history additions cannot overwrite a grade")
        history_row = request(admin, history_url)[1]["results"][0]
        correction = {"action": "history_edit", "student_id": fixture["users"][1]["id"],
                      "result_id": history_row["result_id"], "expected_grade": history_row["final_grade"],
                      "expected_remark": history_row["result_status"], "expected_recorded_at": history_row["recorded_at"], "grade": "1.75"}
        verify(request(admin, "/api/grades?view=history", correction)[0] == 200,
               "admin can edit a standalone history grade")
        verify(request(admin, "/api/grades?view=history", correction)[0] == 409,
               "stale history edits are rejected by the API")
        status, student_history = request(clients[1], "/api/grades?view=student")
        verify(status == 200 and student_history["results"][0]["final_grade"] == "1.75"
               and student_history["results"][0]["result_status"] == "passed",
               "the student sees the corrected grade and remark")
        history_row = request(admin, history_url)[1]["results"][0]
        removal = {"action": "history_remove", "student_id": fixture["users"][1]["id"],
                   "result_id": history_row["result_id"], "expected_grade": history_row["final_grade"],
                   "expected_remark": history_row["result_status"], "expected_recorded_at": history_row["recorded_at"]}
        verify(request(admin, "/api/grades?view=history", removal)[0] == 200
               and request(clients[1], "/api/grades?view=student")[1]["results"] == [],
               "admin removal updates the student's grade history")
        submission_id = int(receipt["submission_id"])
        registrar_id = int(fixture["registrar"]["id"])
        grade_fixture = database(f"""
require 'backend/grades.php'; $p=rebuild_database(); $p->beginTransaction(); enrollment_settings($p);
$q=$p->prepare('SELECT enrollment_id FROM enrollments WHERE submission_id=? ORDER BY enrollment_id LIMIT 1'); $q->execute([{submission_id}]); $row=lock_grade_enrollment($p,(int)$q->fetchColumn());
write_enrollment_grade($p,{registrar_id},$row,'5.00','grade_submitted'); $p->commit(); echo json_encode((int)$row['enrollment_id']);
""")
        status, history = request(clients[0], "/api/grades?view=student")
        grades = history["results"]
        verify(status == 200 and grades[0]["year_level"] in [1, 2, 3, 4], "grade history includes the year level for grouping")
        with clients[0].open(base + "/student/grades", timeout=90) as page:
            markup = page.read().decode()
            verify(page.status == 200 and markup.count("<details") >= 2 and f'Year {grades[0]["year_level"]}' in markup,
                   "student grade page renders a year group with a nested semester")
        verify(request(admin, "/api/grades", {"action": "edit", "enrollment_id": grade_fixture,
                       "grade": "2.75", "expected_grade": "5.00"}) == (200, {"grade": "2.75", "remark": "passed", "status": "graded"}),
               "the admin endpoint corrects a posted grade")
        verify(request(clients[0], "/api/session")[1]["user"]["isIrregular"] is False,
               "a corrected passing grade clears the student's irregular status")
        verify(request(admin, "/api/grades", {"action": "remove", "enrollment_id": grade_fixture,
                       "expected_grade": "2.75"}) == (200, {"grade": None, "remark": None, "status": "approved"}),
               "the admin endpoint removes the grade and reopens enrollment")
        database(f"""
require 'backend/grades.php'; $p=rebuild_database(); $p->beginTransaction(); enrollment_settings($p);
write_enrollment_grade($p,{registrar_id},lock_grade_enrollment($p,{grade_fixture}),'INC','grade_submitted'); $p->commit(); echo json_encode(true);
""")
        verify(request(clients[0], "/api/session")[1]["user"]["isIrregular"] is True,
               "an incomplete result appears as irregular in the session")
        with clients[0].open(base + "/student/dashboard", timeout=90) as page:
            verify(page.status == 200 and "(Irregular)" in page.read().decode(),
                   "the student dashboard displays the irregular label beside the section")
        verify(request(admin, "/api/sections", {"section_id": fixture["section"]}, method="DELETE")[0] == 200,
               "admin can delete a section with confirmed enrollment history")
        deleted_home = int(fixture["section"])
        deletion_state = database(f"""
$p=rebuild_database(); echo json_encode([
 'section'=>(int)$p->query('SELECT COUNT(*) FROM sections WHERE section_id={deleted_home}')->fetchColumn(),
 'offerings'=>(int)$p->query('SELECT COUNT(*) FROM course_offerings WHERE section_id={deleted_home}')->fetchColumn(),
 'submissions'=>(int)$p->query('SELECT COUNT(*) FROM enrollment_submissions WHERE section_id={deleted_home}')->fetchColumn(),
 'enrollments'=>(int)$p->query('SELECT COUNT(*) FROM enrollments WHERE student_user_id={int(fixture["users"][0]["id"])}')->fetchColumn(),
 'assignments'=>(int)$p->query('SELECT COUNT(*) FROM student_sections WHERE section_id={deleted_home}')->fetchColumn()
]);
""")
        verify(all(value == 0 for value in deletion_state.values()),
               "section deletion clears confirmed submissions offerings enrollments and assignments")
        status, after_deletion = request(clients[0], "/api/enrollment")
        verify(status == 200 and after_deletion["receipt"] is None and not after_deletion["available"],
               "deleted enrollment no longer appears in the student's enrollment page")
        verify(request(clients[0], "/api/grades?view=student")[1]["results"][0]["final_grade"] == "INC",
               "recorded grade history survives deletion of a confirmed section")
        verify(request(clients[0], "/api/enrollment", body)[0] == 409,
               "an old confirmation cannot restore enrollment after section deletion")
    finally:
        request(admin, "/api/session", method="DELETE")
    print(f"{checks} live HTTP checks passed.")
finally:
    for client in clients:
        try:
            request(client, "/api/session", method="DELETE")
        except Exception:
            pass
    if fixture:
        ids = ",".join(str(int(user["id"])) for user in fixture["users"])
        section = int(fixture["section"])
        delete_section = int(fixture["delete_section"])
        registrar_id = int(fixture["registrar"]["id"])
        admin_id = int(fixture["admin"]["id"])
        database(f"""
$p=rebuild_database(); $p->beginTransaction();
$p->exec('DELETE FROM enrollment_audit WHERE actor_user_id IN ({registrar_id},{admin_id})');
foreach (['enrollments','enrollment_audit','enrollment_submissions','enrollment_previews','student_course_results','student_sections'] as $table) $p->exec('DELETE FROM '.$table.' WHERE student_user_id IN ({ids})');
$p->exec('DELETE FROM course_offerings WHERE section_id={section}');
$p->exec('DELETE FROM course_offerings WHERE section_id={delete_section}');
$p->prepare('DELETE FROM courses WHERE course_code = ?')->execute(['{staffing_tag}']);
$p->prepare('DELETE FROM instructors WHERE full_name IN (?, ?)')->execute(['{staffing_tag} One', '{staffing_tag} Two']);
$p->exec('DELETE FROM users WHERE user_id IN ({ids})');
$p->exec('DELETE FROM users WHERE user_id={registrar_id}');
$p->exec('DELETE FROM users WHERE user_id={admin_id}');
$p->exec('DELETE FROM sections WHERE section_id={section}');
$p->exec('DELETE FROM sections WHERE section_id={delete_section}');
$p->commit(); echo json_encode(['cleaned'=>true]);
""")
        print("Temporary HTTP test accounts, offerings, enrollments, and section removed.")

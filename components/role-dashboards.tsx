import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bell,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock,
  DoorOpen,
  GraduationCap,
  Layers3,
  PencilLine,
  ScanFace,
  Settings,
  ShieldAlert,
  UserCog,
  Users,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import {
  formatAuditAction,
  formatDashboardTime,
  formatDashboardTimestamp,
  type AdminDashboardSummary,
  type DashboardAcademic,
  type RegistrarDashboardSummary,
  type StudentDashboardSummary,
} from "@/lib/dashboard";
import { semesterLabel, type EnrollmentContext } from "@/lib/enrollment";
import type { Viewer } from "@/lib/session";

function StatusPill({ open, openLabel = "Ongoing", closedLabel = "Closed" }: { open: boolean; openLabel?: string; closedLabel?: string }) {
  return (
    <span
      className={
        open
          ? "inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800"
          : "inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600"
      }
    >
      <span className={`h-1.5 w-1.5 rounded-full ${open ? "bg-emerald-500" : "bg-slate-400"}`} aria-hidden="true" />
      {open ? openLabel : closedLabel}
    </span>
  );
}

function StatCard({
  href,
  icon,
  label,
  value,
  subtext,
  accent = "bg-blue-50 text-blue-700",
}: {
  href: string;
  icon: ReactNode;
  label: string;
  value: ReactNode;
  subtext: string;
  accent?: string;
}) {
  return (
    <Link
      href={href}
      className="group flex flex-col justify-between rounded-2xl border bg-white p-5 transition hover:border-blue-300 hover:bg-slate-50"
    >
      <div className="flex items-start justify-between gap-3">
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${accent}`}>{icon}</span>
        <ArrowRight size={16} className="text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-blue-700" aria-hidden="true" />
      </div>
      <div className="mt-4">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
        <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900">{value}</p>
        <p className="mt-1 text-xs text-slate-500">{subtext}</p>
      </div>
    </Link>
  );
}

function QuickLinks({ items }: { items: { href: string; label: string; icon: ReactNode }[] }) {
  return (
    <section aria-label="Quick actions" className="rounded-2xl border bg-white p-5">
      <h2 className="text-sm font-semibold text-slate-900">Quick actions</h2>
      <div className="mt-3 flex flex-wrap gap-2">
        {items.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
          >
            {item.icon}
            {item.label}
          </Link>
        ))}
      </div>
    </section>
  );
}

function AcademicTermLabel(academic: DashboardAcademic | null) {
  const year = academic?.academic_year_start
    ? `${academic.academic_year_start}–${academic.academic_year_start + 1}`
    : academic
      ? "Not configured"
      : "Temporarily unavailable";
  const sem = academic?.semester
    ? semesterLabel(academic.semester)
    : academic
      ? "Not configured"
      : "Temporarily unavailable";
  return { year, sem };
}

export function StudentDashboardView({
  user,
  academic,
  summary,
  enrollment,
}: {
  user: Viewer;
  academic: DashboardAcademic | null;
  summary: StudentDashboardSummary | null;
  enrollment: EnrollmentContext | null;
}) {
  const { year, sem } = AcademicTermLabel(academic);
  const faceStatus = summary?.face_status ?? "not_enrolled";
  const dayLabel = summary?.today_day
    ? summary.today_day.charAt(0).toUpperCase() + summary.today_day.slice(1)
    : "Today";

  return (
    <div className="space-y-5">
      <section aria-label="Enrollment information" className="rounded-2xl border bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-semibold text-slate-900">Enrollment information</h2>
            <p className="mt-0.5 text-xs text-slate-500">Current academic standing and active term details</p>
          </div>
          <span
            className={
              user.isIrregular
                ? "inline-flex items-center rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800"
                : "inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800"
            }
          >
            {user.isIrregular ? "Irregular student" : "Regular student"}
          </span>
        </div>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {summary?.student_number && (
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Student number</dt>
              <dd className="mt-1 font-mono text-sm font-semibold text-slate-900">{summary.student_number}</dd>
            </div>
          )}
          {user.enrolledProgram && (
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Program</dt>
              <dd className="mt-1 text-sm font-semibold text-slate-900">
                {user.enrolledProgram}
                {summary?.year_level ? ` · Year ${summary.year_level}` : ""}
              </dd>
            </div>
          )}
          {user.enrolledProgram && (
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Section</dt>
              <dd className="mt-1 text-sm font-semibold text-slate-900">
                {user.enrolledSection || "Awaiting section assignment"}
                {user.isIrregular ? " (Irregular)" : ""}
              </dd>
            </div>
          )}
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Academic year</dt>
            <dd className="mt-1 text-sm font-semibold text-slate-900">{year}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Semester</dt>
            <dd className="mt-1 text-sm font-semibold text-slate-900">{sem}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Term enrollment</dt>
            <dd className="mt-1 text-sm font-semibold">
              {enrollment?.receipt ? (
                <span className="text-emerald-700">
                  Confirmed ·{" "}
                  <Link href="/student/enrollment" className="text-blue-700 underline">
                    View receipt
                  </Link>
                </span>
              ) : enrollment?.available ? (
                <span className="text-amber-700">Pending confirmation</span>
              ) : (
                <span className="text-slate-600">Not open</span>
              )}
            </dd>
          </div>
        </dl>
      </section>

      {enrollment?.available && !enrollment.receipt && (
        <section
          aria-label="Enrollment confirmation"
          className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-blue-200 bg-blue-50 p-5"
        >
          <div className="min-w-0 flex-1">
            <h2 className="flex items-center gap-2 font-semibold text-blue-950">
              <BookOpen size={18} className="text-blue-600" aria-hidden="true" />
              Confirm your enrollment{academic?.semester ? ` for ${semesterLabel(academic.semester)}` : ""}
            </h2>
            <p className="mt-1.5 text-sm text-blue-900/80">
              Your available courses for your year level and semester have been pre-filled. Review your subjects, drop any you choose not to take, and confirm your enrollment.
            </p>
          </div>
          <Link
            href="/student/enrollment"
            className="inline-flex shrink-0 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Review &amp; confirm enrollment
          </Link>
        </section>
      )}

      {summary && summary.face_status !== "active" && (
        <section
          aria-label="Face enrollment reminder"
          className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-200 bg-amber-50 p-4"
        >
          <div className="flex items-start gap-3">
            <ScanFace size={20} className="mt-0.5 shrink-0 text-amber-700" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold text-amber-950">
                {faceStatus === "revoked" ? "Your face profile was revoked" : "Face enrollment not completed yet"}
              </h2>
              <p className="mt-0.5 text-xs text-amber-900">
                Enroll your face so classroom attendance kiosks can recognize you automatically during check-in.
              </p>
            </div>
          </div>
          <Link
            href="/student/face-enrollment"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700"
          >
            Enroll face <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </section>
      )}

      {summary && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              href="/student/enrollment"
              icon={<BookOpen size={20} aria-hidden="true" />}
              label="Current Load"
              value={
                <>
                  {summary.enrolled_courses} <span className="text-base font-semibold text-slate-500">course/s</span>
                </>
              }
              subtext={`${summary.enrolled_credits} unit${summary.enrolled_credits === 1 ? "" : "s"} in active term`}
              accent="bg-blue-50 text-blue-700"
            />
            <StatCard
              href="/student/attendance"
              icon={<Activity size={20} aria-hidden="true" />}
              label="Attendance Rate"
              value={summary.attendance.rate !== null ? `${summary.attendance.rate}%` : "—"}
              subtext={
                summary.attendance.total > 0
                  ? `${summary.attendance.present}P · ${summary.attendance.late}L · ${summary.attendance.absent}A (${summary.attendance.total} total)`
                  : "No recorded attendance sessions yet"
              }
              accent="bg-violet-50 text-violet-700"
            />
            <StatCard
              href="/student/face-enrollment"
              icon={<ScanFace size={20} aria-hidden="true" />}
              label="Face Profile"
              value={
                faceStatus === "active"
                  ? "Enrolled"
                  : faceStatus === "revoked"
                    ? "Revoked"
                    : "Pending"
              }
              subtext={
                faceStatus === "active"
                  ? "Ready for classroom kiosk check-in"
                  : "Complete face capture to enable kiosk check-in"
              }
              accent={faceStatus === "active" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}
            />
            <StatCard
              href="/student/notifications"
              icon={<Bell size={20} aria-hidden="true" />}
              label="Notifications"
              value={summary.unread_notifications}
              subtext={summary.unread_notifications === 1 ? "Unread update" : "Unread updates"}
              accent={summary.unread_notifications > 0 ? "bg-rose-50 text-rose-700" : "bg-slate-100 text-slate-600"}
            />
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <section aria-label="Today's class schedule" className="rounded-2xl border bg-white p-5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-semibold text-slate-900">Today’s schedule ({dayLabel})</h2>
                  <p className="mt-0.5 text-xs text-slate-500">Published meetings for your enrolled courses</p>
                </div>
                <Link href="/student/schedule" className="text-xs font-semibold text-blue-700 hover:underline">
                  Full timetable
                </Link>
              </div>
              {summary.today_classes.length === 0 ? (
                <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-5 text-center">
                  <CalendarDays size={20} className="mx-auto text-slate-400" aria-hidden="true" />
                  <p className="mt-2 text-sm font-medium text-slate-700">No classes scheduled for {dayLabel}</p>
                  <p className="mt-1 text-xs text-slate-500">Check your weekly timetable for upcoming sessions.</p>
                </div>
              ) : (
                <ul className="mt-4 divide-y divide-slate-200">
                  {summary.today_classes.map((cls, idx) => (
                    <li key={`${cls.course_code}-${cls.start_time}-${idx}`} className="flex flex-wrap items-start justify-between gap-2 py-3 first:pt-0 last:pb-0">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900">
                          {cls.course_code}{" "}
                          <span className="ml-1 rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-medium capitalize text-blue-700">
                            {cls.session_type}
                          </span>
                        </p>
                        <p className="mt-0.5 text-xs text-slate-600">{cls.course_name}</p>
                        <p className="mt-0.5 text-xs text-slate-500">{cls.instructor_name || "Instructor to be assigned"}</p>
                      </div>
                      <div className="text-xs sm:text-right">
                        <p className="inline-flex items-center gap-1 font-semibold text-slate-900">
                          <Clock size={12} aria-hidden="true" />
                          {formatDashboardTime(cls.start_time)} – {formatDashboardTime(cls.end_time)}
                        </p>
                        <p className="mt-0.5 text-slate-500">Room {cls.room}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section aria-label="Academic progress and notifications" className="space-y-5">
              <div className="rounded-2xl border bg-white p-5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-semibold text-slate-900">Academic progress</h2>
                  <Link href="/student/grades" className="text-xs font-semibold text-blue-700 hover:underline">
                    View grades
                  </Link>
                </div>
                <dl className="mt-4 grid grid-cols-3 gap-3">
                  <div className="rounded-xl bg-slate-50 p-3">
                    <dt className="text-[11px] font-medium text-slate-500">Passed courses</dt>
                    <dd className="mt-1 text-xl font-bold text-slate-900">{summary.passed_courses}</dd>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <dt className="text-[11px] font-medium text-slate-500">Earned units</dt>
                    <dd className="mt-1 text-xl font-bold text-slate-900">{summary.passed_credits}</dd>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <dt className="text-[11px] font-medium text-slate-500">Unresolved</dt>
                    <dd className={`mt-1 text-xl font-bold ${summary.unresolved_issues > 0 ? "text-amber-700" : "text-emerald-700"}`}>
                      {summary.unresolved_issues}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="rounded-2xl border bg-white p-5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-semibold text-slate-900">Recent notifications</h2>
                  <Link href="/student/notifications" className="text-xs font-semibold text-blue-700 hover:underline">
                    View all
                  </Link>
                </div>
                {summary.recent_notifications.length === 0 ? (
                  <p className="mt-3 text-xs text-slate-500">No notifications yet.</p>
                ) : (
                  <ul className="mt-3 divide-y divide-slate-200">
                    {summary.recent_notifications.map((n) => (
                      <li key={n.notification_id} className="py-2.5 first:pt-0 last:pb-0">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-slate-900">
                            {!n.seen_at && <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-blue-600 align-middle" aria-label="Unread" />}
                            {n.title}
                          </p>
                          <span className="shrink-0 text-[11px] text-slate-500">{formatDashboardTimestamp(n.created_at)}</span>
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-xs text-slate-600">{n.message}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          </div>
        </>
      )}

      <QuickLinks
        items={[
          { href: "/student/enrollment", label: "Enrollment", icon: <BookOpen size={15} aria-hidden="true" /> },
          { href: "/student/schedule", label: "My Schedule", icon: <CalendarDays size={15} aria-hidden="true" /> },
          { href: "/student/grades", label: "Grades", icon: <GraduationCap size={15} aria-hidden="true" /> },
          { href: "/student/attendance", label: "Attendance", icon: <Activity size={15} aria-hidden="true" /> },
          { href: "/student/face-enrollment", label: "Face Enrollment", icon: <ScanFace size={15} aria-hidden="true" /> },
          { href: "/student/profile", label: "My Profile", icon: <Users size={15} aria-hidden="true" /> },
        ]}
      />
    </div>
  );
}

export function RegistrarDashboardView({
  academic,
  summary,
}: {
  academic: DashboardAcademic | null;
  summary: RegistrarDashboardSummary | null;
}) {
  const { year, sem } = AcademicTermLabel(academic);
  const gradePercent =
    summary && summary.term_enrollments_total > 0
      ? Math.round((summary.term_enrollments_graded / summary.term_enrollments_total) * 100)
      : 0;

  return (
    <div className="space-y-5">
      <section aria-label="Academic information" className="rounded-2xl border bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-slate-900">Active academic period</h2>
            <p className="mt-0.5 text-xs text-slate-500">Live operational switches controlled by administration</p>
          </div>
          {academic && (
            <div className="flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                Admission <StatusPill open={academic.admission_status === "ongoing"} />
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                Enrollment <StatusPill open={academic.course_enrollment_status === "ongoing"} />
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                Grading <StatusPill open={academic.grade_submission_open} openLabel="Open" closedLabel="Closed" />
              </span>
            </div>
          )}
        </div>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Academic year</dt>
            <dd className="mt-1 text-base font-semibold text-slate-900">{year}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Semester</dt>
            <dd className="mt-1 text-base font-semibold text-slate-900">{sem}</dd>
          </div>
          {summary && (
            <>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Active students</dt>
                <dd className="mt-1 text-base font-semibold text-slate-900">{summary.active_students}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Active sections</dt>
                <dd className="mt-1 text-base font-semibold text-slate-900">{summary.active_sections}</dd>
              </div>
            </>
          )}
        </dl>
      </section>

      {summary && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              href="/registrar/enrollment/admission"
              icon={<ClipboardList size={20} aria-hidden="true" />}
              label="Pending Admissions"
              value={summary.pending_applications}
              subtext={`${summary.revision_applications} awaiting revision · ${summary.approved_applications} approved`}
              accent={summary.pending_applications > 0 ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-700"}
            />
            <StatCard
              href="/registrar/edit-requests"
              icon={<PencilLine size={20} aria-hidden="true" />}
              label="Profile Edit Queue"
              value={summary.pending_edit_requests}
              subtext={summary.pending_edit_requests > 0 ? "Requests waiting for review" : "All profile requests resolved"}
              accent={summary.pending_edit_requests > 0 ? "bg-amber-50 text-amber-800" : "bg-slate-100 text-slate-600"}
            />
            <StatCard
              href="/registrar/sections"
              icon={<Users size={20} aria-hidden="true" />}
              label="Term Confirmations"
              value={
                <>
                  {summary.confirmed_students}
                  <span className="text-base font-semibold text-slate-500"> / {summary.active_students}</span>
                </>
              }
              subtext={
                summary.unassigned_students > 0
                  ? `${summary.unassigned_students} student${summary.unassigned_students === 1 ? "" : "s"} need section assignment`
                  : "All active students assigned to a section"
              }
              accent="bg-blue-50 text-blue-700"
            />
            <StatCard
              href="/registrar/grades"
              icon={<GraduationCap size={20} aria-hidden="true" />}
              label="Grading Progress"
              value={`${gradePercent}%`}
              subtext={`${summary.term_enrollments_graded} graded · ${summary.term_enrollments_ungraded} remaining`}
              accent="bg-violet-50 text-violet-700"
            />
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <section aria-label="Admission review queue" className="rounded-2xl border bg-white p-5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-semibold text-slate-900">Admission review queue</h2>
                  <p className="mt-0.5 text-xs text-slate-500">Latest freshman applications awaiting registrar action</p>
                </div>
                <Link href="/registrar/enrollment/admission" className="text-xs font-semibold text-blue-700 hover:underline">
                  Open queue
                </Link>
              </div>
              {summary.recent_applications.length === 0 ? (
                <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-5 text-center">
                  <CheckCircle2 size={20} className="mx-auto text-emerald-600" aria-hidden="true" />
                  <p className="mt-2 text-sm font-medium text-slate-700">No pending applications</p>
                  <p className="mt-1 text-xs text-slate-500">All submitted freshman applications have been reviewed.</p>
                </div>
              ) : (
                <ul className="mt-4 divide-y divide-slate-200">
                  {summary.recent_applications.map((app) => (
                    <li key={app.request_id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">{app.full_name}</p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {app.program_code} · Submitted {formatDashboardTimestamp(app.created_at)}
                        </p>
                      </div>
                      <span
                        className={
                          app.request_status === "pending"
                            ? "shrink-0 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800"
                            : "shrink-0 rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700"
                        }
                      >
                        {app.request_status === "pending" ? "Pending" : "Needs revision"}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section aria-label="Course offerings and attendance" className="space-y-5">
              <div className="rounded-2xl border bg-white p-5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-semibold text-slate-900">Active term offerings &amp; scheduling</h2>
                  <Link href="/registrar/enrollment/course" className="text-xs font-semibold text-blue-700 hover:underline">
                    Manage offerings
                  </Link>
                </div>
                <dl className="mt-4 grid grid-cols-3 gap-3">
                  <div className="rounded-xl bg-slate-50 p-3">
                    <dt className="text-[11px] font-medium text-slate-500">Prepared</dt>
                    <dd className="mt-1 text-xl font-bold text-slate-900">{summary.term_offerings_total}</dd>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <dt className="text-[11px] font-medium text-slate-500">Scheduled</dt>
                    <dd className="mt-1 text-xl font-bold text-emerald-700">{summary.term_offerings_scheduled}</dd>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <dt className="text-[11px] font-medium text-slate-500">Unscheduled</dt>
                    <dd className={`mt-1 text-xl font-bold ${summary.term_offerings_unscheduled > 0 ? "text-amber-700" : "text-slate-900"}`}>
                      {summary.term_offerings_unscheduled}
                    </dd>
                  </div>
                </dl>
                {summary.term_offerings_no_instructor > 0 && (
                  <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
                    {summary.term_offerings_no_instructor} offering{summary.term_offerings_no_instructor === 1 ? "" : "s"} awaiting instructor assignment.
                  </p>
                )}
              </div>

              <div className="rounded-2xl border bg-white p-5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-semibold text-slate-900">Today’s attendance log</h2>
                  <Link href="/registrar/attendance" className="text-xs font-semibold text-blue-700 hover:underline">
                    View analytics
                  </Link>
                </div>
                <dl className="mt-4 grid grid-cols-4 gap-2 text-center">
                  <div className="rounded-xl bg-emerald-50 p-2.5">
                    <dt className="text-[11px] font-medium text-emerald-800">Present</dt>
                    <dd className="mt-0.5 text-lg font-bold text-emerald-900">{summary.today_attendance.present}</dd>
                  </div>
                  <div className="rounded-xl bg-amber-50 p-2.5">
                    <dt className="text-[11px] font-medium text-amber-800">Late</dt>
                    <dd className="mt-0.5 text-lg font-bold text-amber-900">{summary.today_attendance.late}</dd>
                  </div>
                  <div className="rounded-xl bg-rose-50 p-2.5">
                    <dt className="text-[11px] font-medium text-rose-700">Absent</dt>
                    <dd className="mt-0.5 text-lg font-bold text-rose-800">{summary.today_attendance.absent}</dd>
                  </div>
                  <div className="rounded-xl bg-blue-50 p-2.5">
                    <dt className="text-[11px] font-medium text-blue-700">Excused</dt>
                    <dd className="mt-0.5 text-lg font-bold text-blue-900">{summary.today_attendance.excused}</dd>
                  </div>
                </dl>
              </div>
            </section>
          </div>
        </>
      )}

      <QuickLinks
        items={[
          { href: "/registrar/enrollment/admission", label: "Admission Queue", icon: <ClipboardList size={15} aria-hidden="true" /> },
          { href: "/registrar/enrollment/course", label: "Course Enrollment", icon: <BookOpen size={15} aria-hidden="true" /> },
          { href: "/registrar/sections", label: "Sections", icon: <Layers3 size={15} aria-hidden="true" /> },
          { href: "/registrar/grades", label: "Grades", icon: <GraduationCap size={15} aria-hidden="true" /> },
          { href: "/registrar/edit-requests", label: "Edit Requests", icon: <PencilLine size={15} aria-hidden="true" /> },
          { href: "/registrar/schedule", label: "Class Schedules", icon: <CalendarDays size={15} aria-hidden="true" /> },
          { href: "/registrar/attendance", label: "Attendance", icon: <ScanFace size={15} aria-hidden="true" /> },
        ]}
      />
    </div>
  );
}

export function AdminDashboardView({
  academic,
  summary,
}: {
  academic: DashboardAcademic | null;
  summary: AdminDashboardSummary | null;
}) {
  const { year, sem } = AcademicTermLabel(academic);
  const alerts: { href: string; label: string; detail: string; tone: "amber" | "blue" }[] = [];

  if (summary) {
    if (summary.unassigned_students > 0) {
      alerts.push({
        href: "/admin/sections",
        label: `${summary.unassigned_students} student${summary.unassigned_students === 1 ? "" : "s"} without a section`,
        detail: "Assign approved students to an active section so they can enroll.",
        tone: "amber",
      });
    }
    if (summary.term_offerings_unscheduled > 0) {
      alerts.push({
        href: "/admin/schedule",
        label: `${summary.term_offerings_unscheduled} unscheduled offering${summary.term_offerings_unscheduled === 1 ? "" : "s"}`,
        detail: "Publish weekly room and time slots for active-term courses.",
        tone: "amber",
      });
    }
    if (summary.pending_applications > 0) {
      alerts.push({
        href: "/admin/students",
        label: `${summary.pending_applications} pending freshman application${summary.pending_applications === 1 ? "" : "s"}`,
        detail: "Waiting in the registrar admission queue.",
        tone: "blue",
      });
    }
    if (summary.active_kiosks === 0) {
      alerts.push({
        href: "/admin/configuration",
        label: "No active classroom attendance kiosks",
        detail: `${summary.rooms_with_kiosk_key} of ${summary.rooms_total} rooms have a kiosk secret key configured.`,
        tone: "blue",
      });
    }
  }

  return (
    <div className="space-y-5">
      <section aria-label="Academic information" className="rounded-2xl border bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-slate-900">Academic &amp; system overview</h2>
            <p className="mt-0.5 text-xs text-slate-500">Current academic cycle and portal operational switches</p>
          </div>
          <Link
            href="/admin/configuration"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
          >
            <Settings size={14} aria-hidden="true" /> Configure
          </Link>
        </div>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Academic year</dt>
            <dd className="mt-1 text-base font-semibold text-slate-900">{year}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Semester</dt>
            <dd className="mt-1 text-base font-semibold text-slate-900">{sem}</dd>
          </div>
          {academic && (
            <>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Freshman admission</dt>
                <dd className="mt-1.5"><StatusPill open={academic.admission_status === "ongoing"} /></dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Course enrollment</dt>
                <dd className="mt-1.5"><StatusPill open={academic.course_enrollment_status === "ongoing"} /></dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Grade submission</dt>
                <dd className="mt-1.5"><StatusPill open={academic.grade_submission_open} openLabel="Open" closedLabel="Closed" /></dd>
              </div>
            </>
          )}
        </dl>
      </section>

      {summary && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              href="/admin/students"
              icon={<Users size={20} aria-hidden="true" />}
              label="Active Students"
              value={summary.active_students}
              subtext={`${summary.confirmed_students} confirmed this term · ${summary.irregular_students} irregular`}
              accent="bg-blue-50 text-blue-700"
            />
            <StatCard
              href="/admin/courses"
              icon={<BookOpen size={20} aria-hidden="true" />}
              label="Academic Catalog"
              value={`${summary.courses_count} courses`}
              subtext={`${summary.programs_count} programs · ${summary.active_sections_count} sections · ${summary.instructors_count} instructors`}
              accent="bg-emerald-50 text-emerald-700"
            />
            <StatCard
              href="/admin/schedule"
              icon={<DoorOpen size={20} aria-hidden="true" />}
              label="Offerings & Rooms"
              value={`${summary.term_offerings_scheduled} / ${summary.term_offerings_total}`}
              subtext={`Scheduled offerings · ${summary.rooms_total} rooms (${summary.rooms_labs} labs)`}
              accent="bg-amber-50 text-amber-800"
            />
            <StatCard
              href="/admin/attendance"
              icon={<ScanFace size={20} aria-hidden="true" />}
              label="Biometrics & Kiosks"
              value={`${summary.face_enrolled_active} faces`}
              subtext={`${summary.active_kiosks} active kiosk${summary.active_kiosks === 1 ? "" : "s"} · ${summary.attendance_rate !== null ? `${summary.attendance_rate}% att. rate` : "No attendance logs"}`}
              accent="bg-violet-50 text-violet-700"
            />
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <section aria-label="Program roster breakdown" className="rounded-2xl border bg-white p-5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-semibold text-slate-900">Program roster breakdown</h2>
                  <p className="mt-0.5 text-xs text-slate-500">Active students, sections, and term confirmations per program</p>
                </div>
                <Link href="/admin/programs" className="text-xs font-semibold text-blue-700 hover:underline">
                  Manage programs
                </Link>
              </div>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="border-b px-3 py-2 font-semibold">Program</th>
                      <th className="border-b px-3 py-2 text-right font-semibold">Students</th>
                      <th className="border-b px-3 py-2 text-right font-semibold">Sections</th>
                      <th className="border-b px-3 py-2 text-right font-semibold">Confirmed</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {summary.program_breakdown.map((p) => (
                      <tr key={p.program_id}>
                        <td className="px-3 py-2.5">
                          <span className="font-semibold text-slate-900">{p.program_code}</span>
                          <span className="block truncate text-[11px] text-slate-500 max-w-[210px]">{p.program_name}</span>
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold text-slate-900">{p.students}</td>
                        <td className="px-3 py-2.5 text-right text-slate-600">{p.sections}</td>
                        <td className="px-3 py-2.5 text-right font-semibold text-emerald-700">{p.confirmed}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <div className="space-y-5">
              <section aria-label="Operational notices" className="rounded-2xl border bg-white p-5">
                <h2 className="flex items-center gap-2 font-semibold text-slate-900">
                  <ShieldAlert size={17} className="text-amber-700" aria-hidden="true" />
                  Operational attention
                </h2>
                {alerts.length === 0 ? (
                  <p className="mt-3 flex items-center gap-2 text-xs font-medium text-emerald-700">
                    <CheckCircle2 size={15} aria-hidden="true" /> All sections, schedules, and kiosks are in good standing.
                  </p>
                ) : (
                  <ul className="mt-3 space-y-2.5">
                    {alerts.map((alert) => (
                      <li key={alert.label}>
                        <Link
                          href={alert.href}
                          className={
                            "flex items-start justify-between gap-3 rounded-xl border p-3 transition " +
                            (alert.tone === "amber"
                              ? "border-amber-200 bg-amber-50 hover:bg-amber-100"
                              : "border-blue-200 bg-blue-50 hover:bg-blue-100")
                          }
                        >
                          <div className="flex items-start gap-2.5">
                            <AlertTriangle
                              size={15}
                              className={`mt-0.5 shrink-0 ${alert.tone === "amber" ? "text-amber-800" : "text-blue-700"}`}
                              aria-hidden="true"
                            />
                            <div>
                              <p className={`text-xs font-semibold ${alert.tone === "amber" ? "text-amber-950" : "text-blue-950"}`}>
                                {alert.label}
                              </p>
                              <p className={`mt-0.5 text-[11px] ${alert.tone === "amber" ? "text-amber-900" : "text-blue-900"}`}>
                                {alert.detail}
                              </p>
                            </div>
                          </div>
                          <ArrowRight size={14} className="mt-0.5 shrink-0 text-slate-500" aria-hidden="true" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section aria-label="Recent audit activity" className="rounded-2xl border bg-white p-5">
                <h2 className="font-semibold text-slate-900">Recent system activity</h2>
                {summary.recent_audit.length === 0 ? (
                  <p className="mt-3 text-xs text-slate-500">No recent audit activity recorded.</p>
                ) : (
                  <ul className="mt-3 divide-y divide-slate-200">
                    {summary.recent_audit.map((entry) => (
                      <li key={entry.audit_id} className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0 text-xs">
                        <div className="min-w-0">
                          <p className="truncate font-medium text-slate-900">{formatAuditAction(entry.action)}</p>
                          <p className="text-[11px] text-slate-500">by {entry.actor_name}</p>
                        </div>
                        <span className="shrink-0 text-[11px] text-slate-500">
                          {formatDashboardTimestamp(entry.created_at)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </div>
        </>
      )}

      <QuickLinks
        items={[
          { href: "/admin/students", label: "Students", icon: <Users size={15} aria-hidden="true" /> },
          { href: "/admin/programs", label: "Programs", icon: <Layers3 size={15} aria-hidden="true" /> },
          { href: "/admin/courses", label: "Courses", icon: <BookOpen size={15} aria-hidden="true" /> },
          { href: "/admin/sections", label: "Sections", icon: <Layers3 size={15} aria-hidden="true" /> },
          { href: "/admin/rooms", label: "Rooms", icon: <DoorOpen size={15} aria-hidden="true" /> },
          { href: "/admin/schedule", label: "Class Schedules", icon: <CalendarDays size={15} aria-hidden="true" /> },
          { href: "/admin/attendance", label: "Attendance", icon: <ScanFace size={15} aria-hidden="true" /> },
          { href: "/admin/grade-history", label: "Grade History", icon: <ClipboardList size={15} aria-hidden="true" /> },
          { href: "/admin/registrars", label: "Registrars", icon: <UserCog size={15} aria-hidden="true" /> },
          { href: "/admin/configuration", label: "Configuration", icon: <Settings size={15} aria-hidden="true" /> },
        ]}
      />
    </div>
  );
}

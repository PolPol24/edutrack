import Link from "next/link";
import { notFound } from "next/navigation";
import ApplicationRevisionNotice from "@/components/application-revision-notice";
import PortalPage from "@/components/portal-page";
import { AdminDashboardView, RegistrarDashboardView, StudentDashboardView } from "@/components/role-dashboards";
import type { DashboardPayload } from "@/lib/dashboard";
import { semesterLabel, type EnrollmentContext } from "@/lib/enrollment";
import { atlasServerFetch, requirePortalRole } from "@/lib/server-session";
import { isRestrictedApplicant, isRole, type Role } from "@/lib/session";

const dashboardNotes: Record<Role, string> = {
  student: "Student dashboard · Academic load, schedule, attendance, and updates",
  registrar: "Registrar dashboard · Admissions, enrollment, grades, and daily operations",
  admin: "Administrator dashboard · System health, roster analytics, and operations",
};

export default async function Dashboard({ params }: { params: { role: string } }) {
  const role = params.role;
  if (!isRole(role)) notFound();

  const [user, dashboardResponse, enrollmentResponse] = await Promise.all([
    requirePortalRole(role, true),
    atlasServerFetch("dashboard.php"),
    role === "student" ? atlasServerFetch("enrollment.php") : Promise.resolve(null),
  ]);

  const restricted = isRestrictedApplicant(user);
  const dashboard: DashboardPayload | null = dashboardResponse?.ok ? await dashboardResponse.json() : null;
  const academic = dashboard?.academic ?? null;
  const enrollment: EnrollmentContext | null =
    role === "student" && !restricted && enrollmentResponse?.ok ? await enrollmentResponse.json() : null;

  return (
    <PortalPage
      role={role}
      applicantOnly={restricted}
      title={<>Welcome, {user.name}</>}
      note={restricted ? "Student dashboard · Check your application status" : dashboardNotes[role]}
    >
      {restricted ? (
        <div className="space-y-5">
          <section aria-label="Academic information" className="rounded-2xl border bg-white p-5">
            <h2 className="font-semibold text-slate-900">Academic period</h2>
            <dl className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Academic year</dt>
                <dd className="mt-1 font-semibold text-slate-900">
                  {academic?.academic_year_start
                    ? `${academic.academic_year_start}–${academic.academic_year_start + 1}`
                    : academic
                      ? "Not configured"
                      : "Temporarily unavailable"}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Semester</dt>
                <dd className="mt-1 font-semibold text-slate-900">
                  {academic?.semester ? semesterLabel(academic.semester) : academic ? "Not configured" : "Temporarily unavailable"}
                </dd>
              </div>
            </dl>
          </section>
          {user.applicationStatus === "revision_required" ? (
            <ApplicationRevisionNotice reasons={user.revisionReasons}>
              <Link
                href="/register?edit=1"
                className="mt-4 inline-flex rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
              >
                Edit application
              </Link>
            </ApplicationRevisionNotice>
          ) : (
            <section className="rounded-xl border border-amber-300 bg-amber-50 p-5">
              <h2 className="font-semibold text-amber-950">
                {user.applicationStatus === "pending"
                  ? "You have a pending application"
                  : "Your application was not approved"}
              </h2>
              <p className="mt-2 text-sm text-amber-900">
                {user.applicationStatus === "pending"
                  ? "The registrar will review your application. The rest of the student portal opens after approval."
                  : "Contact the registrar if you have questions about the decision."}
              </p>
            </section>
          )}
        </div>
      ) : role === "student" ? (
        <StudentDashboardView
          user={user}
          academic={academic}
          summary={dashboard?.student ?? null}
          enrollment={enrollment}
        />
      ) : role === "registrar" ? (
        <RegistrarDashboardView academic={academic} summary={dashboard?.registrar ?? null} />
      ) : (
        <AdminDashboardView academic={academic} summary={dashboard?.admin ?? null} />
      )}
    </PortalPage>
  );
}

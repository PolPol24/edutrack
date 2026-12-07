import { Database, UserRound } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import ApplicationRevisionNotice from "@/components/application-revision-notice";
import PortalPage from "@/components/portal-page";
import { atlasServerFetch, requirePortalRole } from "@/lib/server-session";
import { isRestrictedApplicant, isRole, roleLabels, type Role } from "@/lib/session";

const dashboardDetails: Record<Role, { note: string; iconClass: string }> = {
  student: { note: "Student dashboard · View your account and workspace", iconClass: "text-blue-600" },
  registrar: { note: "Registrar dashboard · View your staff account and workspace", iconClass: "text-amber-700" },
  admin: { note: "Administrator dashboard · View your admin account and workspace", iconClass: "text-slate-700" },
};

export default async function Dashboard({ params }: { params: { role: string } }) {
  const role = params.role;
  if (!isRole(role)) notFound();

  const [user, response] = await Promise.all([
    requirePortalRole(role, true),
    atlasServerFetch("academic_settings.php"),
  ]);
  const { note, iconClass } = dashboardDetails[role];
  const restricted = isRestrictedApplicant(user);
  const academic = response?.ok ? (await response.json()).settings as { academic_year_start: number | null; semester: number | null } : null;

  return (
    <PortalPage role={role} applicantOnly={restricted} title={<>Welcome, {user.name}</>}
      note={restricted ? "Student dashboard · Check your application status" : note}>
          {(
            <section aria-label="Enrollment information" className="mb-5 rounded-2xl border bg-white p-5">
              <h2 className="font-semibold">{role === "student" ? "Enrollment information" : "Academic information"}</h2>
              <dl className="mt-4 grid gap-4 sm:grid-cols-2">
                {role === "student" && !restricted && user.enrolledProgram && <><div><dt className="text-sm text-slate-500">Program</dt><dd className="mt-1 font-semibold">{user.enrolledProgram}</dd></div>
                <div><dt className="text-sm text-slate-500">Section</dt><dd className="mt-1 font-semibold">{user.enrolledSection || "Awaiting section assignment"}{user.isIrregular ? " (Irregular)" : ""}</dd></div></>}
                <div><dt className="text-sm text-slate-500">Academic year</dt><dd className="mt-1 font-semibold">{academic?.academic_year_start ? academic.academic_year_start + "–" + (academic.academic_year_start + 1) : academic ? "Not configured" : "Temporarily unavailable"}</dd></div>
                <div><dt className="text-sm text-slate-500">Semester</dt><dd className="mt-1 font-semibold">{academic?.semester === 1 ? "First semester" : academic?.semester === 2 ? "Second semester" : academic?.semester === 3 ? "Midyear" : academic ? "Not configured" : "Temporarily unavailable"}</dd></div>
              </dl>
            </section>
          )}
          {restricted ? (
            user.applicationStatus === "revision_required" ? (
              <ApplicationRevisionNotice reasons={user.revisionReasons}>
                <Link href="/register?edit=1" className="mt-4 inline-flex rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700">
                  Edit application
                </Link>
              </ApplicationRevisionNotice>
            ) : (
              <section className="rounded-xl border border-amber-300 bg-amber-50 p-5">
                <h2 className="font-semibold">{user.applicationStatus === "pending" ? "You have a pending application" : "Your application was not approved"}</h2>
                <p className="mt-2 text-sm text-slate-700">{user.applicationStatus === "pending"
                  ? "The registrar will review your application. The rest of the student portal opens after approval."
                  : "Contact the registrar if you have questions about the decision."}</p>
              </section>
            )
          ) : <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="rounded-2xl border bg-white p-5">
              <UserRound size={20} className={"mb-3 " + iconClass} aria-hidden="true" />
              <dt className="text-sm text-slate-500">Account role</dt>
              <dd className="mt-1 text-2xl font-bold">{roleLabels[role]}</dd>
            </div>
            <div className="rounded-2xl border bg-white p-5">
              <Database size={20} className={"mb-3 " + iconClass} aria-hidden="true" />
              <dt className="text-sm text-slate-500">Workspace</dt>
              <dd className="mt-1 text-2xl font-bold">Test environment</dd>
            </div>
          </dl>}
    </PortalPage>
  );
}

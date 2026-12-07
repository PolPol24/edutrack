import PortalPage from "@/components/portal-page";
import { requirePortalRole } from "@/lib/server-session";
import CourseCatalog from "@/app/admin/courses/course-catalog";
import EnrollmentManagement from "@/components/enrollment-management";

export default async function CoursePage() {
  await requirePortalRole("registrar");

  return (
    <PortalPage role="registrar" title="Course enrollment" note="Prepare offerings and verify the academic history used for automatic enrollment">
      <EnrollmentManagement />
      <details className="mt-6 rounded-2xl border bg-white p-5"><summary className="cursor-pointer font-semibold">Course catalog and program prerequisites</summary><div className="mt-5"><CourseCatalog registrarView /></div></details>
    </PortalPage>
  );
}

import PortalPage from "@/components/portal-page";
import { requirePortalRole } from "@/lib/server-session";
import CourseCatalog from "./course-catalog";

export default async function CoursesPage() {
  await requirePortalRole("admin");
  return (
    <PortalPage role="admin" title="Courses" note="Manage course details, program assignments, and prerequisites">
      <CourseCatalog />
    </PortalPage>
  );
}

import PortalPage from "@/components/portal-page";
import { requirePortalRole } from "@/lib/server-session";
import StudentRoster from "./student-roster";

export default async function StudentsPage() {
  await requirePortalRole("admin");

  return (
    <PortalPage role="admin" title="Registered Students" note="Student records">
      <StudentRoster />
    </PortalPage>
  );
}

import PortalPage from "@/components/portal-page";
import { requirePortalRole } from "@/lib/server-session";
import StudentApplicationForm from "./student-application-form";

export default async function StudentProfilePage() {
  await requirePortalRole("student");

  return (
    <PortalPage role="student" title="Student Profile" note="View and print your student information">
      <StudentApplicationForm />
    </PortalPage>
  );
}

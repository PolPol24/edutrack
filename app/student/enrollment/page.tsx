import PortalPage from "@/components/portal-page";
import { requirePortalRole } from "@/lib/server-session";
import StudentEnrollment from "./student-enrollment";

export default async function EnrollmentPage() {
  await requirePortalRole("student");
  return <PortalPage role="student" title="Enrollment" note="Review your curriculum subjects and confirm your enrollment"><StudentEnrollment /></PortalPage>;
}

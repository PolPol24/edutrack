import PortalPage from "@/components/portal-page";
import StudentFaceEnrollment from "@/components/atlas-student-face-enrollment";
import { requirePortalRole } from "@/lib/server-session";

export default async function StudentFaceEnrollmentPage() {
  await requirePortalRole("student");

  return (
    <PortalPage
      role="student"
      title="Face Enrollment"
      note="Enroll your face for classroom attendance check-in"
    >
      <StudentFaceEnrollment />
    </PortalPage>
  );
}

import Link from "next/link";
import PortalPage from "@/components/portal-page";
import { requirePortalRole } from "@/lib/server-session";
import ProfileEditForm from "./profile-edit-form";

export default async function ProfileEditPage() {
  await requirePortalRole("student");
  return (
    <PortalPage role="student" title="Request a profile edit" note="Propose changes to your personal information">
      <Link href="/student/profile" className="mb-4 inline-block text-sm font-medium text-blue-700 hover:underline">Back to Student Profile</Link>
      <ProfileEditForm />
    </PortalPage>
  );
}

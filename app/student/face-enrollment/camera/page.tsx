import MobileFaceCamera from "@/components/atlas-mobile-face-camera";
import { requirePortalRole } from "@/lib/server-session";

export default async function StudentFaceCameraPage() {
  await requirePortalRole("student");
  return <MobileFaceCamera />;
}

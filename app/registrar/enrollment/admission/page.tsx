import PortalPage from "@/components/portal-page";
import { requirePortalRole } from "@/lib/server-session";
import ReviewQueue from "../../applications/review-queue";

export default async function AdmissionPage() {
  await requirePortalRole("registrar");

  return (
    <PortalPage role="registrar" title="Admission" note="Review applications for approval or request revisions">
      <ReviewQueue admission />
    </PortalPage>
  );
}

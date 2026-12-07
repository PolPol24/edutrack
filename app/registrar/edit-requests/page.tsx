import PortalPage from "@/components/portal-page";
import { requirePortalRole } from "@/lib/server-session";
import EditRequestList from "./edit-request-list";

export default async function EditRequestsPage() {
  await requirePortalRole("registrar");
  return (
    <PortalPage role="registrar" title="Edit requests" note="Review proposed changes to student profiles">
      <EditRequestList />
    </PortalPage>
  );
}

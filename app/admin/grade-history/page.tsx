import PortalPage from "@/components/portal-page";
import { requirePortalRole } from "@/lib/server-session";
import GradeHistory from "./grade-history";

export default async function AdminGradeHistoryPage() {
  await requirePortalRole("admin");
  return <PortalPage role="admin" title="Grade history" note="Review and edit existing credited student grades across academic terms">
    <GradeHistory />
  </PortalPage>;
}

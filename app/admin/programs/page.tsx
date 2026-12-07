import PortalPage from "@/components/portal-page";
import { requirePortalRole } from "@/lib/server-session";
import ProgramCatalog from "./program-catalog";

export default async function ProgramsPage() {
  await requirePortalRole("admin");

  return (
    <PortalPage role="admin" title="Programs" note="Academic catalog">
      <ProgramCatalog />
    </PortalPage>
  );
}

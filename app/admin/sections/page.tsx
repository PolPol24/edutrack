import PortalPage from "@/components/portal-page";
import SectionCatalog from "@/components/section-catalog";
import { requirePortalRole } from "@/lib/server-session";

export default async function SectionsPage() {
  await requirePortalRole("admin");
  return <PortalPage role="admin" title="Sections" note="Student section enrollment"><SectionCatalog /></PortalPage>;
}

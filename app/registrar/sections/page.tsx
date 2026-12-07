import PortalPage from "@/components/portal-page";
import SectionCatalog from "@/components/section-catalog";
import { requirePortalRole } from "@/lib/server-session";

export default async function SectionsPage() {
  await requirePortalRole("registrar");
  return <PortalPage role="registrar" title="Sections" note="Student section enrollment"><SectionCatalog /></PortalPage>;
}

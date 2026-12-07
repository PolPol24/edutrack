import PortalPage from "@/components/portal-page";
import { requirePortalRole } from "@/lib/server-session";
import ConfigurationTabs from "./configuration-tabs";
export default async function ConfigurationPage() {
 await requirePortalRole("admin");
 return <PortalPage role="admin" title="Configuration" note="Manage academic settings and classroom kiosk authorization"><ConfigurationTabs /></PortalPage>;
}

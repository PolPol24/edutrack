import PortalPage from "@/components/portal-page";
import { requirePortalRole } from "@/lib/server-session";
import RegistrarDirectory from "./registrar-directory";

export default async function AdminRegistrarsPage() {
  await requirePortalRole("admin");

  return (
    <PortalPage
      role="admin"
      title="Registrar accounts"
      note="Add, edit, suspend, or remove registrar accounts"
    >
      <RegistrarDirectory />
    </PortalPage>
  );
}

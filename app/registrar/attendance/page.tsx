import View from "@/components/atlas-registrar-attendance";
import {requirePortalRole} from "@/lib/server-session";
export default async function Page() { await requirePortalRole("registrar"); return <View/>; }

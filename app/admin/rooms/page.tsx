import View from "@/components/atlas-admin-rooms";
import {requirePortalRole} from "@/lib/server-session";
export default async function Page() { await requirePortalRole("admin"); return <View/>; }

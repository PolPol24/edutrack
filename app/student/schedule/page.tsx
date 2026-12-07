import View from "@/components/atlas-student-schedule";
import {requirePortalRole} from "@/lib/server-session";
export default async function Page() { await requirePortalRole("student"); return <View/>; }

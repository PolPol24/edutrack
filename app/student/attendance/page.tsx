import View from "@/components/atlas-student-attendance";
import {requirePortalRole} from "@/lib/server-session";
export default async function Page() { await requirePortalRole("student"); return <View/>; }

import View from "@/components/ClassroomDirectory";
import {requirePortalRole} from "@/lib/server-session";
export default async function Page() { await requirePortalRole("registrar"); return <View role="registrar" view="schedule"/>; }

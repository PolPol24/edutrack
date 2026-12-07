import { redirect } from "next/navigation";
import { requirePortalRole } from "@/lib/server-session";

export default async function ApplicationsPage() {
  await requirePortalRole("registrar");
  redirect("/registrar/enrollment/admission");
}

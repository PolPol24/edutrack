import { redirect } from "next/navigation";
import PortalPage from "@/components/portal-page";
import { getViewer } from "@/lib/server-session";
import { signInDestination } from "@/lib/session";
import GradeRoster from "./grade-roster";

export default async function RegistrarGradesPage() {
  const viewer = await getViewer();
  if (!viewer) redirect("/");
  if (viewer.mustChangePassword || viewer.role === "student") redirect(signInDestination(viewer));
  return <PortalPage role={viewer.role} title="Grades" note={viewer.role === "admin" ? "Review and correct submitted grades" : "Submit grades by program and section"}>
    <GradeRoster canCorrect={viewer.role === "admin"} />
  </PortalPage>;
}

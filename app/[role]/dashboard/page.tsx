import { notFound, redirect } from "next/navigation";
import SignOutButton from "@/app/sign-out-button";
import { getViewer } from "@/lib/server-session";
import { dashboardPath, isRole, roleLabels } from "@/lib/session";

export default async function Dashboard({ params }: { params: { role: string } }) {
  const role = params.role;
  if (!isRole(role)) notFound();

  const user = await getViewer();
  if (!user) redirect("/");
  if (user.role !== role) redirect(dashboardPath(user.role));

  return (
    <>
      <header className="dashboard-header">
        <div className="dashboard-brand">
          <span className="brand-symbol" aria-hidden="true">E</span>
          <span>EduTrack</span>
        </div>
        <SignOutButton />
      </header>
      <main className="dashboard-content">
        <p className="environment-label">{roleLabels[role]} portal · Test environment</p>
        <h1>Welcome, {user.name}</h1>
        <p className="supporting-text">You are signed in as {roleLabels[role].toLowerCase()}.</p>
      </main>
    </>
  );
}

import { redirect } from "next/navigation";
import { getViewer } from "@/lib/server-session";
import { dashboardPath } from "@/lib/session";
import SignInForm from "./sign-in-form";

export default async function Home() {
  const user = await getViewer();
  if (user) redirect(dashboardPath(user.role));

  return (
    <main className="sign-in-layout">
      <aside className="brand-panel" aria-label="EduTrack student information system">
        <span className="brand-symbol" aria-hidden="true">E</span>
        <div>
          <p className="brand-name">EduTrack</p>
          <p className="brand-description">Student information system</p>
        </div>
      </aside>
      <section className="sign-in-panel" aria-labelledby="sign-in-title">
        <div className="sign-in-content">
          <p className="environment-label">Test environment</p>
          <h1 id="sign-in-title">Sign in</h1>
          <p className="supporting-text">Use your EduTrack email and password.</p>
          <SignInForm />
        </div>
      </section>
    </main>
  );
}

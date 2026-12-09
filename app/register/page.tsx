import { ArrowLeft, GraduationCap } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import PageHeader from "@/components/page-header";
import ThemeToggle from "@/components/theme-toggle";
import type { RevisionApplication } from "@/lib/registrations";
import { atlasServerFetch, requirePortalRole } from "@/lib/server-session";
import { admissionStatus } from "@/lib/admission-status";
import RegistrationForm from "./registration-form";

export default async function RegisterPage({ searchParams }: { searchParams: { edit?: string } }) {
  let application: RevisionApplication | undefined;
  if (searchParams.edit === "1") {
    const user = await requirePortalRole("student", true);
    if (user.applicationStatus !== "revision_required") redirect("/student/dashboard");
    const response = await atlasServerFetch("applications.php?view=revision");
    if (!response || response.status === 401) redirect("/");
    if (response.status === 403) redirect("/student/dashboard");
    if (!response.ok) throw new Error("Your application is temporarily unavailable.");
    const data = await response.json();
    if (!data.application) redirect("/student/dashboard");
    application = data.application;
  }

  if (!application) {
    const admission = await admissionStatus();
    if (admission !== "ongoing") return <main className="min-h-screen bg-slate-50 px-5 py-16"><section className="mx-auto max-w-xl rounded-2xl border bg-white p-8"><h1 className="text-2xl font-bold">{admission === "closed" ? "Freshman enrollment is currently closed" : "Admission status is temporarily unavailable"}</h1><p className="mt-3 text-slate-600">{admission === "closed" ? "Please wait for the next admission period to enroll." : "Please try again later."}</p><Link href="/" className="mt-6 inline-block font-medium text-blue-600 hover:underline">Back to sign in</Link></section></main>;
  }
  return (
    <main className="min-h-screen bg-slate-100 px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-5xl">
        <div className="mb-5 flex items-center justify-between gap-3">
          <Link href={application ? "/student/dashboard" : "/"} className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-blue-700">
            <ArrowLeft size={16} aria-hidden="true" /> {application ? "Back to dashboard" : "Back to sign in"}
          </Link>
          <ThemeToggle />
        </div>
        <section className="overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-sm">
          <div className="bg-slate-950 px-6 py-7 text-white sm:px-9">
            <div className="mb-5 flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-600"><GraduationCap size={22} aria-hidden="true" /></span>
              <span className="text-lg font-semibold tracking-tight">EduTrack</span>
            </div>
            <PageHeader tone="dark" className="mb-0" title={application ? "Revise your freshman application" : "Freshman application form"}
              note={application ? "Update the details or files flagged by the registrar" : "Submit your details and sample documents for admission"} />
          </div>
          <RegistrationForm key={application?.revision_number ?? "new"} application={application} />
        </section>
      </div>
    </main>
  );
}

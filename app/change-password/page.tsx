import { LockKeyhole } from "lucide-react";
import { redirect } from "next/navigation";
import PageHeader from "@/components/page-header";
import ThemeToggle from "@/components/theme-toggle";
import { getViewer } from "@/lib/server-session";
import { dashboardPath } from "@/lib/session";
import ChangePasswordForm from "./change-password-form";

export default async function ChangePasswordPage() {
  const user = await getViewer();
  if (!user) redirect("/");
  if (!user.mustChangePassword) redirect(dashboardPath(user.role));

  return (
    <main className="relative grid min-h-screen place-items-center bg-slate-100 px-4 py-10">
      <div className="absolute right-5 top-5 z-10 sm:right-8 sm:top-8">
        <ThemeToggle />
      </div>
      <section aria-labelledby="change-password-title" className="w-full max-w-md rounded-2xl border bg-white p-6 shadow-sm sm:p-9">
        <span className="mb-5 grid h-11 w-11 place-items-center rounded-xl bg-blue-100 text-blue-700">
          <LockKeyhole size={22} aria-hidden="true" />
        </span>
        <PageHeader titleId="change-password-title" title="Change your temporary password" note="Choose a new password to open your dashboard" />
        <ChangePasswordForm />
      </section>
    </main>
  );
}

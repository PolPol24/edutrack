import { ArrowLeft, GraduationCap, KeyRound } from "lucide-react";
import Link from "next/link";
import PageHeader from "@/components/page-header";
import ThemeToggle from "@/components/theme-toggle";
import ForgotPasswordForm from "./forgot-password-form";

export default function ForgotPasswordPage() {
  return (
    <main className="relative grid min-h-screen place-items-center bg-slate-100 px-4 py-12">
      <div className="absolute right-5 top-5 z-10 sm:right-8 sm:top-8">
        <ThemeToggle />
      </div>
      <div className="w-full max-w-md">
        <Link href="/" className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-blue-700">
          <ArrowLeft size={16} aria-hidden="true" /> Back to sign in
        </Link>
        <section aria-labelledby="forgot-password-title" className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-9">
          <div className="mb-6 flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-600 text-white">
              <GraduationCap size={22} aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-semibold tracking-tight text-slate-900">EduTrack Atlas</p>
              <p className="text-xs text-slate-500">Account Recovery</p>
            </div>
          </div>
          <span className="mb-4 grid h-11 w-11 place-items-center rounded-xl bg-blue-50 text-blue-700">
            <KeyRound size={22} aria-hidden="true" />
          </span>
          <PageHeader
            titleId="forgot-password-title"
            title="Reset your password"
            note="We’ll send a 6-digit verification code to your verified personal contact email."
          />
          <ForgotPasswordForm />
        </section>
      </div>
    </main>
  );
}

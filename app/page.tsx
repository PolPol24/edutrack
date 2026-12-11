import { Download, GraduationCap, Smartphone } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import ThemeToggle from "@/components/theme-toggle";
import PageHeader from "@/components/page-header";
import { getViewer } from "@/lib/server-session";
import { signInDestination } from "@/lib/session";
import { admissionStatus } from "@/lib/admission-status";
import SignInForm from "./sign-in-form";

export default async function Home() {
  const user = await getViewer();
  if (user) redirect(signInDestination(user));

  const admission = await admissionStatus();
  return (
    <main className="relative grid min-h-screen bg-white lg:grid-cols-2">
      <div className="absolute right-5 top-5 z-10 flex items-center gap-2 sm:right-8 sm:top-8"><ThemeToggle /></div>
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-slate-950 p-12 text-white lg:flex" aria-label="EduTrack student information system">
        <div aria-hidden="true" className="absolute -right-40 -top-40 h-[32rem] w-[32rem] rounded-full border border-white/10" />
        <div aria-hidden="true" className="absolute -right-16 -top-16 h-[22rem] w-[22rem] rounded-full border border-white/10" />
        <div aria-hidden="true" className="absolute -bottom-48 -left-40 h-[34rem] w-[34rem] rounded-full bg-blue-600/20 blur-3xl" />
        <div className="relative flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-blue-600"><GraduationCap size={24} aria-hidden="true" /></span>
          <span className="text-xl font-semibold tracking-tight">EduTrack</span>
        </div>
        <div className="relative max-w-lg">
          <p className="mb-4 text-sm font-semibold uppercase tracking-[0.2em] text-blue-300">Student Information System</p>
          <p className="text-5xl font-semibold leading-[1.12] tracking-tight">Your campus, all in one place.</p>
          <p className="mt-6 max-w-md text-lg leading-8 text-slate-300">A simpler way for students and staff to stay connected to learning and campus life.</p>
        </div>
        <p className="relative text-sm text-slate-400">EduTrack University · Student Services</p>
      </aside>
      <section className="flex items-center justify-center px-6 pb-12 pt-24 sm:px-10" aria-labelledby="sign-in-title">
        <div className="w-full max-w-md">
          <div className="mb-9 flex items-center gap-3 lg:hidden">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-600 text-white"><GraduationCap size={22} aria-hidden="true" /></span>
            <span className="text-xl font-semibold tracking-tight">EduTrack</span>
          </div>
          <PageHeader titleId="sign-in-title" title="Sign in to your account" note="Access the EduTrack test workspace" />
          <SignInForm />
          <div className="mt-8 rounded-2xl border border-slate-200 bg-slate-50 px-5 py-6 text-center shadow-sm">
            {admission === "ongoing" ? (
              <>
                <p className="text-sm font-semibold text-slate-800">Freshman Enrollment</p>
                <p className="mt-1 text-sm text-slate-500">Freshman enrollment is ongoing for the upcoming term.</p>
                <div className="pt-5">
                  <Link
                    href="/register"
                    className="inline-flex w-full items-center justify-center rounded-xl border border-blue-200 bg-white px-4 py-2.5 text-sm font-semibold text-blue-600 shadow-sm transition hover:bg-blue-50 hover:text-blue-700"
                  >
                    Click here to enroll now
                  </Link>
                </div>
              </>
            ) : admission === "closed" ? (
              <>
                <p className="text-sm font-semibold text-slate-800">Freshman Enrollment</p>
                <p className="mt-1 text-sm text-slate-500">
                  Freshman enrollment is currently closed. Please wait for the next admission period to enroll.
                </p>
              </>
            ) : (
              <p className="text-sm text-slate-500">Admission status is temporarily unavailable. Please try again later.</p>
            )}
          </div>
          <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 px-5 py-5 text-center shadow-sm">
            <div className="inline-flex items-center justify-center gap-2 text-sm font-semibold text-slate-800">
              <Smartphone size={16} aria-hidden="true" className="text-blue-600" />
              <span>EduTrack Mobile App</span>
            </div>
            <p className="mt-1 text-sm text-slate-500">
              Available for Android OS only.
            </p>
            <div className="pt-4">
              <a
                href="/download-apk"
                download="EduTrack.apk"
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-blue-200 bg-white px-4 py-2.5 text-sm font-semibold text-blue-600 shadow-sm transition hover:bg-blue-50 hover:text-blue-700"
              >
                <Download size={16} aria-hidden="true" />
                Download Mobile App
              </a>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

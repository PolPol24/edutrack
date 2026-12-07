import Image from "next/image";
import type { ReactNode } from "react";
import PortalSidebar from "@/components/portal-sidebar";
import ThemeToggle from "@/components/theme-toggle";
import PageHeader from "@/components/page-header";
import { roleLabels, type Role } from "@/lib/session";

export default function PortalPage({ role, applicantOnly = false, note, title, children }: {
  role: Role;
  applicantOnly?: boolean;
  note: string;
  title: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="flex min-h-screen bg-slate-50 print:block print:min-h-0 print:bg-white">
      <PortalSidebar role={role} applicantOnly={applicantOnly} />
      <main className="min-w-0 flex-1 p-5 pb-24 sm:p-8 sm:pb-24 lg:ml-64 lg:pb-8 print:m-0 print:p-0">
        <div className="mx-auto max-w-6xl">
          <div className="mb-4 flex items-center justify-between gap-3 print:hidden"><div className="flex items-center gap-2 lg:hidden"><Image src="/edutrack-blue.png" alt="EduTrack" width={36} height={36} className="rounded-lg bg-white p-1" /><span className="relative -left-[3px] text-[15px] font-normal uppercase tracking-widest text-slate-500">{roleLabels[role]}</span></div><div className="ml-auto"><ThemeToggle /></div></div>
          <PageHeader note={note} title={title} />
          {children}
        </div>
      </main>
    </div>
  );
}

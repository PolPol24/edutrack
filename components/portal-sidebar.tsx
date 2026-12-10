"use client";

import { CalendarDays, ScanFace, DoorOpen, Menu, X, Settings, Bell, BookOpen, ClipboardList, GraduationCap, Layers3, LayoutDashboard, LogOut, PencilLine, UserCog, UserRound } from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import { dashboardPath, roleLabels, type Role } from "@/lib/session";

const enrollmentItems = [
  { href: "/registrar/enrollment/admission", label: "Admission", Icon: ClipboardList },
  { href: "/registrar/enrollment/course", label: "Course", Icon: BookOpen },
];

export default function PortalSidebar({ role, applicantOnly }: { role: Role; applicantOnly: boolean }) {
  const pathname = usePathname();
  const dialog = useRef<HTMLDialogElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const navigationDialog=useRef<HTMLDialogElement>(null);
  const items = [{ href: dashboardPath(role), label: "Dashboard", Icon: LayoutDashboard }];
  if (role === "registrar") items.push({ href: "/registrar/edit-requests", label: "Edit requests", Icon: PencilLine });
  if (role === "registrar" || role === "admin") items.push({ href: "/registrar/grades", label: "Grades", Icon: GraduationCap });
  if (role === "admin") items.push({ href: "/admin/grade-history", label: "Grade history", Icon: ClipboardList });
  if (role === "admin") items.push({ href: "/admin/students", label: "Students", Icon: GraduationCap });
  if (role === "admin") items.push({ href: "/admin/programs", label: "Programs", Icon: Layers3 });
  if (role === "admin") items.push({ href: "/admin/courses", label: "Courses", Icon: BookOpen });
  if (role === "admin" || role === "registrar") items.push({ href: "/" + role + "/sections", label: "Sections", Icon: Layers3 });
  if (role === "student" && !applicantOnly) items.push({ href: "/student/profile", label: "Profile", Icon: UserRound });
  if (role === "student" && !applicantOnly) items.push({ href: "/student/attendance", label: "Attendance", Icon: ScanFace });
  if (role === "student" && !applicantOnly) items.push({ href: "/student/enrollment", label: "Enrollment", Icon: BookOpen });
  if (role === "student" && !applicantOnly) items.push({ href: "/student/grades", label: "Grades", Icon: GraduationCap });
  if (role === "student") items.push({ href: "/student/notifications", label: "Notifications", Icon: Bell });
  if (role === "admin") items.push({ href: "/admin/registrars", label: "Registrars", Icon: UserCog });
  if (role === "admin") items.push({ href: "/admin/configuration", label: "Configuration", Icon: Settings });
  if (role === "admin") items.push({href:"/admin/rooms",label:"Rooms",Icon:DoorOpen});
  if (role !== "student" || !applicantOnly) items.push({href:"/"+role+"/schedule",label:role==="student"?"My Schedule":"Class Schedules",Icon:CalendarDays});
  if (role === "admin" || role === "registrar") items.push({href:"/"+role+"/attendance",label:"Attendance",Icon:ScanFace});
  const primaryItems = items.filter(item => item.href === dashboardPath(role));
  const categoryDefinitions = role === "student" ? [
    { label: "Academics", paths: ["/student/enrollment", "/student/grades", "/student/schedule"] },
    { label: "My account", paths: ["/student/profile", "/student/attendance", "/student/notifications"] },
  ] : role === "registrar" ? [
    { label: "Enrollment", paths: ["/registrar/enrollment/admission", "/registrar/enrollment/course", "/registrar/sections"] },
    { label: "Student records", paths: ["/registrar/grades", "/registrar/edit-requests"] },
    { label: "Class operations", paths: ["/registrar/schedule", "/registrar/attendance"] },
  ] : [
    { label: "Academic management", paths: ["/admin/programs", "/admin/courses", "/admin/sections"] },
    { label: "Student records", paths: ["/admin/students", "/registrar/grades", "/admin/grade-history"] },
    { label: "Class operations", paths: ["/admin/rooms", "/admin/schedule", "/admin/attendance"] },
    { label: "System", paths: ["/admin/registrars", "/admin/configuration"] },
  ];
  const availableItems = [...items, ...(role === "registrar" ? enrollmentItems : [])];
  const groups = categoryDefinitions.map(category => ({
    label: category.label,
    items: category.paths.flatMap(path => availableItems.filter(item => item.href === path)),
  })).filter(group => group.items.length > 0);
  const isActive = (href: string) => pathname === href || pathname.startsWith(href + "/");

  function openConfirmation() {
    setError("");
    dialog.current?.showModal();
  }

  async function logOut() {
    if (pending) return;
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/session", { method: "DELETE" });
      if (!response.ok) throw new Error();
      window.location.replace("/");
    } catch {
      setError("Unable to log out. Please try again.");
      setPending(false);
    }
  }

  return (
    <>
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r bg-white p-4 lg:flex print:hidden">
        <div className="mb-6 flex items-center gap-2 px-2 py-3">
          <Image src="/edutrack-blue.png" alt="EduTrack" width={48} height={48} priority className="rounded-lg bg-white p-1" />
          <p className="relative -left-[3px] text-[15px] font-normal uppercase tracking-widest text-slate-500">{roleLabels[role]}</p>
        </div>
        <nav aria-label={roleLabels[role] + " navigation"} className="flex-1 space-y-1 overflow-y-auto">
          {primaryItems.map(({ href, label, Icon }) => (
            <Link key={href} href={href} aria-current={isActive(href) ? "page" : undefined}
              className={"flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium " + (isActive(href) ? "bg-blue-600 text-white shadow-sm" : "text-slate-600 hover:bg-slate-100")}>
              <Icon size={18} aria-hidden="true" /> {label}
            </Link>
          ))}
          {groups.map(group => <div key={group.label} role="group" aria-label={group.label} className="px-1 pt-5">
            <p className="px-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{group.label}</p>
            <div className="ml-2 mt-2 space-y-1 border-l border-slate-200 pl-2">
              {group.items.map(({href,label,Icon}) => <Link key={href} href={href} aria-current={isActive(href) ? "page" : undefined}
                className={"flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium " + (isActive(href) ? "bg-blue-600 text-white shadow-sm" : "text-slate-600 hover:bg-slate-100")}>
                <Icon size={18} aria-hidden="true" /> {label}
              </Link>)}
            </div>
          </div>)}
        </nav>
        <div className="border-t pt-4">
          <button type="button" onClick={openConfirmation} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm text-slate-500 hover:bg-slate-100 hover:text-slate-900">
            <LogOut size={18} aria-hidden="true" /> Log out
          </button>
        </div>
      </aside>

      <nav aria-label={roleLabels[role]+" quick navigation"} className="fixed inset-x-0 bottom-0 z-20 flex border-t bg-white p-2 lg:hidden print:hidden">
        {primaryItems.map(({href,label,Icon})=><Link key={href} href={href} aria-current={isActive(href)?"page":undefined} className={"flex min-w-0 flex-1 flex-col items-center gap-1 px-1 py-2 text-center text-[10px] "+(isActive(href)?"text-blue-600":"text-slate-500")}><Icon size={19}/>{label}</Link>)}
        <button aria-label="More tabs" onClick={()=>navigationDialog.current?.showModal()} className="flex min-w-0 flex-1 flex-col items-center gap-1 px-1 py-2 text-[10px]"><Menu size={19}/>More</button>
      </nav>
      <dialog ref={navigationDialog} aria-labelledby="atlas-navigation-title" className="fixed inset-x-0 bottom-0 top-auto m-0 max-h-[85dvh] w-full max-w-none overflow-auto rounded-t-2xl bg-white p-5 backdrop:bg-slate-950/40 lg:hidden">
        <div className="mb-4 flex items-center justify-between"><h2 id="atlas-navigation-title" className="font-semibold">{roleLabels[role]} · All tabs</h2><button aria-label="Close navigation" onClick={()=>navigationDialog.current?.close()}><X size={22}/></button></div>
        <nav aria-label={roleLabels[role]+" all tabs"} className="space-y-5">
          {primaryItems.map(({href,label,Icon}) => <Link key={href} href={href} aria-current={isActive(href)?"page":undefined} onClick={()=>navigationDialog.current?.close()} className={"flex items-center gap-2 rounded-xl border p-3 text-sm " + (isActive(href)?"bg-blue-600 text-white":"text-slate-600")}><Icon size={18} aria-hidden="true"/>{label}</Link>)}
          {groups.map(group => <div key={group.label} role="group" aria-label={group.label}>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{group.label}</p>
            <div className="grid grid-cols-2 gap-2">{group.items.map(({href,label,Icon}) => <Link key={href} href={href} aria-current={isActive(href)?"page":undefined} onClick={()=>navigationDialog.current?.close()} className={"flex items-center gap-2 rounded-xl border p-3 text-sm " + (isActive(href)?"bg-blue-600 text-white":"text-slate-600")}><Icon size={18} aria-hidden="true"/>{label}</Link>)}</div>
          </div>)}
        </nav>
        <button onClick={()=>{navigationDialog.current?.close();openConfirmation();}} className="mt-4 w-full rounded-xl border p-3 text-sm">Log out</button>
      </dialog>

      <dialog
        ref={dialog}
        role="alertdialog"
        aria-labelledby="logout-title"
        aria-describedby="logout-description"
        onCancel={(event) => { if (pending) event.preventDefault(); }}
        onClick={(event) => { if (event.target === event.currentTarget && !pending) dialog.current?.close(); }}
        className="m-auto w-11/12 max-w-sm rounded-2xl bg-white p-0 shadow-2xl backdrop:bg-slate-950/40"
      >
        <div className="p-6">
          <h2 id="logout-title" className="text-lg font-semibold text-slate-900">Log out?</h2>
          <p id="logout-description" className="mt-2 text-sm leading-6 text-slate-600">Are you sure you want to log out of your EduTrack account?</p>
          {error && <p role="alert" className="mt-4 rounded-lg bg-rose-50 px-3.5 py-3 text-sm text-rose-700">{error}</p>}
          <div className="mt-6 flex justify-end gap-3">
            <button type="button" autoFocus disabled={pending} onClick={() => dialog.current?.close()} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">
              Cancel
            </button>
            <button type="button" disabled={pending} onClick={logOut} className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-wait disabled:opacity-60">
              {pending ? "Logging out…" : "Log out"}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}

"use client";
import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { CircleCheck, History, ShieldCheck, RefreshCw } from "lucide-react";
import Sidebar from "@/components/Sidebar";
import ActionConfirmation from "@/components/ActionConfirmation";
import AttendanceAnalytics from "@/components/AttendanceAnalytics";
import type { FaceCapture } from "@/components/FaceEnrollmentCapture";
import { displayTime } from "@/lib/scheduling-ui";
import { useLiveRefresh } from "@/lib/use-live-refresh";
import { getStudentAttendance, revokeStudentFace, saveStudentFace, type AttendanceRecord, type FaceEnrollment } from "@/lib/student-attendance-service";

const FaceEnrollmentCapture = dynamic(() => import("@/components/FaceEnrollmentCapture"), { ssr: false, loading: () => <p role="status" className="p-3 text-sm text-slate-500">Loading camera controls…</p> });
const badge: Record<string, string> = { present: "bg-emerald-50 text-emerald-800", late: "bg-amber-50 text-amber-900", absent: "bg-rose-50 text-rose-800", excused: "bg-blue-50 text-blue-800" };

export default function StudentAttendancePage() {
  const [records, setRecords] = useState<AttendanceRecord[]>([]); const [enrollment, setEnrollment] = useState<FaceEnrollment>(null);
  const [consent, setConsent] = useState(false); const [message, setMessage] = useState(""); const [error, setError] = useState("");
  const [capture, setCapture] = useState<FaceCapture | null>(null); const [busy, setBusy] = useState(false); const [loading, setLoading] = useState(true);
  const [ready, setReady] = useState(false); const [refreshing, setRefreshing] = useState(false); const [revoking, setRevoking] = useState(false);
  const [course, setCourse] = useState(""); const [status, setStatus] = useState(""); const [updated, setUpdated] = useState<Date | null>(null);
  const load = useCallback(async () => {
    try { const data = await getStudentAttendance(); setRecords(data.records); setEnrollment(data.enrollment); setReady(true); setUpdated(new Date()); setError(""); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to load attendance."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  useLiveRefresh(load, 15000, !busy && !capture && !revoking);
  async function saveFace() {
    if (!capture || !consent) return; setBusy(true); setError(""); setMessage("");
    try { const result = await saveStudentFace(capture, consent); setMessage(result.message); setCapture(null); setConsent(false); await load(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to enroll your face."); } finally { setBusy(false); }
  }
  async function revokeFace() {
    setBusy(true); setError("");
    try { const result = await revokeStudentFace(); setMessage(result.message); setRevoking(false); setConsent(false); setCapture(null); await load(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to revoke face enrollment."); } finally { setBusy(false); }
  }
  const active = enrollment?.template_status === "active";
  const filtered = records.filter(r => (!course || r.course_code === course) && (!status || r.attendance_status === status));
  return <div className="flex min-h-screen bg-slate-50"><Sidebar role="student" /><main className="min-w-0 flex-1 p-5 pb-24 sm:p-8 lg:ml-64"><div className="mx-auto max-w-6xl">
    <header className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><p className="text-sm font-medium text-blue-600">Student services</p><h1 className="mt-1 text-2xl font-bold">My Attendance</h1><p className="mt-2 text-sm text-slate-500">Enroll your face once, then face the camera in your scheduled classroom.</p></div><div className="flex gap-2"><Link href="/student/schedule" className="rounded-lg border bg-white px-3 py-2 text-sm text-blue-700">My Schedule</Link><button disabled={refreshing || busy} onClick={() => { setRefreshing(true); void load().finally(() => setRefreshing(false)); }} className="inline-flex items-center gap-2 rounded-lg border bg-white px-3 py-2 text-sm"><RefreshCw size={15} className={refreshing ? "animate-spin" : ""} />Refresh</button></div></header>
    {error && !revoking && <p role="alert" className="mb-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}<button onClick={() => void load()} className="ml-2 underline">Try again</button></p>}{message && <p role="status" className="mb-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
    {loading ? <p role="status" className="rounded-xl border bg-white p-8 text-sm text-slate-500">Checking face enrollment and loading attendance records…</p> : ready && <>
      <div className="mb-5 rounded-xl border bg-white p-4 text-sm text-slate-600"><p className="font-semibold text-slate-900">How classroom attendance works</p><ol className="mt-2 grid gap-2 sm:grid-cols-3"><li>1. Go to the room listed in My Schedule.</li><li>2. Look at the kiosk camera and blink when prompted.</li><li>3. Wait for confirmation. Your class and enrollment are checked automatically.</li></ol></div>
      <AttendanceAnalytics records={records} />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,.85fr)_minmax(0,1.15fr)]"><section className="rounded-2xl border bg-white p-5 shadow-sm sm:p-6"><div className="flex items-center gap-3"><ShieldCheck className="text-blue-600" /><div><h2 className="font-semibold">Face enrollment</h2><p className="text-xs text-slate-500">CompreFace · university attendance</p></div></div>
        {active ? <div className="mt-5 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900"><p className="flex items-center gap-2 font-semibold"><CircleCheck size={18} />Ready for classroom check-in</p><p className="mt-2">Face enrollment is active. Registered {enrollment!.created_at.slice(0, 10)}.</p><p className="mt-2 text-xs">Check-ins are accepted only for approved enrollments during the attendance window of your scheduled class.</p><button disabled={busy} onClick={() => { setRevoking(true); setError(""); }} className="mt-4 rounded-lg border border-emerald-300 px-3 py-2 text-xs font-semibold">Revoke face enrollment</button></div> : <div className="mt-5 space-y-4"><p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{enrollment ? "Face enrollment was revoked." : "Your face is not enrolled yet."} Complete enrollment here to use the classroom scanner.</p><label className="flex items-start gap-2 text-sm leading-5 text-slate-700"><input type="checkbox" checked={consent} disabled={busy} onChange={e => { setConsent(e.target.checked); if (!e.target.checked) setCapture(null); }} className="mt-1 accent-blue-600" />I consent to sending and storing my face images in EduTrack’s local CompreFace service for attendance. I can revoke enrollment and ask the registrar for staff verification.</label>{consent ? <FaceEnrollmentCapture onCapture={setCapture} buttonLabel="Capture my face" /> : <p className="rounded-lg border border-dashed p-4 text-xs text-slate-500">Confirm consent above to enable face capture.</p>}<button disabled={busy || !capture || !consent} onClick={() => void saveFace()} className="w-full rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white disabled:opacity-40">{busy ? "Saving enrollment…" : "Save face enrollment"}</button></div>}
        <p className="mt-5 text-xs leading-5 text-slate-500">If the scanner cannot recognize you, check the classroom and your approved enrollment, then ask the registrar for help. Students cannot manually select a class or mark their own attendance.</p>
      </section><section className="overflow-hidden rounded-2xl border bg-white shadow-sm"><div className="border-b p-5"><div className="flex items-center gap-3"><History className="text-violet-600" /><div><h2 className="font-semibold">My attendance history</h2><p className="text-xs text-slate-500">Updates automatically after kiosk check-ins and staff corrections.</p></div></div><div className="mt-4 grid grid-cols-2 gap-3"><label className="text-xs text-slate-600">Filter history by course<select value={course} onChange={e => setCourse(e.target.value)} className="mt-1 w-full rounded-lg border bg-white p-2 text-sm"><option value="">All courses</option>{[...new Set(records.map(r => r.course_code))].sort().map(c => <option key={c}>{c}</option>)}</select></label><label className="text-xs text-slate-600">Filter history by status<select value={status} onChange={e => setStatus(e.target.value)} className="mt-1 w-full rounded-lg border bg-white p-2 text-sm"><option value="">All statuses</option>{Object.keys(badge).map(s => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}</select></label></div></div>
        <div className="divide-y">{filtered.map((item, index) => <article key={`${item.session_date}-${item.course_code}-${index}`} className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5"><div><p className="font-medium">{item.course_code} · {item.section_code}</p><p className="mt-1 text-sm text-slate-600">{item.course_title}</p><p className="mt-1 text-xs text-slate-500">{item.session_date} · {item.room}</p><p className="mt-1 text-xs text-slate-500">Class: {displayTime(item.start_time)}–{displayTime(item.end_time)}{item.checked_in_at ? ` · Checked in ${displayTime(item.checked_in_at)}` : ""}</p></div><span className={`rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${badge[item.attendance_status] ?? "bg-slate-100 text-slate-700"}`}>{item.attendance_status}</span></article>)}</div>{!filtered.length && <div className="p-8 text-center text-sm text-slate-500"><p>{records.length ? "No attendance records match these filters." : "No attendance records yet. Your classroom check-ins will appear here."}</p>{records.length > 0 && <button onClick={() => { setCourse(""); setStatus(""); }} className="mt-3 text-blue-700">Clear history filters</button>}</div>}
      </section></div>{updated && <p className="mt-4 text-xs text-slate-400">Last synchronized {updated.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} · Refreshes every 15 seconds.</p>}
    </>}
    <ActionConfirmation open={revoking} title="Revoke face enrollment?" description="Your stored face enrollment will be removed from CompreFace. Classroom kiosks will no longer recognize you until you enroll again. Existing attendance history is retained." confirmLabel="Revoke enrollment" danger busy={busy} error={error} onCancel={() => { setRevoking(false); setError(""); }} onConfirm={revokeFace} />
  </div></main></div>;
}

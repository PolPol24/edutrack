"use client";
import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AlertTriangle, CalendarDays, Monitor, RefreshCw, ScanFace, Sparkles } from "lucide-react";
import Sidebar from "@/components/Sidebar";
import ActionConfirmation from "@/components/ActionConfirmation";
import OfferingScheduleEditor from "@/components/OfferingScheduleEditor";
import { displayDay, displayTime, scheduleDays, type Offering, type Room, type ScheduleMeeting } from "@/lib/scheduling-ui";
import { useLiveRefresh } from "@/lib/use-live-refresh";
import { apiRequest } from "@/lib/attendance-api";

type Session = { session_id: number; session_date: string; starts_at: string; ends_at: string; attendance_deadline: string; session_status: string; room: string; course_code: string; section_code: string; checked_in: number };
type Settings = { grace_minutes: number; attendance_window_minutes: number; face_similarity_threshold: number; face_quality_threshold: number };
type Kiosk = { kiosk_id: number; kiosk_name: string; room: string; kiosk_status: string };
type FaceProfile = { student_user_id: number; full_name: string; student_number: string | null; program_code: string | null; section_code: string | null; template_status: "active" | "revoked"; created_at: string; updated_at: string };
type GenerationIssue = { offering_id: number; course_code: string; section_code: string; reason: string };
type GenerationResult = { message: string; unscheduled: GenerationIssue[]; skipped: GenerationIssue[]; summary: { scheduled_count: number; unscheduled_count: number; skipped_count: number } };
type AdminData = { offerings: Offering[]; meetings: ScheduleMeeting[]; rooms: Room[]; kiosks: Kiosk[]; sessions: Session[]; face_profiles?: FaceProfile[]; settings: Settings };
const input = "mt-1 w-full rounded-lg border border-slate-200 bg-white p-2.5 text-sm";

export default function AttendanceAdminPage({ role = "admin" }: { role?: "admin" | "registrar" }) {
  const pathname = usePathname();
  const scheduleView = pathname === "/admin/schedule" || pathname === "/registrar/schedule";
  const basePath = role === "registrar" ? "/registrar" : "/admin";
  const [data, setData] = useState<AdminData | null>(null); const [settings, setSettings] = useState<Settings | null>(null);
  const [error, setError] = useState(""); const [message, setMessage] = useState(""); const [busy, setBusy] = useState(false); const [refreshing, setRefreshing] = useState(false);
  const [updated, setUpdated] = useState<Date | null>(null); const [query, setQuery] = useState(""); const [day, setDay] = useState(""); const [room, setRoom] = useState("");
  const [selected, setSelected] = useState<{ id?: number; request: number }>(); const [editorOpen, setEditorOpen] = useState(false); const [closing, setClosing] = useState<Session | null>(null);
  const [revokingFace, setRevokingFace] = useState<FaceProfile | null>(null);
  const [faceQuery, setFaceQuery] = useState("");
  const [generation, setGeneration] = useState<GenerationResult | null>(null);
  const [confirmRegenerate, setConfirmRegenerate] = useState(false);
  const load = useCallback(async () => {
    try { const result = await apiRequest<AdminData>("attendance_admin", { cache: "no-store" }); setData(result); setSettings(current => current ?? result.settings); setUpdated(new Date()); setError(""); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to load attendance."); throw cause; }
  }, []);
  useEffect(() => { void load().catch(() => {}); }, [load]);
  useLiveRefresh(load, 15000, !busy && !closing && !editorOpen && !revokingFace);
  async function refresh() { setRefreshing(true); try { await load(); } catch {} finally { setRefreshing(false); } }
  async function saveRules(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError(""); setMessage("");
    try { await apiRequest("attendance_admin", { method: "POST", body: JSON.stringify({ type: "settings", ...settings }) }); setMessage("Attendance rules saved. Existing sessions retain their grace period; new sessions use the updated rules."); await load(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to save rules."); } finally { setBusy(false); }
  }
  async function setSession(session: Session, status: string) {
    setBusy(true); setError("");
    try { await apiRequest("attendance_admin", { method: "PATCH", body: JSON.stringify({ session_id: session.session_id, session_status: status }) }); setClosing(null); setMessage(`Attendance ${status === "active" ? "resumed" : status}.`); await load(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to update session."); } finally { setBusy(false); }
  }
  async function revokeFaceProfile(profile: FaceProfile) {
    setBusy(true); setError(""); setMessage("");
    try {
      const res = await apiRequest<{ message: string }>("admin_student_faces", { method: "DELETE", body: JSON.stringify({ student_user_id: profile.student_user_id }) });
      setRevokingFace(null);
      setMessage(res.message);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to revoke student face profile.");
    } finally {
      setBusy(false);
    }
  }
  async function generateSchedules(includePublished: boolean) {
    setBusy(true); setError(""); setMessage(""); setGeneration(null);
    try {
      const result = await apiRequest<GenerationResult>("generate_schedules", { method: "POST", body: JSON.stringify({ include_published: includePublished }) });
      setConfirmRegenerate(false);
      setMessage(result.message);
      setGeneration(result);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to generate schedules.");
    } finally {
      setBusy(false);
    }
  }
  const byId = new Map(data?.offerings.map(o => [Number(o.offering_id), o]));
  const published = data?.offerings.filter(o => Number(o.schedule_published)) ?? [];
  const scheduled = (data?.meetings ?? []).filter(m => Number(byId.get(Number(m.offering_id))?.schedule_published));
  const filtered = scheduled.filter(m => (!day || day === m.day_of_week) && (!room || room === m.room) && `${byId.get(Number(m.offering_id))?.course_code} ${byId.get(Number(m.offering_id))?.course_title} ${byId.get(Number(m.offering_id))?.section_code} ${byId.get(Number(m.offering_id))?.instructor_name}`.toLowerCase().includes(query.toLowerCase())).sort((a, b) => scheduleDays.indexOf(a.day_of_week as typeof scheduleDays[number]) - scheduleDays.indexOf(b.day_of_week as typeof scheduleDays[number]) || a.start_time.localeCompare(b.start_time));
  const pending = (data?.offerings.length ?? 0) - published.length;
  const missing = data?.offerings.filter(o => o.lecture_minutes == null || o.laboratory_minutes == null).length ?? 0;
  return <div className="flex min-h-screen bg-slate-50"><Sidebar role={role} /><main className="min-w-0 flex-1 p-5 pb-24 sm:p-8 lg:ml-64"><div className="mx-auto max-w-7xl">
    <header className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><p className="text-sm font-medium text-blue-600">{role === "registrar" ? "Registrar End · Schedule management" : "Attendance administration"}</p><h1 className="mt-1 text-2xl font-bold">{scheduleView ? "Class Schedules" : "Attendance"}</h1><p className="mt-2 text-sm text-slate-500">Manage offering schedules, classroom devices, and attendance windows.</p></div><button disabled={refreshing || busy} onClick={() => void refresh()} className="inline-flex items-center gap-2 rounded-lg border bg-white px-3 py-2 text-sm"><RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />{refreshing ? "Refreshing…" : "Refresh"}</button></header>
    <div className="mb-5 flex flex-wrap gap-2"><Link href={scheduleView ? `${basePath}/attendance` : `${basePath}/schedule`} className="rounded-lg border bg-white px-4 py-2 text-sm text-blue-700">{scheduleView ? "Attendance" : "Class Schedules"}</Link><Link href={`${basePath}/rooms`} className="rounded-lg border bg-white px-4 py-2 text-sm text-blue-700">Rooms</Link></div>
    {error && <p role="alert" className="mb-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}{!data && <button onClick={() => void refresh()} className="ml-2 underline">Try again</button>}</p>}{message && <p role="status" className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
    {!data && !error && <p role="status" className="rounded-xl border bg-white p-8 text-slate-500">Loading schedules, rooms, and attendance devices…</p>}
    {data && <>
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">{[["Published offerings", published.length, CalendarDays], ["Awaiting publication", pending, AlertTriangle], ["Active kiosks", data.kiosks.filter(k => k.kiosk_status === "active").length, Monitor], ["Open attendance sessions", data.sessions.filter(s => s.session_status !== "closed").length, ScanFace]].map(([label, value, Icon]) => { const Symbol = Icon as typeof CalendarDays; return <div key={String(label)} className="rounded-xl border bg-white p-4"><Symbol size={18} className="mb-2 text-blue-600" /><p className="text-xs text-slate-500">{String(label)}</p><p className="mt-1 text-2xl font-bold">{Number(value)}</p></div>; })}</div>
      {(pending > 0 || !data.rooms.length) && <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950"><p className="font-semibold">Setup remaining</p><ul className="mt-2 list-disc space-y-1 pl-5">{!data.rooms.length && <li><Link href={`${basePath}/rooms`} className="underline">Add rooms</Link> and identify the laboratories.</li>}{pending > 0 && <li>{pending} offering(s) need a complete, validated weekly schedule before kiosks can use them.</li>}{missing > 0 && <li>{missing} offering(s) have missing or invalid checklist hours that need registrar clarification.</li>}</ul></div>}
      {scheduleView && <>
      <section className="mb-6 rounded-2xl border bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-semibold"><Sparkles size={18} className="text-blue-600" />Automated schedule generation</h2>
            <p className="mt-1 text-sm text-slate-500">Assigns rooms and 7:00 AM–6:00 PM weekly time slots using configured room constraints (Allowed Programs, Allowed Course Categories, Is Laboratory), contact hours, and room/instructor/section conflict rules.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy || !data.rooms.length || pending === 0} onClick={() => void generateSchedules(false)} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Generating…" : `Auto-generate unpublished (${pending})`}</button>
            <button type="button" disabled={busy || !data.rooms.length || !data.offerings.length} onClick={() => setConfirmRegenerate(true)} className="rounded-lg border px-4 py-2 text-sm font-medium text-slate-700 disabled:opacity-50">Regenerate all</button>
          </div>
        </div>
        {generation && (generation.unscheduled.length > 0 || generation.skipped.length > 0) && (
          <div className="mt-4 space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
            {generation.unscheduled.length > 0 && (
              <details open>
                <summary className="cursor-pointer font-semibold">{generation.unscheduled.length} offering(s) could not be scheduled automatically</summary>
                <ul className="mt-2 max-h-48 list-disc space-y-1 overflow-y-auto pl-5">
                  {generation.unscheduled.map(item => <li key={item.offering_id}>{item.course_code} · {item.section_code} — {item.reason}</li>)}
                </ul>
              </details>
            )}
            {generation.skipped.length > 0 && (
              <details>
                <summary className="cursor-pointer font-semibold">{generation.skipped.length} offering(s) skipped</summary>
                <ul className="mt-2 max-h-40 list-disc space-y-1 overflow-y-auto pl-5">
                  {generation.skipped.map(item => <li key={item.offering_id}>{item.course_code} · {item.section_code} — {item.reason}</li>)}
                </ul>
              </details>
            )}
          </div>
        )}
      </section>
      <section className="mb-6 overflow-hidden rounded-2xl border bg-white"><div className="p-5"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold">Published weekly sessions</h2><button type="button" onClick={() => { setSelected(current => ({ id: undefined, request: (current?.request ?? 0) + 1 })); setEditorOpen(true); }} className="rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-100">Schedule / Edit offering</button></div><div className="mt-3 grid gap-3 sm:grid-cols-3"><label className="text-xs text-slate-600">Search course, section or instructor<input value={query} onChange={e => setQuery(e.target.value)} className={input} /></label><label className="text-xs text-slate-600">Filter by day<select value={day} onChange={e => setDay(e.target.value)} className={input}><option value="">All days</option>{scheduleDays.map(d => <option key={d} value={d}>{displayDay(d)}</option>)}</select></label><label className="text-xs text-slate-600">Filter by room<select value={room} onChange={e => setRoom(e.target.value)} className={input}><option value="">All rooms</option>{data.rooms.map(r => <option key={r.room_id}>{r.room_number}</option>)}</select></label></div></div><div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-500"><tr>{["Course / section", "Session", "Day", "Time", "Room", "Instructor", "Action"].map((h, i) => <th key={i} className="px-4 py-3">{h}</th>)}</tr></thead><tbody>{filtered.map((m, i) => { const o = byId.get(Number(m.offering_id))!; return <tr key={m.meeting_id ?? i} className="border-t"><td className="p-4"><p className="font-medium">{o.course_code} · {o.section_code}</p><p className="text-xs text-slate-500">{o.course_title}</p></td><td className="p-4 capitalize">{m.session_type}</td><td className="p-4">{displayDay(m.day_of_week)}</td><td className="whitespace-nowrap p-4">{displayTime(m.start_time)}–{displayTime(m.end_time)}</td><td className="p-4">{m.room}</td><td className="p-4">{o.instructor_name}</td><td className="p-4"><button type="button" onClick={() => { setSelected(current => ({ id: Number(m.offering_id), request: (current?.request ?? 0) + 1 })); setEditorOpen(true); }} className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100">Edit offering</button></td></tr>; })}</tbody></table></div>{!filtered.length && <p className="p-6 text-center text-sm text-slate-500">{scheduled.length ? "No sessions match these filters." : "No published sessions yet. Use Auto-generate or Schedule / Edit offering to publish a complete offering schedule."}</p>}</section>
      {editorOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4" onClick={e => { if (e.target === e.currentTarget) setEditorOpen(false); }}>
          <div role="dialog" aria-modal="true" aria-label="Course offering schedule editor" className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <OfferingScheduleEditor offerings={data.offerings} meetings={data.meetings} rooms={data.rooms} roomsHref={`${basePath}/rooms`} onSaved={async () => { setMessage("Schedule published. Students and the assigned room kiosks will receive the updated sessions automatically."); await load(); }} selectedId={selected?.id} selectionVersion={selected?.request} onClose={() => setEditorOpen(false)} />
          </div>
        </div>
      )}
      </>}
      {!scheduleView && <>
      <div className="max-w-2xl">
        {settings && <form onSubmit={saveRules} className="rounded-2xl border bg-white p-5"><h2 className="font-semibold">Attendance rules</h2><p className="mt-2 text-xs leading-5 text-slate-500">Attendance closes at the earlier of the configured window or class end. A higher match threshold makes CompreFace matching stricter.</p><fieldset disabled={busy}>{([
          ["grace_minutes", "Grace period (minutes)", 0, 60, 1], ["attendance_window_minutes", "Attendance window (minutes)", 15, 480, 1], ["face_similarity_threshold", "CompreFace match threshold", .3, .9, .01], ["face_quality_threshold", "Liveness confidence", .4, .95, .01],
        ] as const).map(([key, label, min, max, step]) => <label key={key} className="mt-3 block text-sm">{label}<input required type="number" min={min} max={max} step={step} value={settings[key]} onChange={e => setSettings({ ...settings, [key]: Number(e.target.value) })} className={input} /></label>)}<button disabled={busy} className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-sm text-white disabled:opacity-50">{busy ? "Saving…" : "Save rules"}</button></fieldset></form>}
      </div>
      <section className="mt-6 rounded-2xl border bg-white p-5"><h2 className="font-semibold">Attendance sessions</h2><p className="mt-1 text-sm text-slate-500">Created automatically from published offering schedules. Updates every 15 seconds.</p><div className="mt-3 divide-y">{data.sessions.map(s => <div key={s.session_id} className="flex flex-wrap items-center justify-between gap-3 py-4"><div><p className="font-medium">{s.course_code} · {s.section_code} · {s.room}</p><p className="mt-1 text-sm text-slate-500">{s.session_date} · {displayTime(s.starts_at)}–{displayTime(s.ends_at)} · {s.checked_in} checked in</p><p className="text-xs text-slate-500">Check-in closes {displayTime(s.attendance_deadline)}</p></div><div className="flex flex-wrap items-center gap-3"><span className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${s.session_status === "active" ? "bg-emerald-50 text-emerald-800" : s.session_status === "paused" ? "bg-amber-50 text-amber-800" : "bg-slate-100 text-slate-600"}`}>{s.session_status}</span>{s.session_status !== "closed" && <><button disabled={busy} onClick={() => void setSession(s, s.session_status === "paused" ? "active" : "paused")} className="rounded-lg border px-3 py-2 text-sm disabled:opacity-50">{s.session_status === "paused" ? "Resume" : "Pause"}</button><button disabled={busy} onClick={() => { setClosing(s); setError(""); }} className="text-sm text-rose-700">Close</button></>}</div></div>)}</div>{!data.sessions.length && <p className="py-8 text-center text-sm text-slate-500">No sessions yet. An authorized room kiosk starts attendance when its scheduled class begins.</p>}</section>
      {role === "admin" && (
        <section className="mt-6 rounded-2xl border bg-white p-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-semibold">Student Face Profiles</h2>
              <p className="mt-1 text-sm text-slate-500">Students cannot revoke their own face profile once enrolled. Revoke a profile here to allow a student to re-enroll.</p>
            </div>
            <label className="w-full text-xs text-slate-600 sm:w-64">
              Search student
              <input value={faceQuery} onChange={e => setFaceQuery(e.target.value)} placeholder="Name, student #, or section" className={input} />
            </label>
          </div>
          <div className="mt-4 overflow-x-auto">
            {(() => {
              const profiles = (data.face_profiles ?? []).filter(p =>
                `${p.full_name} ${p.student_number ?? ""} ${p.section_code ?? ""} ${p.program_code ?? ""}`
                  .toLowerCase()
                  .includes(faceQuery.toLowerCase()),
              );
              if (!profiles.length) {
                return <p className="py-6 text-center text-sm text-slate-500">{data.face_profiles?.length ? "No face profiles match your search." : "No students have enrolled their face yet."}</p>;
              }
              return (
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs text-slate-500">
                    <tr>{["Student", "Section", "Status", "Updated", "Action"].map(h => <th key={h} className="px-4 py-3">{h}</th>)}</tr>
                  </thead>
                  <tbody>
                    {profiles.map(p => (
                      <tr key={p.student_user_id} className="border-t">
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900">{p.full_name}</p>
                          <p className="text-xs text-slate-500">{p.student_number ?? "No student number"}</p>
                        </td>
                        <td className="px-4 py-3 text-slate-700">{p.section_code ?? p.program_code ?? "—"}</td>
                        <td className="px-4 py-3">
                          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${p.template_status === "active" ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>
                            {p.template_status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500">{p.updated_at.slice(0, 16)}</td>
                        <td className="px-4 py-3">
                          {p.template_status === "active" ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => { setRevokingFace(p); setError(""); }}
                              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                            >
                              Revoke face profile
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400">Awaiting re-enrollment</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              );
            })()}
          </div>
        </section>
      )}
      </>}
      <p className="mt-4 text-xs text-slate-400">{updated ? `Last synchronized ${updated.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : "Waiting for synchronization"}</p>
    </>}
    <ActionConfirmation open={!!closing} title="Close this attendance session?" description="Students will no longer be able to check in for this session. Existing attendance records remain available." confirmLabel="Close session" danger busy={busy} error={error} onCancel={() => { setClosing(null); setError(""); }} onConfirm={async () => { if (closing) await setSession(closing, "closed"); }} />
    <ActionConfirmation open={!!revokingFace} title={`Revoke face profile for ${revokingFace?.full_name ?? "student"}?`} description="Their stored face template will be removed from the recognition service. Classroom kiosks will not recognize them until they complete face enrollment again. Existing attendance records remain intact." confirmLabel="Revoke face profile" danger busy={busy} error={error} onCancel={() => { setRevokingFace(null); setError(""); }} onConfirm={async () => { if (revokingFace) await revokeFaceProfile(revokingFace); }} />
    <ActionConfirmation open={confirmRegenerate} title="Regenerate all offering schedules?" description="This reassigns rooms and weekly time slots for all active-term offerings using the current room constraints and closes any superseded attendance sessions." confirmLabel="Regenerate all schedules" busy={busy} error={error} onCancel={() => { setConfirmRegenerate(false); setError(""); }} onConfirm={async () => { await generateSchedules(true); }} />
  </div></main></div>;
}

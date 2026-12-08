"use client";
import { FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, Plus, Trash2, X } from "lucide-react";
import { apiRequest } from "@/lib/attendance-api";
import { displayDay, durationLabel, effectiveSessionCategory, offeringProgramCode, roomEligibilityIssue, scheduleDays, scheduleDraftIssues, scheduleTotals, type Offering, type Room, type ScheduleMeeting } from "@/lib/scheduling-ui";
export type { Offering, Room, ScheduleMeeting } from "@/lib/scheduling-ui";
const input = "mt-1 w-full rounded-lg border border-slate-200 bg-white p-2.5 text-sm disabled:opacity-60";

export default function OfferingScheduleEditor({ offerings, meetings, rooms, onSaved, selectedId, selectionVersion, onClose, roomsHref = "/admin/rooms" }: { offerings: Offering[]; meetings: ScheduleMeeting[]; rooms: Room[]; onSaved: () => Promise<void>; selectedId?: number; selectionVersion?: number; onClose?: () => void; roomsHref?: string }) {
  const [id, setId] = useState(""); const [instructor, setInstructor] = useState("");
  const [rows, setRows] = useState<ScheduleMeeting[]>([]); const [dirty, setDirty] = useState(false);
  const [error, setError] = useState(""); const [message, setMessage] = useState(""); const [busy, setBusy] = useState(false);
  const offering = offerings.find(o => String(o.offering_id) === id);
  const selection = useRef<(value: string) => void>(() => {});
  selection.current = select;
  useEffect(() => {
    if (selectedId != null) selection.current(String(selectedId));
  }, [selectedId, selectionVersion]);
  useEffect(() => {
    if (dirty) return;
    setInstructor(offering?.instructor_name ?? "");
    setRows(meetings.filter(m => String(m.offering_id) === id).map(m => ({ ...m, start_time: m.start_time.slice(0, 5), end_time: m.end_time.slice(0, 5) })));
  }, [id, meetings, offering?.instructor_name, dirty]);
  useEffect(() => {
    if (!onClose) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) {
        event.preventDefault();
        if (dirty && !window.confirm("Discard your unsaved schedule changes?")) return;
        setDirty(false);
        onClose();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose, busy, dirty]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn); return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const allocated = offering?.lecture_minutes != null && offering?.laboratory_minutes != null;
  const issues = offering ? scheduleDraftIssues(offering, instructor, rows, rooms, offerings, meetings) : [];
  const totals = scheduleTotals(rows);
  function change(index: number, key: keyof ScheduleMeeting, value: string) {
    setDirty(true); setMessage(""); setError("");
    setRows(current => current.map((r, i) => i === index ? { ...r, [key]: value, ...(key === "session_type" && value === "laboratory" && !rooms.some(room => room.room_number === r.room && Number(room.is_laboratory)) ? { room: "" } : {}) } : r));
  }
  function select(value: string) {
    if (dirty && !window.confirm("Discard your unsaved schedule changes?")) return;
    setDirty(false); setId(value); setError(""); setMessage("");
  }
  function requestClose() {
    if (busy) return;
    if (dirty && !window.confirm("Discard your unsaved schedule changes?")) return;
    setDirty(false);
    onClose?.();
  }
  async function save(event: FormEvent) {
    event.preventDefault(); if (issues.length || !offering) return;
    setBusy(true); setError(""); setMessage("");
    try {
      await apiRequest("offering_schedule", { method: "POST", body: JSON.stringify({ offering_id: Number(id), instructor_name: instructor.trim(), meetings: rows }) });
      setDirty(false); setMessage("Schedule published. Students and the assigned room kiosks will receive the updated sessions automatically.");
      await onSaved();
      onClose?.();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to save schedule."); }
    finally { setBusy(false); }
  }
  return <form id="offering-schedule-editor" onSubmit={save} className={onClose ? "scroll-mt-5" : "mb-6 scroll-mt-5 rounded-2xl border bg-white p-5 shadow-sm"} aria-busy={busy}>
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-semibold">Course offering schedule</h2><div className="flex items-center gap-2">{offering && <span className={`rounded-full px-3 py-1 text-xs font-semibold ${dirty ? "bg-amber-50 text-amber-800" : Number(offering.schedule_published) ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>{dirty ? "Unsaved changes" : Number(offering.schedule_published) ? "Published" : "Unpublished"}</span>}{onClose && <button type="button" disabled={busy} aria-label="Close schedule editor" onClick={requestClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"><X size={18} /></button>}</div></div>
    <p className="mt-1 text-sm text-slate-500">Publish all weekly lecture and laboratory sessions together. Classes run from 7:00 AM to 6:00 PM.</p>
    {!rooms.length && <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Add rooms and confirm laboratory suitability in <Link href={roomsHref} className="font-semibold underline">Room Management</Link> before scheduling.</p>}
    <fieldset disabled={busy}>
      <label className="mt-4 block text-sm">Course and section<select required className={input} value={id} onChange={e => select(e.target.value)}><option value="">Choose an offering</option>{offerings.map(o => <option key={o.offering_id} value={o.offering_id}>{o.course_code} · {o.section_code} · {o.course_title}{Number(o.schedule_published) ? "" : " (unpublished)"}</option>)}</select></label>
      {offering && <><label className="mt-3 block text-sm">Instructor<input required maxLength={160} className={input} value={instructor} onChange={e => { setInstructor(e.target.value); setDirty(true); setMessage(""); }} /></label>
        <div className={`my-4 rounded-xl p-4 ${allocated ? "bg-blue-50 text-blue-950" : "bg-amber-50 text-amber-950"}`}>
          <p className="text-sm font-medium">{allocated ? "Course contact hours" : "Contact hours required"}</p>
          {allocated ? <div className="mt-3 grid gap-3 sm:grid-cols-2">{(["lecture", "laboratory"] as const).map(type => {
            const required = Number(offering[type === "lecture" ? "lecture_minutes" : "laboratory_minutes"]); const actual = totals[type];
            return <div key={type}><p className="flex items-center justify-between text-sm"><span>{displayDay(type)}</span><span className={actual === required ? "font-semibold text-emerald-800" : "font-semibold"}>{durationLabel(actual)} / {durationLabel(required)}</span></p><div className="mt-2 h-1.5 overflow-hidden rounded bg-blue-100"><div className={`h-full rounded ${actual > required ? "bg-rose-500" : actual === required ? "bg-emerald-500" : "bg-blue-500"}`} style={{ width: `${required ? Math.min(100, actual / required * 100) : actual ? 100 : 0}%` }} /></div><p className="mt-1 text-xs">{actual === required ? required ? "Allocation complete" : "No laboratory sessions required" : actual < required ? `${durationLabel(required - actual)} remaining` : `${durationLabel(actual - required)} over allocation`}</p></div>;
          })}</div> : <p className="mt-2 text-sm">The course contact hours are missing or invalid. Update the course catalog before publishing its schedule.</p>}
          <p className="mt-3 break-words text-xs">Reference: {offering.source_reference ?? "Shared course catalog"} · Program: {offeringProgramCode(offering) || "—"} · Category: {effectiveSessionCategory(offering, "lecture")}</p>
        </div>
        {!rows.length && <p className="mb-3 rounded-lg border border-dashed p-5 text-center text-sm text-slate-500">No weekly sessions yet. Add lecture and laboratory sessions to match the allocation above.</p>}
        <div className="space-y-3">{rows.map((r, index) => <fieldset key={r.meeting_id ?? `new-${index}`} className="rounded-xl border p-3"><legend className="px-1 text-xs font-semibold text-slate-500">Session {index + 1}</legend><div className="grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-6">
          <label className="text-sm">Session<select aria-label={`Session ${index + 1} type`} required className={input} value={r.session_type ?? ""} onChange={e => change(index, "session_type", e.target.value)}><option value="">Choose type</option><option value="lecture">Lecture</option>{Number(offering.laboratory_minutes) > 0 && <option value="laboratory">Laboratory</option>}</select></label>
          <label className="text-sm">Day<select aria-label={`Session ${index + 1} day`} className={input} value={r.day_of_week} onChange={e => change(index, "day_of_week", e.target.value)}>{scheduleDays.map(d => <option key={d} value={d}>{displayDay(d)}</option>)}</select></label>
          <label className="text-sm">Start<input aria-label={`Session ${index + 1} start`} required type="time" min="07:00" max="17:59" className={input} value={r.start_time} onChange={e => change(index, "start_time", e.target.value)} /></label>
          <label className="text-sm">End<input aria-label={`Session ${index + 1} end`} required type="time" min="07:01" max="18:00" className={input} value={r.end_time} onChange={e => change(index, "end_time", e.target.value)} /></label>
          <label className="text-sm">Room<select aria-label={`Session ${index + 1} room`} required className={input} value={r.room} onChange={e => change(index, "room", e.target.value)}><option value="">Choose room</option>{rooms.filter(room => room.room_number === r.room || roomEligibilityIssue(room, offering, r.session_type) === null).map(room => <option key={room.room_id} value={room.room_number}>{room.room_number}{room.room_name ? ` · ${room.room_name}` : Number(room.is_laboratory) ? " (laboratory)" : ""}{room.allowed_programs?.length ? ` · ${room.allowed_programs.join("/")}` : ""}{room.allowed_course_categories?.length ? ` · ${room.allowed_course_categories.join("/")}` : ""}</option>)}</select></label>
          <button type="button" aria-label={`Remove session ${index + 1}`} onClick={() => { setRows(current => current.filter((_, i) => i !== index)); setDirty(true); }} className="inline-flex items-center justify-center gap-2 rounded-lg border p-2.5 text-sm text-rose-700"><Trash2 size={15} />Remove</button>
        </div></fieldset>)}</div>
        <button type="button" disabled={!allocated} className="mt-4 inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm disabled:opacity-50" onClick={() => { setDirty(true); setRows(current => [...current, { offering_id: Number(id), session_type: totals.lecture >= Number(offering.lecture_minutes) && Number(offering.laboratory_minutes) > totals.laboratory ? "laboratory" : "lecture", day_of_week: "monday", start_time: "", end_time: "", room: "" }]); }}><Plus size={16} />Add session</button>
        {issues.length > 0 ? <div className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-950"><p className="flex items-center gap-2 font-medium"><AlertTriangle size={16} />Before publishing</p><ul className="mt-2 list-disc space-y-1 pl-5">{issues.map(issue => <li key={issue}>{issue}</li>)}</ul></div> : <p className="mt-4 flex items-center gap-2 text-sm text-emerald-800"><CheckCircle2 size={16} />Checklist totals and visible schedule checks pass. The server will verify all conflicts before saving.</p>}
        <div className="mt-4 flex flex-wrap gap-3"><button disabled={busy || issues.length > 0 || !allocated || !rooms.length} className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">{busy ? "Validating and publishing…" : "Validate and publish complete schedule"}</button>{dirty && <button type="button" onClick={() => { if (window.confirm("Discard your unsaved changes?")) { setDirty(false); setError(""); } }} className="rounded-lg border px-4 py-2 text-sm">Discard changes</button>}{onClose && <button type="button" disabled={busy} onClick={requestClose} className="rounded-lg border px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50">Close</button>}</div>
      </>}
    </fieldset>
    {error && <p role="alert" className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}{message && <p role="status" className="mt-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
  </form>;
}

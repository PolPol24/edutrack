"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Plus, X } from "lucide-react";
import { enrollmentRequest, semesterLabel } from "@/lib/enrollment";
import { displayDay, displayTime } from "@/lib/scheduling-ui";

type Student = { user_id: number; full_name: string; student_number: string; program_id: string; section_name: string | null };
type Course = { course_id: number; course_code: string; course_name: string; program_id: string };
type Section = { section_id: number; program_id: string; name: string };
type OfferingMeeting = { meeting_id: number; session_type: "lecture" | "laboratory"; day_of_week: string; start_time: string; end_time: string; room: string };
type Offering = { offering_id: number; section_id: number; course_id: number; course_code: string; section_name: string; offering_status: string; max_slots: number | null; enrolled: number; instructor_name: string | null; lecture_hours: number; laboratory_hours: number; course_type: "lecture_only" | "lecture_lab"; schedule_published?: boolean | number; meetings?: OfferingMeeting[] };
type Result = { result_id: number; course_code: string; academic_year_start: number; semester: number; result_status: string; instructor_name: string | null };
type PendingInstructor = { course_code: string; section: string };
type Catalog = { students: Student[]; courses: Course[]; sections: Section[]; offerings: Offering[]; results: Result[];
  term: { academic_year_start: number; semester: number } | null;
  checklists: { checklist_id: number; program_id: string; program_code: string; credit_threshold_basis: string }[] };
const field = "mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal";
const button = "rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50";

export default function EnrollmentManagement() {
  const [catalog, setCatalog] = useState<Catalog | null>(null); const [error, setError] = useState("");
  const [message, setMessage] = useState(""); const [busy, setBusy] = useState(false);
  const [pendingInstructors, setPendingInstructors] = useState<PendingInstructor[]>([]);
  const [studentId, setStudentId] = useState(""); const [sectionId, setSectionId] = useState("");
  const [courseId, setCourseId] = useState(""); const [slots, setSlots] = useState(""); const [offeringStatus, setOfferingStatus] = useState("open");
  const [offeringModalOpen, setOfferingModalOpen] = useState(false);
  const [editingOffering, setEditingOffering] = useState<Offering | null>(null);
  const load = useCallback(async () => {
    const data = await enrollmentRequest<Catalog>("/api/enrollment-management" + (studentId ? `?student_user_id=${encodeURIComponent(studentId)}` : "")); setCatalog(data);
  }, [studentId]);
  useEffect(() => { let active = true; void load().catch(reason => { if (active) setError(reason.message); }); return () => { active = false; }; }, [load]);
  useEffect(() => {
    if (!offeringModalOpen) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape" && !busy) setOfferingModalOpen(false); };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [offeringModalOpen, busy]);
  async function save(body: object): Promise<boolean> {
    if (busy) return false; setBusy(true); setError(""); setMessage("");
    try {
      const result = await enrollmentRequest<{ message: string; pending_instructors?: PendingInstructor[] }>("/api/enrollment-management", body);
      setMessage(result.message);
      setPendingInstructors(result.pending_instructors ?? []);
      await load();
      return true;
    }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to save enrollment data."); return false; }
    finally { setBusy(false); }
  }
  function openNewOfferingModal() {
    setEditingOffering(null);
    setSectionId("");
    setCourseId("");
    setSlots("");
    setOfferingStatus("open");
    setError("");
    setOfferingModalOpen(true);
  }
  function openManageOfferingModal(item: Offering) {
    setEditingOffering(item);
    setSectionId(String(item.section_id));
    setCourseId(String(item.course_id));
    setSlots(item.max_slots === null ? "" : String(item.max_slots));
    setOfferingStatus(item.offering_status);
    setError("");
    setOfferingModalOpen(true);
  }
  function recordResult(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const values = Object.fromEntries(new FormData(event.currentTarget));
    void save({ ...values, action: "result", student_user_id: studentId });
  }
  const student = catalog?.students.find(item => String(item.user_id) === studentId);
  const section = catalog?.sections.find(item => String(item.section_id) === sectionId);
  const resultCourses = catalog?.courses.filter(item => item.program_id === student?.program_id) ?? [];
  const offeringCourses = catalog?.courses.filter(item => item.program_id === section?.program_id) ?? [];
  return <div className="space-y-6">
    {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error} <button type="button" onClick={() => void load().then(() => setError("")).catch(reason => setError(reason.message))} className="underline">Reload</button></p>}
    {message && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">{message}</p>}
    {pendingInstructors.length > 0 && <details className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
      <summary className="cursor-pointer font-semibold">{pendingInstructors.length} {pendingInstructors.length === 1 ? "offering still needs" : "offerings still need"} an instructor</summary>
      <p className="mt-2">Add eligible instructors in the admin course catalog and prepare the offerings again.</p>
      <ul className="mt-2 max-h-40 list-disc overflow-y-auto pl-5">{pendingInstructors.map(item => <li key={`${item.section}:${item.course_code}`}>{item.section} · {item.course_code}</li>)}</ul>
    </details>}
    {!catalog && !error && <p role="status">Loading enrollment management…</p>}
    {catalog && <>
      <section className="rounded-2xl border bg-white p-5"><div className="flex flex-wrap items-center justify-between gap-4"><div><h2 className="font-semibold">Current enrollment term</h2><p className="mt-2 text-sm text-slate-600">{catalog.term ? `${catalog.term.academic_year_start}–${Number(catalog.term.academic_year_start) + 1} · ${semesterLabel(Number(catalog.term.semester))}` : "Ask the administrator to configure the academic term."}</p></div><button type="button" disabled={busy || !catalog.term || !catalog.sections.length} onClick={() => void save({ action: "prepare" })} className={button}>Prepare section offerings</button></div><p className="mt-3 text-sm text-slate-500">Prepare checklist subjects and assign an instructor from each course’s list. An instructor can teach up to three sections of the same course per term.</p></section>
      <section className="rounded-2xl border bg-white p-5"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Course offerings</h2><p className="mt-1 text-sm text-slate-500">Add an earlier-year subject for retakes or manage an existing offering’s capacity and status.</p></div><button type="button" disabled={busy || !catalog.term} onClick={openNewOfferingModal} className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"><Plus size={16} />Add offering</button></div>
        <div className="mt-5 max-h-96 overflow-auto"><table className="w-full min-w-[780px] text-left text-sm"><caption className="sr-only">Current-term course offerings</caption><thead><tr className="border-b"><th className="p-2">Section</th><th className="p-2">Course</th><th className="p-2">Instructor</th><th className="p-2">Lecture schedule</th><th className="p-2">Lab schedule</th><th className="p-2">Status</th><th className="p-2">Action</th></tr></thead><tbody>{catalog.offerings.map(item => {
          const meetings = item.meetings ?? [];
          const lectureMeetings = meetings.filter(m => m.session_type === "lecture");
          const labMeetings = meetings.filter(m => m.session_type === "laboratory");
          const hasLab = Number(item.laboratory_hours) > 0;
          return <tr key={item.offering_id} className="border-b align-top"><td className="p-2 whitespace-nowrap">{item.section_name}</td><td className="p-2 whitespace-nowrap">{item.course_code}</td><td className="p-2">{item.instructor_name ?? "Awaiting assignment"}</td><td className="p-2">{lectureMeetings.length ? <ul className="space-y-1">{lectureMeetings.map(m => <li key={m.meeting_id} className="whitespace-nowrap">{displayDay(m.day_of_week)} · {displayTime(m.start_time)}–{displayTime(m.end_time)} · <span className="font-medium text-slate-700">{m.room}</span></li>)}</ul> : <span className="text-slate-400">Not scheduled</span>}</td><td className="p-2">{labMeetings.length ? <ul className="space-y-1">{labMeetings.map(m => <li key={m.meeting_id} className="whitespace-nowrap">{displayDay(m.day_of_week)} · {displayTime(m.start_time)}–{displayTime(m.end_time)} · <span className="font-medium text-slate-700">{m.room}</span></li>)}</ul> : <span className="text-slate-400">{hasLab ? "Not scheduled" : "N/A"}</span>}</td><td className="p-2">{item.offering_status}</td><td className="p-2"><button type="button" disabled={busy} onClick={() => openManageOfferingModal(item)} className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-50">Manage</button></td></tr>;
        })}</tbody></table>{!catalog.offerings.length && <p className="py-5 text-sm text-slate-500">No offerings prepared yet.</p>}</div>
      </section>
      {offeringModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4" onClick={e => { if (e.target === e.currentTarget && !busy) setOfferingModalOpen(false); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="manage-offering-title" className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="manage-offering-title" className="text-lg font-semibold text-slate-900">{editingOffering ? `Manage ${editingOffering.course_code} · ${editingOffering.section_name}` : "Add course offering"}</h2>
                <p className="mt-1 text-sm text-slate-500">Blank capacity means no slot limit.</p>
              </div>
              <button type="button" disabled={busy} aria-label="Close modal" onClick={() => setOfferingModalOpen(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"><X size={18} /></button>
            </div>
            <form onSubmit={async event => { event.preventDefault(); const ok = await save({ action: "offering", section_id: sectionId, course_id: courseId, max_slots: slots, offering_status: offeringStatus }); if (ok) setOfferingModalOpen(false); }} className="mt-4 space-y-4">
              <label className="block text-sm font-medium">Teaching section<select required value={sectionId} onChange={event => { setSectionId(event.target.value); setCourseId(""); }} className={field}><option value="">Choose section</option>{catalog.sections.map(item => <option key={item.section_id} value={item.section_id}>{item.name}</option>)}</select></label>
              <label className="block text-sm font-medium">Course<select required value={courseId} onChange={event => setCourseId(event.target.value)} className={field}><option value="">Choose course</option>{offeringCourses.map(item => <option key={item.course_id} value={item.course_id}>{item.course_code} · {item.course_name}</option>)}</select></label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium">Maximum slots<input type="number" min="1" max="65535" value={slots} onChange={event => setSlots(event.target.value)} placeholder="No limit" className={field} /></label>
                <label className="block text-sm font-medium">Offering status<select value={offeringStatus} onChange={event => setOfferingStatus(event.target.value)} className={field}><option value="open">Open</option><option value="closed">Closed</option></select></label>
              </div>
              {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" disabled={busy} onClick={() => setOfferingModalOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">Cancel</button>
                <button type="submit" disabled={busy || !catalog.term} className={button}>{busy ? "Saving…" : "Save offering"}</button>
              </div>
            </form>
          </section>
        </div>
      )}
      <section className="rounded-2xl border bg-white p-5"><h2 className="font-semibold">Past academic results</h2><p className="mt-2 text-sm text-slate-500">Record verified outcomes from prior terms. Passing results satisfy prerequisites; unresolved failures can generate retakes. Corrections are audited.</p>
        <label className="mt-4 block max-w-xl text-sm font-medium">Student<select value={studentId} onChange={event => setStudentId(event.target.value)} className={field}><option value="">Choose student</option>{catalog.students.map(item => <option key={item.user_id} value={item.user_id}>{item.student_number} · {item.full_name} · {item.section_name ?? "No section"}</option>)}</select></label>
        <form onSubmit={recordResult} className="mt-4"><fieldset disabled={busy || !studentId || !catalog.term} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 disabled:opacity-50">
          <label className="text-sm font-medium">Course<select required name="course_id" className={field}><option value="">Choose course</option>{resultCourses.map(item => <option key={item.course_id} value={item.course_id}>{item.course_code} · {item.course_name}</option>)}</select></label>
          <label className="text-sm font-medium">Academic year starting year<input required name="academic_year_start" type="number" min="1900" max="9998" placeholder="2025" className={field} /></label>
          <label className="text-sm font-medium">Semester<select name="semester" className={field}><option value="1">First semester</option><option value="2">Second semester</option><option value="3">Midyear</option></select></label>
          <label className="text-sm font-medium">Result<select name="result_status" className={field}><option value="passed">Passed</option><option value="failed">Failed</option><option value="incomplete">Incomplete</option></select></label>
          <div className="sm:col-span-2 lg:col-span-4"><button type="submit" className={button}>Save verified result</button></div>
        </fieldset></form>
        {studentId && <div className="mt-5 overflow-auto"><table className="w-full text-left text-sm"><caption className="sr-only">Student academic outcomes</caption><thead><tr className="border-b"><th className="p-2">Course</th><th className="p-2">Instructor</th><th className="p-2">Term</th><th className="p-2">Result</th></tr></thead><tbody>{catalog.results.map(item => <tr key={item.result_id} className="border-b"><td className="p-2">{item.course_code}</td><td className="p-2">{item.instructor_name ?? "—"}</td><td className="p-2">{item.academic_year_start}–{Number(item.academic_year_start) + 1} · {semesterLabel(Number(item.semester))}</td><td className="p-2">{item.result_status}</td></tr>)}</tbody></table>{!catalog.results.length && <p className="py-4 text-sm text-slate-500">No past results recorded.</p>}</div>}
      </section>
      <section className="rounded-2xl border bg-white p-5"><h2 className="font-semibold">Credit percentage requirements</h2><p className="mt-2 text-sm text-slate-500">The checklist’s “units taken” rule uses distinct prior attempted courses by default. Change to passed credits if required by the approved institutional policy. Current-term subjects never count toward this threshold.</p><div className="mt-4 grid gap-4 sm:grid-cols-2">{catalog.checklists.map(item => <form key={item.checklist_id} onSubmit={event => { event.preventDefault(); void save({ action: "threshold", program_id: item.program_id, credit_threshold_basis: new FormData(event.currentTarget).get("basis") }); }} className="rounded-xl border p-4"><label className="text-sm font-medium">{item.program_code}<select name="basis" defaultValue={item.credit_threshold_basis} className={field}><option value="attempted">Prior attempted credits</option><option value="passed">Prior passed credits</option></select></label><button type="submit" disabled={busy} className={button + " mt-3"}>Save policy</button></form>)}</div></section>
    </>}
  </div>;
}

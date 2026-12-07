"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import SuccessToast, { prepareToastSound } from "@/components/success-toast";
export default function AcademicConfiguration() {
 const [year,setYear] = useState(""); const [semester,setSemester] = useState("");
 const [savedTerm,setSavedTerm] = useState<{year:number;semester:number} | null>(null);
 const [course,setCourse] = useState("ongoing"); const [admission,setAdmission] = useState("ongoing");
 const [gradeSubmissionOpen, setGradeSubmissionOpen] = useState(false);
 const [loaded,setLoaded] = useState(false); const [saving,setSaving] = useState(false);
 const [error,setError] = useState(""); const [message,setMessage] = useState("");
 const [advanceError, setAdvanceError] = useState("");
 const advanceDialog = useRef<HTMLDialogElement>(null);
 async function load() {
  setError("");
  try { const r = await fetch("/api/academic-settings", {cache:"no-store"}); const data = await r.json(); if (!r.ok) throw new Error(data.error); setYear(data.settings.academic_year_start?.toString() ?? ""); setSemester(data.settings.semester?.toString() ?? ""); setSavedTerm(data.settings.academic_year_start && data.settings.semester ? {year:data.settings.academic_year_start,semester:data.settings.semester} : null); setCourse(data.settings.course_enrollment_status); setAdmission(data.settings.admission_status); setGradeSubmissionOpen(data.settings.grade_submission_open); setLoaded(true); }
  catch { setError("Unable to load academic settings. Please retry."); }
 }
 useEffect(() => { void load(); }, []);
 function reviewAdvance() {
  setAdvanceError("");
  advanceDialog.current?.showModal();
 }
 async function save(e: FormEvent<HTMLFormElement>) {
  e.preventDefault();
  if (saving) return;
  if (savedTerm?.semester === 3 && Number(year) === savedTerm.year + 1 && Number(semester) === 1) {
   reviewAdvance();
   return;
  }
  prepareToastSound(); setSaving(true); setError(""); setMessage("");
  try { const r=await fetch("/api/academic-settings", {method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({academic_year_start:Number(year),semester:Number(semester)})}); const data=await r.json(); if(!r.ok) throw new Error(data.error); setSavedTerm({year:data.settings.academic_year_start,semester:data.settings.semester}); setMessage("Academic settings saved."); }
  catch(e) { setError(e instanceof Error ? e.message : "Unable to save settings."); } finally {setSaving(false);}
 }
 async function savePeriods(e: FormEvent<HTMLFormElement>) {
  e.preventDefault(); if (saving) return; prepareToastSound(); setSaving(true); setError(""); setMessage("");
  try { const r=await fetch("/api/academic-settings", {method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({course_enrollment_status:course,admission_status:admission,grade_submission_open:gradeSubmissionOpen})}); const data=await r.json(); if(!r.ok) throw new Error(data.error); setMessage("Enrollment, admission, and grade submission settings saved."); }
  catch(e) { setError(e instanceof Error ? e.message : "Unable to save settings."); } finally {setSaving(false);}
 }
 async function advanceTerm() {
  if (saving || !savedTerm) return;
  prepareToastSound(); setSaving(true); setError(""); setAdvanceError(""); setMessage("");
  try {
   const r=await fetch("/api/academic-settings", {method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"advance_term",expected_year:savedTerm.year,expected_semester:savedTerm.semester})});
   const data=await r.json(); if(!r.ok) throw new Error(data.error);
   setYear(String(data.settings.academic_year_start)); setSemester(String(data.settings.semester));
   setSavedTerm({year:data.settings.academic_year_start,semester:data.settings.semester});
   setCourse(data.settings.course_enrollment_status);
   setAdmission(data.settings.admission_status);
   setGradeSubmissionOpen(data.settings.grade_submission_open);
   const count = data.incomplete_grades_created ?? 0;
   const summary = count ? `${count} ungraded ${count === 1 ? "course was" : "courses were"} marked INC.` : "No courses needed INC grades.";
   const promotion = typeof data.students_promoted === "number"
     ? ` ${data.students_promoted} ${data.students_promoted === 1 ? "student advanced" : "students advanced"} a year.` : "";
   advanceDialog.current?.close();
   setMessage(`Academic term advanced. ${summary}${promotion}`);
  } catch(e) { setAdvanceError(e instanceof Error ? e.message : "Unable to advance term."); } finally {setSaving(false);}
 }
 const nextYear = savedTerm ? savedTerm.year + (savedTerm.semester === 3 ? 1 : 0) : null;
 const nextSemester = savedTerm ? savedTerm.semester % 3 + 1 : null;
 const termName = (value:number) => value === 1 ? "First semester" : value === 2 ? "Second semester" : "Midyear";
 const field="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5";
 return <><form onSubmit={save} className="max-w-2xl space-y-5 rounded-2xl border bg-white p-6">
 <div><h2 className="font-semibold">Current academic term</h2><p className="mt-2 text-sm text-slate-600">These settings appear on student and registrar dashboards. Advancing from midyear to the next academic year requires confirmation.</p></div>
 {error && <p role="alert" className="text-sm text-rose-700">{error} {!loaded && <button type="button" onClick={load} className="underline">Retry</button>}</p>}
 <fieldset disabled={!loaded || saving} className="space-y-5 disabled:opacity-60">
 <label className="block text-sm font-medium">Academic year starting year <span className="text-rose-600">*</span><input required type="number" min="1900" max="9998" step="1" value={year} onChange={e=>setYear(e.target.value)} placeholder="2026" className={field}/><span className="mt-2 block text-sm font-normal text-slate-500">{year ? "Academic year: " + year + "–" + (Number(year)+1) : "Enter the first year, for example 2026 for 2026–2027."}</span></label>
 <label className="block text-sm font-medium">Semester <span className="text-rose-600">*</span><select required value={semester} onChange={e=>setSemester(e.target.value)} className={field}><option value="">Select semester</option><option value="1">First semester</option><option value="2">Second semester</option><option value="3">Midyear</option></select></label>
 <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white">{saving ? "Saving…" : "Save configuration"}</button>
 </fieldset>
 <div className="border-t pt-5">
 <h3 className="text-sm font-semibold">Advance progressively</h3>
 <p className="mt-2 text-sm text-slate-600">{savedTerm ? "Saved term: " + savedTerm.year + "–" + (savedTerm.year+1) + " · " + termName(savedTerm.semester) : "Save an initial academic year and semester to enable automatic advancement."}</p>
 {savedTerm && <p className="mt-1 text-sm text-slate-600">Next term: {nextYear}–{nextYear!+1} · {termName(nextSemester!)}</p>}
 <button type="button" disabled={!loaded || saving || !savedTerm || nextYear! > 9998} onClick={reviewAdvance} className="mt-3 rounded-lg border border-blue-600 px-4 py-2.5 text-sm font-semibold text-blue-700 disabled:opacity-50">Advance to next term</button>
 </div></form>
 <form onSubmit={savePeriods} className="mt-6 max-w-2xl space-y-5 rounded-2xl border bg-white p-6">
 <h2 className="font-semibold">Enrollment, admission, and grading</h2>
 <fieldset disabled={!loaded || saving} className="space-y-5 disabled:opacity-60">
 <label className="block text-sm font-medium">Course enrollment status<select value={course} onChange={e=>setCourse(e.target.value)} className={field}><option value="ongoing">Open</option><option value="closed">Closed</option></select><span className="mt-2 block text-sm font-normal text-slate-500">Controls automatic curriculum enrollment and student confirmation. Separate from freshman admission.</span></label>
 <label className="block text-sm font-medium">Freshman admission status<select value={admission} onChange={e=>setAdmission(e.target.value)} className={field}><option value="ongoing">Ongoing</option><option value="closed">Closed</option></select><span className="mt-2 block text-sm font-normal text-slate-500">Closing admission blocks new applications. Existing applicants can still sign in and submit requested revisions.</span></label>
 <label className="block text-sm font-medium">Faculty grade submission<select value={gradeSubmissionOpen ? "open" : "closed"} onChange={e => setGradeSubmissionOpen(e.target.value === "open")} className={field}><option value="closed">Closed</option><option value="open">Open</option></select><span className="mt-2 block text-sm font-normal text-slate-500">Allows the registrar to submit grades and resolve incomplete results.</span></label>
 <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white">{saving ? "Saving…" : "Save period settings"}</button>
 </fieldset></form>
 <dialog ref={advanceDialog} aria-labelledby="advance-term-title" aria-describedby="advance-term-impact" onCancel={event => { if (saving) event.preventDefault(); }} className="m-auto w-11/12 max-w-md rounded-2xl border bg-white p-6 shadow-xl backdrop:bg-slate-950/50">
   <h2 id="advance-term-title" className="text-lg font-semibold">Advance to the next term?</h2>
   {nextYear !== null && nextSemester !== null && <p className="mt-2 text-sm font-medium">{nextYear}–{nextYear + 1} · {termName(nextSemester)}</p>}
   <div id="advance-term-impact" className="mt-3 space-y-2 text-sm text-slate-600">
     <p>All ungraded enrollments in the current term will be marked INC.</p>
     <p>Course enrollment will open, freshman admission will be set to Ongoing, and faculty grade submission will close.</p>
     {savedTerm?.semester === 3 && <p>Students in Years 1–3 will advance one year with their section letter. Year 4 students will stay in Year 4.</p>}
   </div>
   {advanceError && <p role="alert" className="mt-4 text-sm text-rose-700">{advanceError}</p>}
   <div className="mt-6 flex justify-end gap-3">
     <button type="button" autoFocus disabled={saving} onClick={() => advanceDialog.current?.close()} className="rounded-lg border px-4 py-2 text-sm font-medium">Cancel</button>
     <button type="button" disabled={saving} onClick={() => void advanceTerm()} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{saving ? "Advancing…" : "Confirm advance"}</button>
   </div>
 </dialog>
 <SuccessToast message={message} onDismiss={()=>setMessage("")} /></>;
}

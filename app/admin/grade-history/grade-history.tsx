"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { enrollmentRequest, semesterLabel } from "@/lib/enrollment";
import SuccessToast, { prepareToastSound } from "@/components/success-toast";

type Student = { student_id: number; student_number: string; name: string; program_code: string | null; section_name: string | null };
type Term = { term_id: number; academic_year_start: number; semester: number };
type Course = { course_id: number; course_code: string; course_name: string };
type Result = Course & Term & {
  result_id: number; final_grade: string | null; result_status: string; recorded_at: string; year_level: number | null; instructor_name: string | null;
};
type History = { students: Student[]; student: Student | null; terms: Term[]; courses: Course[]; grades: Record<string, string>; results: Result[] };
type Action = { kind: "edit"; row: Result };
const button = "rounded-lg border px-3 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-50";
const field = "mt-1 block w-full rounded-lg border bg-white px-3 py-2 font-normal";
const termLabel = (term: Term) => `${term.academic_year_start}–${Number(term.academic_year_start) + 1} · ${semesterLabel(Number(term.semester))}`;

export default function GradeHistory() {
  const [data, setData] = useState<History | null>(null);
  const [studentId, setStudentId] = useState("");
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [message, setMessage] = useState("");
  const [action, setAction] = useState<Action | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const dismissMessage = useCallback(() => setMessage(""), []);
  const url = `/api/grades?view=history${studentId ? `&student_id=${encodeURIComponent(studentId)}` : ""}`;

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    enrollmentRequest<History>(url).then(next => { if (active) setData(next); })
      .catch(reason => { if (active) setError(reason instanceof Error ? reason.message : "Could not load grade history."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [url]);

  function open(next: Action) {
    setAction(next);
    setSaveError("");
    setMessage("");
    dialog.current?.showModal();
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!action || saving) return;
    const form = new FormData(event.currentTarget);
    const payload = {
      result_id: action.row.result_id,
      expected_grade: action.row.final_grade,
      expected_remark: action.row.result_status,
      expected_recorded_at: action.row.recorded_at,
    };
    prepareToastSound();
    setSaving(true);
    setSaveError("");
    try {
      await enrollmentRequest("/api/grades?view=history", {
        action: "history_edit",
        student_id: Number(studentId),
        ...payload,
        grade: form.get("grade"),
      });
      setMessage("Grade history updated.");
      dialog.current?.close();
      setAction(null);
      setLoading(true);
      try { setData(await enrollmentRequest<History>(url)); }
      catch { setError("The grade was saved. Refresh this page to reload the history."); }
      finally { setLoading(false); }
    } catch (reason) {
      setSaveError(reason instanceof Error ? reason.message : "Could not save grade history.");
    } finally { setSaving(false); }
  }

  const search = query.trim().toLowerCase();
  const students = data?.students.filter(student => [student.name, student.student_number, student.program_code, student.section_name]
    .some(value => value?.toLowerCase().includes(search))) ?? [];
  const years = new Map<number, Map<string, Result[]>>();
  for (const result of data?.results ?? []) {
    const year = Number(result.year_level);
    const terms = years.get(year) ?? new Map<string, Result[]>();
    const key = `${result.academic_year_start}:${result.semester}`;
    terms.set(key, [...(terms.get(key) ?? []), result]);
    years.set(year, terms);
  }

  return <div className="max-w-6xl space-y-4">
    <div className="grid gap-4 rounded-2xl border bg-white p-5 sm:grid-cols-2">
      <label className="text-sm font-medium">Find student<input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Name, student number, program, or section" className={field} disabled={saving} /></label>
      <label className="text-sm font-medium">Student<select value={studentId} disabled={saving || !data} onChange={event => { setStudentId(event.target.value); setMessage(""); }} className={field}>
        <option value="">Select student</option>
        {data?.student && !students.some(item => item.student_id === data.student?.student_id) && <option value={data.student.student_id}>{data.student.student_number} · {data.student.name}</option>}
        {students.map(student => <option key={student.student_id} value={student.student_id}>{student.student_number} · {student.name} · {student.section_name ?? student.program_code ?? "Unassigned"}</option>)}
      </select></label>
      {data && !students.length && <p className="text-sm text-slate-500">No students match your search.</p>}
    </div>
    {error && <p role="alert" className="rounded-lg bg-rose-50 p-4 text-sm text-rose-800">{error}</p>}
    {loading ? <p role="status">Loading grade history…</p> : data?.student ? <>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-white p-5">
        <div><h2 className="font-semibold">{data.student.name}</h2><p className="mt-1 text-sm text-slate-600">{data.student.student_number} · {data.student.section_name ?? data.student.program_code ?? "Unassigned"}</p>
          <p className="mt-2 text-sm text-slate-600">Grade history is edit-only. Administrators can only edit grades for courses already credited to the student; all changes are recorded.</p></div>
      </div>
      {!data.results.length && <p className="rounded-2xl border bg-white p-5 text-sm text-slate-600">No credited grade history recorded for this student.</p>}
      {Array.from(years).sort(([a], [b]) => (a || 5) - (b || 5)).map(([year, terms]) => <details key={year} open className="overflow-hidden rounded-2xl border bg-white">
        <summary className="cursor-pointer px-5 py-4 font-semibold">{year ? `Year ${year}` : "Year level unavailable"}</summary>
        <div className="space-y-3 border-t p-4">{Array.from(terms, ([key, rows]) => <details key={key} open className="overflow-hidden rounded-xl border">
          <summary className="cursor-pointer px-4 py-3 text-sm font-medium">{termLabel(rows[0])}</summary>
          <div className="overflow-x-auto border-t"><table className="w-full min-w-[600px] text-left text-sm">
            <thead className="bg-slate-50 text-slate-600"><tr><th scope="col" className="p-3">Course code</th><th scope="col" className="p-3">Course name</th><th scope="col" className="p-3">Instructor</th><th scope="col" className="p-3">Grade</th><th scope="col" className="p-3">Remark</th><th scope="col" className="p-3">Actions</th></tr></thead>
            <tbody className="divide-y">{rows.map(row => <tr key={row.result_id}>
              <th scope="row" className="p-3 font-medium">{row.course_code}</th><td className="p-3">{row.course_name}</td>
              <td className="p-3">{row.instructor_name ?? "—"}</td><td className="p-3">{row.final_grade ?? "Not recorded"}</td><td className="p-3">{row.result_status.toUpperCase()}</td>
              <td className="p-3">{row.final_grade ? <button type="button" disabled={saving} onClick={() => open({ kind: "edit", row })} className={button}>Edit</button> : <span className="text-slate-500">Not credited</span>}</td>
            </tr>)}</tbody>
          </table></div>
        </details>)}</div>
      </details>)}
    </> : <p className="rounded-2xl border bg-white p-5 text-sm text-slate-600">Select a student to review and edit their grade history.</p>}

    <dialog ref={dialog} onClose={() => setAction(null)} onCancel={event => { if (saving) event.preventDefault(); }} aria-labelledby="history-dialog-title" className="m-auto max-h-[85vh] w-[94%] max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl backdrop:bg-slate-950/50">
      {action && <form onSubmit={save} className="space-y-4">
        <h2 id="history-dialog-title" className="text-lg font-semibold">Edit grade</h2>
        <p className="text-sm text-slate-600">{data?.student?.name} · {action.row.course_code} · {termLabel(action.row)}</p>
        <label className="block text-sm font-medium">Grade<select name="grade" required disabled={saving} defaultValue={action.row.final_grade ?? ""} className={field}>
          <option value="">Select grade</option>{Object.entries(data?.grades ?? {}).map(([grade, remark]) => <option key={grade} value={grade}>{grade} · {remark.toUpperCase()}</option>)}
        </select></label>
        {saveError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{saveError}</p>}
        <div className="flex justify-end gap-3"><button type="button" disabled={saving} onClick={() => dialog.current?.close()} className={button}>Cancel</button>
          <button type="submit" disabled={saving} className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{saving ? "Saving…" : "Save grade"}</button></div>
      </form>}
    </dialog>
    <SuccessToast message={message} onDismiss={dismissMessage} />
  </div>;
}

"use client";

import { ChevronDown, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { enrollmentRequest, semesterLabel } from "@/lib/enrollment";
import SuccessToast, { prepareToastSound } from "@/components/success-toast";

type Student = { student_id: number; student_number: string; name: string };
type Section = {
  section_id: number; section_name: string; year_level: number; program_id: string;
  program_code: string; program_name: string; students: Student[];
};
type Term = { term_id: number; academic_year_start: number; semester: number };
type GradeRow = {
  enrollment_id: number; status: "approved" | "graded"; section_id: number; student_id: number;
  course_code: string; course_name: string; teaching_section: string;
  final_grade: string | null; result_status: string | null; academic_year_start: number; semester: number; instructor_name: string | null;
};
type Roster = { open: boolean; term: Term | null; terms: Term[]; grades: Record<string, string>; sections: Section[]; rows: GradeRow[] };
type SavedGrade = { grade: string | null; remark: string | null; status: GradeRow["status"] };
type GradeAction = "submit" | "edit" | "remove";

const button = "rounded-lg border px-3 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-50";
const primaryButton = "rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50";
const termLabel = (term: { academic_year_start: number; semester: number }) =>
  `${term.academic_year_start}–${Number(term.academic_year_start) + 1} · ${semesterLabel(Number(term.semester))}`;

export default function GradeRoster({ canCorrect }: { canCorrect: boolean }) {
  const [roster, setRoster] = useState<Roster | null>(null);
  const [termId, setTermId] = useState("");
  const [sectionId, setSectionId] = useState<number | null>(null);
  const [studentId, setStudentId] = useState<number | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [removing, setRemoving] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [gradeError, setGradeError] = useState("");
  const [message, setMessage] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const dismissMessage = useCallback(() => setMessage(""), []);

  const load = useCallback(async (signal?: AbortSignal) => {
    const url = termId ? `/api/grades?term_id=${encodeURIComponent(termId)}` : "/api/grades";
    setLoadError("");
    try {
      const next = await enrollmentRequest<Roster>(url);
      if (!signal?.aborted) setRoster(next);
    } catch (reason) {
      if (!signal?.aborted) setLoadError(reason instanceof Error ? reason.message : "Could not load grades.");
    }
  }, [termId]);
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const section = roster?.sections.find(item => item.section_id === sectionId);
  const student = section?.students.find(item => item.student_id === studentId);
  const courses = roster?.rows.filter(row => row.section_id === sectionId && row.student_id === studentId) ?? [];
  const programs = new Map<string, { code: string; name: string; sections: Section[] }>();
  for (const item of roster?.sections ?? []) {
    const program = programs.get(item.program_id) ?? { code: item.program_code, name: item.program_name, sections: [] };
    program.sections.push(item);
    programs.set(item.program_id, program);
  }

  function openGrades(id: number) {
    setStudentId(id);
    setEditing(null);
    setRemoving(null);
    setGradeError("");
    setMessage("");
    dialog.current?.showModal();
  }

  async function save(row: GradeRow, action: GradeAction, grade?: FormDataEntryValue | null) {
    if (saving) return;
    prepareToastSound();
    setSaving(true);
    setGradeError("");
    setMessage("");
    try {
      const result = await enrollmentRequest<SavedGrade>("/api/grades", {
        action, enrollment_id: row.enrollment_id, grade, expected_grade: row.final_grade,
      });
      setRoster(current => current && ({ ...current, rows: current.rows.map(item => item.enrollment_id === row.enrollment_id
        ? { ...item, final_grade: result.grade, result_status: result.remark, status: result.status }
        : item) }));
      setMessage(action === "remove" ? `${row.course_code} grade removed.` : `${row.course_code} grade saved.`);
      setEditing(null);
      setRemoving(null);
    } catch (reason) {
      setGradeError(reason instanceof Error ? reason.message : "Could not save the grade.");
      setEditing(null);
      setRemoving(null);
      await load();
    } finally { setSaving(false); }
  }

  function submit(event: FormEvent<HTMLFormElement>, row: GradeRow, action: "edit" | "submit") {
    event.preventDefault();
    void save(row, action, new FormData(event.currentTarget).get("grade"));
  }

  return <div className="max-w-6xl space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-white p-5">
      <div><p className="font-semibold">{roster ? `Grade submission is ${roster.open ? "open" : "closed"}` : "Grade submission"}</p>
        {roster?.term && <p className="mt-1 text-sm text-slate-600">{termLabel(roster.term)}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {canCorrect && <Link href="/admin/grade-history" className={button}>Manage grade history</Link>}
        {canCorrect && !!roster?.terms.length && <label className="flex items-center gap-2 text-sm font-medium">Term
          <select value={roster.term?.term_id ?? ""} onChange={event => { setRoster(null); setSectionId(null); setTermId(event.target.value); }} className="rounded-lg border bg-white px-3 py-2">
            {roster.terms.map(term => <option key={term.term_id} value={term.term_id}>{termLabel(term)}</option>)}
          </select>
        </label>}
        <button type="button" onClick={() => void load()} disabled={saving} className={button}>Refresh</button>
      </div>
    </div>
    {loadError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{loadError}</p>}
    {!roster && !loadError && <p role="status">Loading program sections…</p>}
    {roster && !programs.size && <p className="rounded-xl border bg-white p-5 text-sm text-slate-600">No sections to display for this term.</p>}

    {section ? <>
      <button type="button" onClick={() => setSectionId(null)} className={button}>← Back to sections</button>
      <article aria-labelledby="grades-masterlist-title" className="mx-auto min-h-[420px] max-w-4xl border border-slate-300 bg-white px-5 py-8 shadow-sm sm:px-12 sm:py-10">
        <header className="border-b-2 border-slate-900 pb-6 text-center">
          <p className="text-sm font-bold uppercase tracking-[0.2em]">EduTrack</p>
          <h2 id="grades-masterlist-title" className="mt-4 font-serif text-3xl font-bold uppercase tracking-wide">Class Masterlist</h2>
          <p className="mt-3 font-semibold">{section.program_name}</p>
          <p className="mt-1 text-sm">Section {section.section_name} · Year {section.year_level}</p>
        </header>
        <div className="mt-6 overflow-x-auto"><table className="w-full min-w-[410px] border-collapse text-left text-sm">
          <thead><tr className="border-y-2 border-slate-800 bg-slate-50">
            <th scope="col" className="border-x border-slate-300 px-3 py-3">Student number</th>
            <th scope="col" className="border-r border-slate-300 px-3 py-3">Student name</th>
            <th scope="col" className="border-r border-slate-300 px-3 py-3 text-right">Grades</th>
          </tr></thead>
          <tbody>{section.students.map(member => <tr key={member.student_id} className="border-b border-slate-300">
            <td className="border-x border-slate-300 px-3 py-3 font-mono text-xs">{member.student_number}</td>
            <th scope="row" className="border-r border-slate-300 px-3 py-3 font-medium">{member.name}</th>
            <td className="border-r border-slate-300 px-3 py-3 text-right"><button type="button" aria-label={`View grades for ${member.name}`} onClick={() => openGrades(member.student_id)} className={button}>View grades</button></td>
          </tr>)}{!section.students.length && <tr><td colSpan={3} className="border border-slate-300 p-8 text-center text-slate-500">No students on this masterlist.</td></tr>}</tbody>
        </table></div>
        <p className="mt-5 text-sm text-slate-600">Total students {section.students.length}</p>
      </article>
    </> : Array.from(programs, ([id, program]) => <details key={id} className="group rounded-2xl border bg-white">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 px-5 py-4 font-semibold">
        <ChevronDown size={18} aria-hidden="true" className="-rotate-90 text-slate-500 group-open:rotate-0" />
        {program.code}<span className="text-sm font-normal text-slate-600">{program.name}</span>
      </summary>
      <ul className="divide-y border-t">{program.sections.map(item => <li key={item.section_id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
        <p className="text-sm font-medium">{item.section_name} <span className="ml-2 font-normal text-slate-500">{item.students.length} {item.students.length === 1 ? "student" : "students"}</span></p>
        <button type="button" aria-label={`Open masterlist for ${item.section_name}`} onClick={() => setSectionId(item.section_id)} className={button}>Open masterlist</button>
      </li>)}</ul>
    </details>)}

    <dialog ref={dialog} onCancel={event => { if (saving) event.preventDefault(); }} aria-labelledby="student-grade-title" className="m-auto max-h-[85vh] w-[94%] max-w-4xl overflow-y-auto rounded-2xl border bg-white p-0 shadow-2xl backdrop:bg-slate-950/50">
      <header className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b bg-white px-5 py-4">
        <div><h2 id="student-grade-title" className="text-lg font-semibold">{student ? `Grades for ${student.name}` : "Student grades"}</h2>
          {student && <p className="mt-1 text-sm text-slate-600">{student.student_number} · {section?.section_name}</p>}
        </div>
        <button type="button" autoFocus aria-label="Close grades" disabled={saving} onClick={() => dialog.current?.close()} className={button}><X size={18} /></button>
      </header>
      <div className="space-y-3 px-5 py-4">
        {gradeError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{gradeError}</p>}
        {courses.length === 0 ? <p className="py-5 text-sm text-slate-600">No confirmed course enrollments to display for this student.</p> :
          <div className="overflow-x-auto"><table className="w-full min-w-[575px] text-left text-sm">
            <caption className="sr-only">{student?.name} course grades</caption>
            <thead className="border-b text-slate-600"><tr><th scope="col" className="p-3">Course</th><th scope="col" className="p-3">Instructor</th><th scope="col" className="p-3">Grade</th><th scope="col" className="p-3">Remark</th><th scope="col" className="p-3">Action</th></tr></thead>
            <tbody className="divide-y">{courses.map(row => {
              const removingGrade = removing === row.enrollment_id;
              const editingGrade = editing === row.enrollment_id;
              const canSubmit = !canCorrect && roster?.open && row.status === "approved";
              return <tr key={row.enrollment_id}>
                <th scope="row" className="p-3 font-medium">{row.course_code} · {row.course_name}
                  <span className="mt-1 block font-normal text-slate-500">{termLabel(row)}{row.teaching_section !== section?.section_name ? ` · ${row.teaching_section}` : ""}</span>
                </th>
                <td className="p-3">{row.instructor_name ?? "—"}</td>
                <td className="p-3">{row.final_grade ?? "—"}</td><td className="p-3">{row.result_status?.toUpperCase() ?? "—"}</td>
                <td className="p-3">{removingGrade ? <div className="space-y-2">
                  <p className="text-rose-800">Remove {row.final_grade} and reopen this enrollment?</p>
                  <div className="flex flex-wrap gap-2"><button type="button" disabled={saving} onClick={() => void save(row, "remove")} className="rounded-lg bg-rose-700 px-3 py-2 font-semibold text-white disabled:opacity-50">Remove grade</button>
                    <button type="button" disabled={saving} onClick={() => setRemoving(null)} className={button}>Cancel</button></div>
                </div> : editingGrade || canSubmit ? <form onSubmit={event => submit(event, row, editingGrade ? "edit" : "submit")} className="flex flex-wrap items-center gap-2">
                  <select name="grade" defaultValue={editingGrade ? row.final_grade ?? "" : ""} required disabled={saving} aria-label={`Grade for ${row.course_code}`} className="rounded-lg border bg-white px-2 py-2">
                    <option value="">Select grade</option>{Object.entries(roster?.grades ?? {}).map(([grade, remark]) => <option key={grade} value={grade}>{grade} · {remark.toUpperCase()}</option>)}
                  </select><button type="submit" className={primaryButton} disabled={saving}>Save grade</button>
                  {editingGrade && <button type="button" disabled={saving} onClick={() => setEditing(null)} className={button}>Cancel</button>}
                </form> : canCorrect && row.final_grade ? <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={saving} onClick={() => { setRemoving(null); setEditing(row.enrollment_id); }} className={button}>Edit</button>
                  <button type="button" disabled={saving} onClick={() => { setEditing(null); setRemoving(row.enrollment_id); }} className={`${button} text-rose-700`}>Remove</button>
                </div> : <span className="text-slate-500">{row.final_grade ? "Submitted" : canCorrect ? "No grade to correct" : "Submission closed"}</span>}</td>
              </tr>;
            })}</tbody>
          </table></div>}
      </div>
      <SuccessToast message={message} onDismiss={dismissMessage} />
    </dialog>
  </div>;
}

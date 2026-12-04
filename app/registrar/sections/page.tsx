"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { BookOpen, CheckCircle2, ChevronDown, Layers3, LoaderCircle, Users } from "lucide-react";
import ActionConfirmation from "@/components/ActionConfirmation";
import Sidebar from "@/components/Sidebar";
import { apiRequest } from "@/lib/api";
import SectionEnrollment from "./SectionEnrollment";

type Program = { program_id: string; program_code: string; program_name: string };
type Term = { term_id: number; term_name: string; term_status: "active" | "upcoming"; year_label: string };
type SectionLetter = "A" | "B" | "C" | "D" | "E";
type RosterStudent = { user_id: number; student_number: string; first_name: string; last_name: string; name_suffix: string | null; student_email: string; year_level: number; section_code: SectionLetter | null };
type SectionOffering = { course_id: string; course_code: string; course_title: string; units: number | string; recommended_year: number; section_letter: SectionLetter; section_code: string; offering_id: number | null; course_number: string | null; offering_status: string | null; instructor_name: string | null; enrolled_count: number | string };
type SectionsData = { programs: Program[]; terms: Term[]; roster: RosterStudent[]; offerings: SectionOffering[] };

const letters = ["A", "B", "C", "D", "E"] as const;

function instructorNameMap(offerings: SectionOffering[]) {
  const names: Record<number, string> = {};
  for (const offering of offerings) {
    if (offering.offering_id !== null) names[offering.offering_id] = offering.instructor_name ?? "";
  }
  return names;
}

type DropdownOption = { value: string; label: string };

function PlaceholderDropdown({
  id,
  label,
  placeholder,
  value,
  options,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  options: DropdownOption[];
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const selectedOption = options.find((option) => option.value === value);

  useEffect(() => {
    if (!open) return;
    rootRef.current?.querySelector<HTMLElement>('[role="option"]')?.focus();
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () => document.removeEventListener("pointerdown", closeOnOutsideClick);
  }, [open]);

  function handleOptionKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const optionElements = rootRef.current?.querySelectorAll<HTMLElement>('[role="option"]');
    const currentIndex = Array.from(optionElements ?? []).indexOf(event.currentTarget);
    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const direction = event.key === "ArrowDown" ? 1 : -1;
      const nextIndex = Math.max(0, Math.min((optionElements?.length ?? 1) - 1, currentIndex + direction));
      optionElements?.[nextIndex]?.focus();
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      const option = options[currentIndex];
      if (option) {
        onChange(option.value);
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
  }

  return (
    <div ref={rootRef} className="relative mt-1.5">
      <button
        ref={triggerRef}
        id={id}
        type="button"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setOpen(true);
          } else if (event.key === "Escape") {
            setOpen(false);
          }
        }}
        className="flex w-full items-center justify-between rounded-lg border bg-white px-3 py-2.5 text-left text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:cursor-not-allowed disabled:bg-slate-50"
      >
        <span className={selectedOption ? "text-slate-900" : "text-slate-400"}>
          {selectedOption?.label ?? placeholder}
        </span>
        <ChevronDown size={16} className="shrink-0 text-slate-600" aria-hidden="true" />
      </button>
      {open && (
        <div role="listbox" aria-label={label} className="absolute z-20 mt-1 max-h-60 w-full overflow-auto rounded-lg border bg-white p-1 shadow-lg">
          {options.map((option) => (
            <div
              key={option.value}
              role="option"
              aria-selected={option.value === value}
              tabIndex={0}
              onClick={() => {
                onChange(option.value);
                setOpen(false);
                triggerRef.current?.focus();
              }}
              onKeyDown={handleOptionKeyDown}
              className={`cursor-pointer rounded-md px-3 py-2 text-sm outline-none hover:bg-blue-50 focus:bg-blue-50 ${option.value === value ? "bg-blue-50 font-medium text-blue-800" : "text-slate-700"}`}
            >
              {option.label}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function Page() {
  const [programs, setPrograms] = useState<Program[]>([]);
  const [terms, setTerms] = useState<Term[]>([]);
  const [roster, setRoster] = useState<RosterStudent[]>([]);
  const [offerings, setOfferings] = useState<SectionOffering[]>([]);
  const [instructorNames, setInstructorNames] = useState<Record<number, string>>({});
  const [programId, setProgramId] = useState("");
  const [termId, setTermId] = useState("");
  const [expandedSections, setExpandedSections] = useState<Set<(typeof letters)[number]>>(() => new Set());
  const [loading, setLoading] = useState(true);
  const [preparing, setPreparing] = useState(false);
  const [confirmPrepare, setConfirmPrepare] = useState(false);
  const [savingOffering, setSavingOffering] = useState<number | null>(null);
  const [savingStudent, setSavingStudent] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [message, setMessage] = useState("");
  const [rosterRevision, setRosterRevision] = useState(0);

  const load = useCallback(async (selectedProgram = programId, selectedTerm = termId) => {
    const data = await apiRequest<SectionsData>("registrar_sections", {}, selectedProgram && selectedTerm ? { program_id: selectedProgram, term_id: selectedTerm } : {});
    setPrograms(data.programs);
    setTerms(data.terms);
    if (!selectedTerm) setTermId(String(data.terms.find((term) => term.term_status === "active")?.term_id ?? data.terms[0]?.term_id ?? ""));
    setRoster(data.roster);
    setOfferings(data.offerings);
    setInstructorNames(instructorNameMap(data.offerings));
  }, [programId, termId]);

  useEffect(() => {
    let active = true;
    apiRequest<SectionsData>("registrar_sections")
      .then((data) => {
        if (!active) return;
        setPrograms(data.programs);
        setTerms(data.terms);
        setProgramId((current) => current || data.programs[0]?.program_id || "");
        setTermId((current) => current || String(data.terms.find((item) => item.term_status === "active")?.term_id ?? data.terms[0]?.term_id ?? ""));
      })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : "Unable to load section management."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!programId || !termId) return;
    let active = true;
    setError("");
    apiRequest<SectionsData>("registrar_sections", {}, { program_id: programId, term_id: termId })
      .then((data) => { if (active) { setRoster(data.roster); setOfferings(data.offerings); setInstructorNames(instructorNameMap(data.offerings)); } })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : "Unable to load program sections."); });
    return () => { active = false; };
  }, [programId, termId, rosterRevision]);

  const program = programs.find((item) => item.program_id === programId);
  const term = terms.find((item) => String(item.term_id) === termId);
  const sectionCountsByYear = useMemo(() => {
    const counts: Record<number, Record<SectionLetter, number>> = {};
    for (const student of roster) {
      if (!student.section_code) continue;
      counts[student.year_level] ??= { A: 0, B: 0, C: 0, D: 0, E: 0 };
      counts[student.year_level][student.section_code]++;
    }
    return counts;
  }, [roster]);
  const enrollmentChoices = [1, 2, 3, 4].flatMap((yearLevel) => letters
    .filter((section) => (sectionCountsByYear[yearLevel]?.[section] ?? 0) > 0)
    .map((section) => ({ yearLevel, section })));
  const unassignedStudents = useMemo(() => roster.filter((student) => student.section_code === null), [roster]);
  const curriculum = useMemo(() => {
    const unique = new Map<string, SectionOffering>();
    for (const item of offerings) unique.set(item.course_id, item);
    return [...unique.values()];
  }, [offerings]);
  const orderedOfferings = useMemo(() => [...offerings].sort((a, b) => a.section_letter.localeCompare(b.section_letter)), [offerings]);
  const ready = offerings.length > 0 && offerings.every((item) => Boolean(item.offering_id && item.course_number));

  async function prepare() {
    if (preparing) return;
    if (!programId || !termId) {
      setFormError("Select a program and semester before forming sections.");
      return;
    }

    setPreparing(true);
    setError("");
    setFormError("");
    setMessage("");
    try {
      const result = await apiRequest<{ message: string }>("registrar_sections", {
        method: "POST",
        body: JSON.stringify({ task: "prepare", program_id: programId, term_id: Number(termId) }),
      });
      setConfirmPrepare(false);
      setMessage(result.message);
      try {
        await load(programId, termId);
      } catch {
        setFormError("Sections were formed, but the table could not refresh. Reload the page to see the updated sections.");
      }
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : "Unable to form sections. Please try again.");
    } finally {
      setPreparing(false);
    }
  }

  async function assignInstructor(offering: SectionOffering, value: string) {
    if (!offering.offering_id) return;
    setSavingOffering(offering.offering_id); setError(""); setMessage("");
    try {
      const result = await apiRequest<{ message: string }>("registrar_sections", { method: "PATCH", body: JSON.stringify({ offering_id: offering.offering_id, instructor_name: value }) });
      setMessage(result.message);
      await load(programId, termId);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to assign this instructor."); }
    finally { setSavingOffering(null); }
  }

  async function assignStudentSection(student: RosterStudent, sectionCode: SectionLetter) {
    if (!termId || savingStudent !== null) return;
    setSavingStudent(student.user_id); setError(""); setMessage("");
    try {
      const result = await apiRequest<{ message: string }>("registrar_sections", {
        method: "PATCH",
        body: JSON.stringify({ task: "assign_student", student_user_id: student.user_id, term_id: Number(termId), program_id: programId, section_code: sectionCode }),
      });
      setMessage(result.message);
      try {
        await load(programId, termId);
      } catch {
        setError("The assignment was saved, but the section list could not refresh. Reload this page to confirm the latest assignment.");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to assign this student to a section.");
    } finally { setSavingStudent(null); }
  }

  return <div className="flex min-h-screen bg-[#f8fafc]"><Sidebar role="registrar"/><ActionConfirmation open={confirmPrepare} title={ready ? "Refresh these sections?" : "Form these sections?"} description={`${ready ? "This will refresh" : "This will create"} sections A, B, and C for ${program?.program_code ?? "the selected program"} in ${term?.term_name === "1st semester" ? "1st Semester" : "2nd Semester"}. It will create missing course offerings and course numbers.`} confirmLabel={ready ? "Refresh sections" : "Form sections"} busy={preparing} error={formError} onCancel={() => { setConfirmPrepare(false); setFormError(""); setExpandedSections(new Set()); }} onConfirm={prepare}/><main className="min-w-0 flex-1 p-5 pb-24 sm:p-8 lg:ml-64 lg:pb-8"><div className="mx-auto max-w-6xl">
    <div className="mb-7"><p className="text-sm font-medium text-amber-700">Registrar academic setup</p><h1 className="mt-1 text-2xl font-bold">Program sections and course assignments</h1><p className="mt-1 max-w-3xl text-sm text-slate-500">Prepare the course sections for the semester, then place students in their sections. Use Enrollments when you are ready to register a student.</p></div>
    {message && <p role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{message}</p>}{error && <p role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p>}
      <section className="rounded-2xl border bg-white p-5 sm:p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="text-sm font-medium text-slate-700">
            <label htmlFor="program-select">Program</label>
            <PlaceholderDropdown
              id="program-select"
              label="Program"
              placeholder={programs.length ? "Select a program" : "No active programs available"}
              value={programId}
              options={programs.map((item) => ({ value: item.program_id, label: `${item.program_code} · ${item.program_name}` }))}
              disabled={loading || programs.length === 0}
              onChange={(value) => { setProgramId(value); setRoster([]); setOfferings([]); setMessage(""); setError(""); setFormError(""); setExpandedSections(new Set()); }}
            />
          </div>
          <div className="text-sm font-medium text-slate-700">
            <label htmlFor="semester-select">Semester</label>
            <PlaceholderDropdown
              id="semester-select"
              label="Semester"
              placeholder={terms.length ? "Select a semester" : "No semesters available"}
              value={termId}
              options={terms.map((item) => ({ value: String(item.term_id), label: `${item.year_label} · ${item.term_name === "1st semester" ? "1st Semester" : "2nd Semester"}` }))}
              disabled={loading || terms.length === 0}
              onChange={(value) => { setTermId(value); setRoster([]); setOfferings([]); setMessage(""); setError(""); setFormError(""); setExpandedSections(new Set()); }}
            />
          </div>
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-4"><p className="w-full text-xs font-semibold uppercase tracking-wide text-blue-700">1. Choose program and semester; prepare sections</p>
          <div>
            <p className="font-semibold">{program?.program_code ?? "Program"} · {term?.term_name === "1st semester" ? "1st Semester" : term?.term_name === "2nd semester" ? "2nd Semester" : "Semester"}</p>
            <p className="mt-1 text-sm text-slate-500">{roster.length} active students · {unassignedStudents.length} not yet assigned · {curriculum.length} curriculum subjects</p>
          </div>
          <button type="button" onClick={() => { setFormError(""); setConfirmPrepare(true); }} disabled={!programId || !termId || preparing || loading} className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300">
            {preparing ? <LoaderCircle size={16} className="animate-spin"/> : <Layers3 size={16}/>}
            {preparing ? "Forming sections…" : ready ? "Refresh sections and course numbers" : "Form sections and assign course numbers"}
          </button>
        </div>
        {formError && !confirmPrepare && <p role="alert" className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{formError}</p>}
        <Link href="/registrar/enroll-student" className="mt-4 inline-block text-sm font-semibold text-blue-700 hover:underline">Enroll an individual student</Link>
      </section>

    <section className="mt-5 overflow-hidden rounded-2xl border bg-white">
      <div className="border-b p-5"><h2 className="font-semibold">2. Assign students to sections</h2><p className="mt-1 text-sm text-slate-500">Section capacity is 10 students per year and section. Use the dropdown on each row; full sections are disabled.</p></div>
      <div className="grid gap-3 border-b bg-slate-50 p-4 sm:grid-cols-3 lg:grid-cols-5">{letters.map((letter)=><div key={letter} className="rounded-lg border bg-white px-3 py-2"><p className="text-xs font-medium text-slate-500">Section {letter} · students by year</p><p className="mt-1 text-sm font-semibold">{[1,2,3,4].map((year)=>`Y${year} ${sectionCountsByYear[year]?.[letter]??0}/10`).join(" · ")}</p></div>)}</div>
      <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-white text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3 font-medium">Student</th><th className="px-5 py-3 font-medium">Year</th><th className="px-5 py-3 font-medium">Current section</th><th className="px-5 py-3 font-medium">Assign section</th></tr></thead><tbody>{roster.map((student)=><tr key={student.user_id} className="border-t"><td className="px-5 py-3"><p className="font-medium">{student.first_name} {student.last_name}{student.name_suffix ? ` ${student.name_suffix}` : ''}</p><p className="text-xs text-slate-500">{student.student_number} · {student.student_email}</p></td><td className="px-5 py-3">Year {student.year_level}</td><td className="px-5 py-3">{student.section_code ? `Section ${student.section_code}` : <span className="text-amber-700">Unassigned</span>}</td><td className="px-5 py-3"><select aria-label={`Assign ${student.first_name} ${student.last_name} to a section`} value={student.section_code ?? ''} disabled={!termId || savingStudent!==null} onChange={(event)=>{if(letters.includes(event.target.value as SectionLetter))void assignStudentSection(student,event.target.value as SectionLetter)}} className="rounded-lg border bg-white px-3 py-2 text-sm disabled:bg-slate-100"><option value="" disabled>Choose section</option>{letters.filter((letter)=>letter===student.section_code||offerings.some((offering)=>offering.section_letter===letter&&Number(offering.recommended_year)===Number(student.year_level)&&offering.offering_status==="open")).map((letter)=>{const count=sectionCountsByYear[student.year_level]?.[letter]??0;return <option key={letter} value={letter} disabled={count>=10&&student.section_code!==letter}>Section {letter} · {count}/10{count>=10&&student.section_code!==letter?' (full)':''}</option>})}</select></td></tr>)}{!loading&&roster.length===0&&<tr><td colSpan={4} className="px-5 py-10 text-center text-sm text-slate-500">No active student records in this program yet. Add a student record first.</td></tr>}</tbody></table></div>
    </section>    <section className="mt-5 overflow-hidden rounded-2xl border bg-white"><div className="flex items-center gap-3 border-b p-5"><div className="rounded-xl bg-blue-50 p-2.5 text-blue-700"><BookOpen size={18}/></div><div><h2 className="font-semibold">Course numbers and instructor references</h2><p className="mt-1 text-sm text-slate-500">Keep an instructor name with each course section for reference only. Instructor references do not have accounts or portal access.</p></div></div>
      <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3 font-medium">Subject</th><th className="px-5 py-3 font-medium">Section</th><th className="px-5 py-3 font-medium">Course number</th><th className="px-5 py-3 font-medium">Enrolled</th><th className="px-5 py-3 font-medium">Instructor reference</th></tr></thead><tbody>{orderedOfferings.map((item)=><tr key={`${item.course_id}-${item.section_letter}`} className="border-t"><td className="px-5 py-3.5"><p className="font-semibold">{item.course_code} · {item.course_title}</p><p className="text-xs text-slate-500">Year {item.recommended_year} · {Number(item.units)} units</p></td><td className="px-5 py-3.5">Section {item.section_letter}</td><td className="px-5 py-3.5"><span className="rounded-lg bg-slate-100 px-2.5 py-1.5 font-mono text-xs font-semibold text-slate-700">{item.course_number || "Not generated"}</span></td><td className="px-5 py-3.5">{Number(item.enrolled_count)}</td><td className="px-5 py-3.5"><input aria-label={`Instructor reference for ${item.course_code}, section ${item.section_letter}`} disabled={!item.offering_id || savingOffering === item.offering_id} value={item.offering_id !== null ? (instructorNames[item.offering_id] ?? "") : (item.instructor_name ?? "")} onChange={(event)=>{ const offeringId = item.offering_id; if (offeringId !== null) setInstructorNames((current)=>({ ...current, [offeringId]: event.target.value })); }} onBlur={()=>{ if (item.offering_id !== null && (instructorNames[item.offering_id] ?? "") !== (item.instructor_name ?? "")) void assignInstructor(item, instructorNames[item.offering_id] ?? ""); }} placeholder="Name for reference" maxLength={160} className="w-full max-w-xs rounded-lg border bg-white px-3 py-2"/></td></tr>)}{!loading && offerings.length===0&&<tr><td colSpan={5} className="px-5 py-10 text-center text-sm text-slate-500">No curriculum is configured for this program and semester.</td></tr>}{loading&&<tr><td colSpan={5} className="px-5 py-10 text-center text-sm text-slate-500">Loading program sections…</td></tr>}</tbody></table></div>
      <p className="flex items-center gap-2 border-t px-5 py-3 text-xs text-slate-500"><CheckCircle2 size={14} className="text-emerald-600"/>{ready ? `${offerings.length} course sections have unique course numbers.` : "Form sections to generate course numbers and assign instructor references."}</p>
    </section>
    {programId && termId && <SectionEnrollment key={programId + "-" + termId} programId={programId} termId={termId} choices={enrollmentChoices} onSaved={() => setRosterRevision((revision) => revision + 1)} />}
  </div></main></div>;
}

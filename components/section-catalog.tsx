"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import CatalogSearch from "@/components/catalog-search";
import SuccessToast, { prepareToastSound } from "@/components/success-toast";
import type { Program } from "@/lib/registrations";

type Section = { section_id: number; program_id: string; year_level: number; section_letter: string; name: string; students: number };
type Student = { user_id: number; full_name: string; masterlist_name: string; student_number: string; program_id: string; year_level: number; section_id: number | null; has_confirmed_enrollment?: boolean };
type Catalog = { sections: Section[]; programs: Program[]; students: Student[] };
type Action = { kind: "add" } | { kind: "edit" | "delete" | "assign"; section: Section } | { kind: "drop"; section: Section; student: Student };
const input = "mt-1 block w-full rounded-lg border px-3 py-2 font-normal";
const button = "rounded-lg border px-3 py-2 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50";

async function request(init?: RequestInit) {
  const response = await fetch("/api/sections", init);
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Unable to load sections.");
  return result;
}

export default function SectionCatalog() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [action, setAction] = useState<Action | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [message, setMessage] = useState("");
  const [masterlistId, setMasterlistId] = useState<number | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    void request({ signal: controller.signal }).then(setCatalog).catch((reason) => {
      if (!controller.signal.aborted) setError(reason.message);
    });
    return () => controller.abort();
  }, []);
  useEffect(() => { if (action && !dialog.current?.open) dialog.current?.showModal(); }, [action]);

  function open(next: Action) { setSaveError(""); setMessage(""); setAction(next); }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!action || saving) return;
    const form = new FormData(event.currentTarget);
    const values = { ...Object.fromEntries(form.entries()), ...(action.kind === "drop" ? { student_user_id: action.student.user_id } : {}) };
    prepareToastSound();
    setSaving(true);
    setSaveError("");
    try {
      const result = await request({ method: action.kind === "add" ? "POST" : action.kind === "delete" ? "DELETE" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...values, action: action.kind, section_id: action.kind === "add" ? undefined : action.section.section_id }),
      });
      setMessage(action.kind === "drop"
        ? (result.enrollment_cancelled ? "Student dropped from this section and their current-term enrollment was cancelled." : "Student dropped from this section.")
        : action.kind === "delete" ? "Section deleted." : action.kind === "assign" ? "Student section updated." : "Section saved.");
      dialog.current?.close();
      try { setCatalog(await request()); setError(""); }
      catch { setError("The change was saved. Reload to see the latest sections."); }
    } catch (reason) { setSaveError(reason instanceof Error ? reason.message : "Unable to save section."); }
    finally { setSaving(false); }
  }

  const selected = action && action.kind !== "add" ? action.section : undefined;
  const eligible = catalog?.students.filter((student) => selected && student.program_id === selected.program_id && Number(student.year_level) === Number(selected.year_level) && Number(student.section_id) !== Number(selected.section_id)) ?? [];
  const masterlist = catalog?.sections.find((section) => Number(section.section_id) === masterlistId);
  const program = catalog?.programs.find((item) => item.program_id === masterlist?.program_id);
  const members = catalog?.students.filter((student) => masterlist && Number(student.section_id) === Number(masterlist.section_id))
    .sort((left, right) => left.masterlist_name.localeCompare(right.masterlist_name) || left.student_number.localeCompare(right.student_number)) ?? [];
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const groups = catalog?.programs.map((program) => ({ program, sections: catalog.sections.filter((section) =>
    section.program_id === program.program_id && terms.every((term) => (section.name + " " + program.program_name).toLowerCase().includes(term)),
  ) })).filter(({ sections }) => sections.length) ?? [];

  return <>
    {masterlist ? <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={() => setMasterlistId(null)} className={button}>← Back to sections</button>
        <button type="button" onClick={() => open({ kind: "assign", section: masterlist })} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">Assign Student</button>
      </div>
      <article aria-labelledby="masterlist-title" className="mx-auto min-h-[650px] max-w-4xl border border-slate-300 bg-white px-5 py-8 shadow-sm sm:px-12 sm:py-10">
        <header className="border-b-2 border-slate-900 pb-6 text-center">
          <p className="text-sm font-bold uppercase tracking-[0.2em]">EduTrack</p>
          <h2 id="masterlist-title" className="mt-4 font-serif text-3xl font-bold uppercase tracking-wide">Class Masterlist</h2>
          <p className="mt-3 font-semibold">{program?.program_name}</p>
          <p className="mt-1 text-sm">Section {masterlist.name} · Year {masterlist.year_level}</p>
        </header>
        <div className="mt-6 overflow-x-auto"><table className="w-full border-collapse text-left text-sm">
          <thead><tr className="border-y-2 border-slate-800 bg-slate-50">
            <th scope="col" className="border-x border-slate-300 px-3 py-3">Student number</th>
            <th scope="col" className="border-r border-slate-300 px-3 py-3">Student name</th>
            <th scope="col" className="border-r border-slate-300 px-3 py-3 text-right">Action</th>
          </tr></thead><tbody>{members.map((student) => <tr key={student.user_id} className="border-b border-slate-300">
            <td className="border-x border-slate-300 px-3 py-3 font-mono text-xs">{student.student_number}</td>
            <th scope="row" className="border-r border-slate-300 px-3 py-3 font-medium">{student.masterlist_name}</th>
            <td className="border-r border-slate-300 px-3 py-3 text-right"><button type="button" aria-label={"Drop " + student.masterlist_name} onClick={() => open({ kind: "drop", section: masterlist, student })} className={button + " text-rose-700"}>Drop</button></td>
          </tr>)}{members.length === 0 && <tr><td colSpan={3} className="border border-slate-300 p-8 text-center text-slate-500">No students assigned to this section.</td></tr>}</tbody>
        </table></div>
        <p className="mt-5 text-sm text-slate-600">Total students {members.length}</p>
      </article>
    </> : <>
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <CatalogSearch label="Search section" placeholder="Section or program" value={query} onChange={setQuery} />
      <button type="button" disabled={!catalog} onClick={() => open({ kind: "add" })} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Add section</button>
    </div>
    {error && <p role="alert" className="mb-4 rounded-lg bg-rose-50 p-4 text-sm text-rose-700">{error}</p>}
    {!catalog && !error && <p role="status">Loading sections…</p>}
    {catalog && groups.length === 0 && <p role="status" className="rounded-xl border bg-white p-5 text-sm text-slate-600">{catalog.sections.length ? "No sections match your search." : "No sections yet. Add a section to get started."}</p>}
    <div className="space-y-5">{groups.map(({ program, sections }) => <section key={program.program_id} className="overflow-hidden rounded-2xl border bg-white">
      <h2 className="border-b px-5 py-4 font-semibold">{program.program_name} ({program.program_code})</h2>
      <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-slate-50"><tr>
        <th scope="col" className="px-5 py-3">Section</th><th scope="col" className="px-5 py-3">Students</th><th scope="col" className="px-5 py-3 text-right">Actions</th>
      </tr></thead><tbody>{sections.map((section) => <tr key={section.section_id} className="border-t">
        <th scope="row" className="px-5 py-4 font-medium"><button type="button" onClick={() => setMasterlistId(Number(section.section_id))} className="text-blue-700 hover:underline">{section.name}</button></th><td className="px-5 py-4">{section.students}</td>
        <td className="px-5 py-4"><div className="flex justify-end gap-2">
          <button type="button" aria-label={"Open masterlist for " + section.name} onClick={() => setMasterlistId(Number(section.section_id))} className={button}>Open Masterlist</button>
          <button type="button" aria-label={"Edit " + section.name} onClick={() => open({ kind: "edit", section })} className={button}>Edit</button>
          <button type="button" aria-label={"Delete " + section.name} onClick={() => open({ kind: "delete", section })} className={button + " text-rose-700"}>Delete</button>
        </div></td>
      </tr>)}</tbody></table></div>
    </section>)}</div>
    </>}
    <SuccessToast message={message} onDismiss={() => setMessage("")} />
    <dialog ref={dialog} aria-labelledby="section-dialog-title" onClose={() => setAction(null)} onCancel={(event) => { if (saving) event.preventDefault(); }} className="m-auto w-11/12 max-w-lg rounded-2xl p-6 shadow-xl backdrop:bg-slate-950/40">
      {action && <form onSubmit={submit} className="space-y-4">
        <h2 id="section-dialog-title" className="text-lg font-semibold">{action.kind === "drop" ? "Drop student from " + selected?.name + "?" : action.kind === "add" ? "Add section" : action.kind === "edit" ? "Edit section" : action.kind === "delete" ? "Delete " + selected?.name + "?" : "Assign student to " + selected?.name}</h2>
        {action.kind === "drop" ? <div className="space-y-3 text-sm text-slate-600">
          <p>Remove {action.student.masterlist_name} from this section? Their dashboard will show that they are awaiting section assignment.</p>
          {action.student.has_confirmed_enrollment && <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-900">This student has a confirmed enrollment for the current term. Dropping them will also cancel their current-term course enrollment and release their class slots, provided no grades or attendance records exist yet.</p>}
        </div> : action.kind === "delete" ? <p className="text-sm text-slate-600">Deleting this section permanently removes its course offerings, confirmed enrollment records, and student assignments. Assigned students will await a new section assignment. Recorded grades remain available in Grade history.</p> : action.kind === "assign" ?
          <label className="block text-sm font-medium">Student<select name="student_user_id" required disabled={saving} className={input} defaultValue=""><option value="">Select a student</option>{eligible.map((student) => <option key={student.user_id} value={student.user_id}>{student.full_name}{student.section_id ? " · Currently assigned" : ""}</option>)}</select>{eligible.length === 0 && <span className="mt-2 block text-slate-500">No students in this program and year level.</span>}</label> :
          <fieldset disabled={saving} className="space-y-4">
            <label className="block text-sm font-medium">Program<select name="program_id" required className={input} defaultValue={selected?.program_id ?? ""}><option value="">Select a program</option>{catalog?.programs.map((program) => <option key={program.program_id} value={program.program_id}>{program.program_name} ({program.program_code})</option>)}</select></label>
            <label className="block text-sm font-medium">Year level<select name="year_level" required className={input} defaultValue={selected?.year_level ?? ""}><option value="">Select a year level</option>{[1, 2, 3, 4].map((year) => <option key={year} value={year}>Year {year}</option>)}</select></label>
            <label className="block text-sm font-medium">Section letter<input name="section_letter" required maxLength={1} pattern="[A-Za-z]" placeholder="D" defaultValue={selected?.section_letter} className={input} /></label>
          </fieldset>}
        {saveError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{saveError}</p>}
        <div className="flex justify-end gap-3"><button type="button" disabled={saving} onClick={() => dialog.current?.close()} className={button}>Cancel</button>
          <button type="submit" disabled={saving || (action.kind === "assign" && !eligible.length)} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{saving ? "Saving…" : action.kind === "drop" ? "Drop student" : action.kind === "delete" ? "Delete section" : action.kind === "assign" ? "Assign student" : "Save section"}</button></div>
      </form>}
    </dialog>
  </>;
}

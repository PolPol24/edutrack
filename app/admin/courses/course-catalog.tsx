"use client";

import { PencilLine, Plus, Search, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import SuccessToast, { prepareToastSound } from "@/components/success-toast";
import { programRequest } from "@/lib/programs";
import type { Program } from "@/lib/registrations";

type Course = {
  course_id: number;
  course_code: string;
  course_name: string;
  course_description: string;
  program_rules: Record<string, ProgramRule>;
  program_ids: string[];
  credits: number;
  lecture_hours: number;
  laboratory_hours: number;
  course_type: "lecture_only" | "lecture_lab";
  course_category?: "Major" | "GNED";
  instructors: string[];
};
type Catalog = { courses: Course[]; programs: Program[] };
type ProgramRule = { minimum_year: number | null; minimum_credit_percent: number | null; prerequisite_course_ids: number[] };
type Action = { kind: "add" } | { kind: "edit" | "remove" | "rules"; course: Course };
const blankRule: ProgramRule = { minimum_year: null, minimum_credit_percent: null, prerequisite_course_ids: [] };

async function catalogRequest<T>(registrarView: boolean, init?: RequestInit, editingRules = false): Promise<T> {
  const response = await fetch(registrarView ? "/api/courses?view=registrar" : editingRules ? "/api/courses?view=rules" : "/api/courses", init);
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new Error(result?.error ?? "The course catalog is temporarily unavailable.");
  return result;
}

const fieldClass = "mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100";
const primaryClass = "inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50";
const secondaryClass = "inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-50";
const removeClass = "inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50";

function sanitizeWholeNumber(value: string, maxLength = 3): string {
  return value.replace(/\D/g, "").slice(0, maxLength);
}

export default function CourseCatalog({ registrarView = false }: { registrarView?: boolean }) {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [query, setQuery] = useState("");
  const [loadError, setLoadError] = useState("");
  const [action, setAction] = useState<Action | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const dismissMessage = useCallback(() => setMessage(""), []);
  const [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    void catalogRequest<Catalog>(registrarView, { signal: controller.signal }).then(setCatalog).catch((reason) => {
      if (!controller.signal.aborted) setLoadError(reason.message);
    });
    return () => controller.abort();
  }, [registrarView]);

  useEffect(() => {
    if (action && !dialog.current?.open) dialog.current?.showModal();
  }, [action]);

  async function openAction(next: Action) {
    setError("");
    if (next.kind === "add" || next.kind === "edit") {
      setBusy(true);
      try {
        const { programs } = await programRequest<{ programs: Program[] }>();
        setCatalog((current) => current && { ...current, programs });
        setLoadError("");
      } catch (reason) {
        setLoadError(reason instanceof Error ? reason.message : "Unable to load programs.");
        return;
      } finally {
        setBusy(false);
      }
    }
    setAction(next);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!action || busy) return;
    const form = new FormData(event.currentTarget);
    if (action.kind === "add" || action.kind === "edit") {
      const creditsVal = String(form.get("credits") ?? "").trim();
      const lecVal = String(form.get("lecture_hours") ?? "").trim();
      const labVal = String(form.get("laboratory_hours") ?? "").trim();
      if (!/^\d{1,3}$/.test(creditsVal) || !/^\d{1,3}$/.test(lecVal) || !/^\d{1,3}$/.test(labVal)) {
        setError("Credits, lecture hours, and lab hours must be whole numbers only (decimals are not allowed).");
        return;
      }
    }
    const body = action.kind === "rules" ? {
      course_id: action.course.course_id,
      program_id: form.get("program_id"),
      minimum_year: form.get("minimum_year"),
      minimum_credit_percent: form.get("minimum_credit_percent"),
      prerequisite_course_ids: form.getAll("prerequisite_course_ids"),
    } : action.kind === "remove" ? { course_id: action.course.course_id } : {
      course_id: action.kind === "edit" ? action.course.course_id : undefined,
      course_code: form.get("course_code"),
      course_name: form.get("course_name"),
      course_description: form.get("course_description"),
      credits: form.get("credits"),
      lecture_hours: form.get("lecture_hours"),
      laboratory_hours: form.get("laboratory_hours"),
      course_category: form.get("course_category"),
      program_ids: form.getAll("program_ids"),
      instructors: String(form.get("instructors") ?? "").split(/\r?\n/).filter(name => name.trim()),
    };
    prepareToastSound();
    setBusy(true);
    setMessage("");
    setError("");
    try {
      await catalogRequest(registrarView, {
        method: action.kind === "add" ? "POST" : action.kind === "remove" ? "DELETE" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }, action.kind === "rules");
      setMessage(action.kind === "rules" ? "Program prerequisites saved." : action.kind === "remove" ? "Course removed." : "Course saved.");
      dialog.current?.close();
      try {
        setCatalog(await catalogRequest<Catalog>(registrarView));
        setLoadError("");
      } catch {
        setLoadError("The change was saved, but the list could not refresh. Reload this page to see the latest courses.");
        setCatalog(null);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to save this change.");
    } finally {
      setBusy(false);
    }
  }

  const selected = action && action.kind !== "add" ? action.course : undefined;
  const programCodes = new Map(catalog?.programs.map((program) => [program.program_id, program.program_code]));
  const courseCodes = new Map(catalog?.courses.map((course) => [course.course_id, course.course_code]));
  const searchTerms = query.toLowerCase().trim().split(/\s+/);
  const visibleCourses = (catalog?.courses ?? []).filter((course) => {
    const searchableText = [course.course_code, course.course_name, ...course.instructors].join(" ").toLowerCase();
    return searchTerms.every((term) => searchableText.includes(term));
  });

  return (
    <>
      <section className="overflow-hidden rounded-2xl border bg-white" aria-label="Course catalog">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b p-4 sm:px-5">
          <label className="block w-full max-w-sm text-sm font-medium text-slate-700">
            Search courses
            <span className="relative mt-1 block">
              <Search size={17} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input type="search" value={query} onChange={(event) => setQuery(event.target.value)}
                placeholder="Course code, name, or instructor" className={fieldClass + " pl-9"} />
            </span>
          </label>
          {!registrarView && (
            <button type="button" disabled={!catalog || busy} onClick={() => openAction({ kind: "add" })} className={primaryClass}>
              <Plus size={17} aria-hidden="true" /> Add course
            </button>
          )}
        </div>
        {loadError && <p role="alert" className="p-5 text-sm text-rose-700">{loadError}</p>}
        {!catalog && !loadError && <p role="status" className="p-5 text-sm text-slate-600">Loading courses…</p>}
        {catalog?.courses.length === 0 && <p className="p-5 text-sm text-slate-600">No courses in the catalog yet.{!registrarView && " Select Add course to create one."}</p>}
        {!!catalog?.courses.length && visibleCourses.length === 0 && (
          <p role="status" className="p-5 text-sm text-slate-600">No courses match your search.</p>
        )}
        {visibleCourses.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-slate-50 text-slate-700">
                <tr>
                  <th scope="col" className="px-4 py-3">Course</th>
                  <th scope="col" className="px-4 py-3">Course description</th>
                  <th scope="col" className="px-4 py-3">Instructors</th>
                  <th scope="col" className="px-4 py-3">Prerequisites</th>
                  <th scope="col" className="px-4 py-3">Programs</th>
                  <th scope="col" className="px-4 py-3 text-right">Credits</th>
                  <th scope="col" className="px-4 py-3 text-right">LEC hours</th>
                  <th scope="col" className="px-4 py-3 text-right">LAB hours</th>
                  <th scope="col" className="px-4 py-3">Course type</th>
                  <th scope="col" className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {visibleCourses.map((course) => (
                  <tr key={course.course_id}>
                    <th scope="row" className="px-4 py-3 font-semibold">
                      <span className="whitespace-nowrap">{course.course_code}</span>
                      <span className="mt-1 block break-words font-normal text-slate-600">{course.course_name}</span>
                    </th>
                    <td className="min-w-56 whitespace-pre-wrap break-words px-4 py-3 [overflow-wrap:anywhere]">{course.course_description || "—"}</td>
                    <td className="min-w-36 px-4 py-3">{course.instructors.length
                      ? <ul className="space-y-1">{course.instructors.map(name => <li key={name}>{name}</li>)}</ul>
                      : <span className="text-slate-500">None listed</span>}</td>
                    <td className="min-w-44 px-4 py-3">
                      <dl className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-slate-50">
                        {course.program_ids.map((program) => {
                          const rule = course.program_rules[program] ?? blankRule;
                          const requirements = rule.prerequisite_course_ids.map((id) => courseCodes.get(id) ?? String(id));
                          if (rule.minimum_year) requirements.push("Year " + rule.minimum_year + " standing");
                          if (rule.minimum_credit_percent) requirements.push(rule.minimum_credit_percent + "% of credits");
                          return (
                            <div key={program} className="px-3 py-2">
                              <dt className="text-xs font-semibold text-blue-800">{programCodes.get(program) ?? program}</dt>
                              <dd className="mt-0.5 text-sm text-slate-700">{requirements.join(" · ") || "No prerequisites"}</dd>
                            </div>
                          );
                        })}
                      </dl>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {course.program_ids.map((id) => (
                          <span key={id} className="rounded-md bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-800">{programCodes.get(id) ?? id}</span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{course.credits}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{course.lecture_hours}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{course.laboratory_hours}</td>
                    <td className="whitespace-nowrap px-4 py-3">{course.course_type === "lecture_lab" ? "Lecture + lab" : "Pure lecture"}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        <button type="button" disabled={busy} onClick={() => openAction({ kind: "rules", course })} className={secondaryClass} aria-label={"Edit prerequisites for " + course.course_code}>
                          <PencilLine size={15} aria-hidden="true" /> Prerequisites
                        </button>
                        {!registrarView && <button type="button" disabled={busy} onClick={() => openAction({ kind: "edit", course })} className={secondaryClass}>Edit</button>}
                        {!registrarView && <button type="button" disabled={busy} onClick={() => openAction({ kind: "remove", course })} className={removeClass} aria-label={"Remove " + course.course_code}>
                          <Trash2 size={15} aria-hidden="true" /> Remove
                        </button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <SuccessToast message={message} onDismiss={dismissMessage} />

      <dialog ref={dialog} aria-labelledby="course-dialog-title" onClose={() => setAction(null)}
        onCancel={(event) => { if (busy) event.preventDefault(); }}
        className="m-auto max-h-[85vh] w-11/12 max-w-lg overflow-y-auto rounded-xl p-0 shadow-2xl backdrop:bg-slate-950/40">
        {action && (
          <form onSubmit={submit} className="space-y-4 p-5 sm:p-6">
            <h2 id="course-dialog-title" className="text-lg font-semibold">
              {action.kind === "rules" ? "Prerequisites for " + selected?.course_code
                : action.kind === "remove" ? "Remove " + action.course.course_code + "?" : action.kind === "edit" ? "Edit course" : "Add course"}
            </h2>
            {action.kind === "remove" ? (
              <p className="text-sm text-slate-600">This removes {action.course.course_name} from the catalog and all its assigned programs.</p>
            ) : action.kind === "rules" && catalog ? (
              <ProgramRulesEditor course={action.course} catalog={catalog} busy={busy} />
            ) : (
              <fieldset disabled={busy} className="space-y-4">
                <label className="block text-sm font-medium">Course code
                  <input name="course_code" className={fieldClass} required maxLength={24} placeholder="COSC 80" defaultValue={selected?.course_code} />
                </label>
                <label className="block text-sm font-medium">Course name
                  <input name="course_name" className={fieldClass} required maxLength={160} placeholder="Discrete Structures" defaultValue={selected?.course_name} />
                </label>
                <label className="block text-sm font-medium">Course description
                  <textarea name="course_description" className={fieldClass} rows={5} maxLength={10000} defaultValue={selected?.course_description} />
                </label>
                <label className="block text-sm font-medium">Instructors
                  <textarea name="instructors" className={fieldClass} rows={3} maxLength={16099} defaultValue={selected?.instructors.join("\n")} />
                  <span className="mt-1 block text-sm font-normal text-slate-500">Enter one instructor name per line. Atlas assigns from this list when preparing sections.</span>
                </label>
                <fieldset className="space-y-2">
                  <legend className="text-sm font-medium">Programs</legend>
                  <p className="text-sm text-slate-600">{catalog?.programs.length ? "Select every program that offers this course." : "Add a program before assigning this course."}</p>
                  <div className="flex flex-wrap gap-4">
                    {catalog?.programs.map((program) => (
                      <label key={program.program_id} className="flex items-center gap-2 text-sm">
                        <input type="checkbox" name="program_ids" value={program.program_id} defaultChecked={selected?.program_ids.includes(program.program_id)} className="h-4 w-4 accent-blue-600" />
                        {program.program_code} · {program.program_name}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <label className="block text-sm font-medium">Course category
                  <select name="course_category" className={fieldClass} defaultValue={selected?.course_category ?? "Major"}>
                    <option value="Major">Major</option>
                    <option value="GNED">GNED (General Education)</option>
                  </select>
                </label>
                <label className="block text-sm font-medium">Credits
                  <input
                    name="credits"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]{1,3}"
                    maxLength={3}
                    required
                    title="Whole numbers only (decimals are not allowed)"
                    placeholder="e.g. 3"
                    className={fieldClass}
                    defaultValue={selected ? String(Math.round(selected.credits)) : ""}
                    onInput={(event) => {
                      const target = event.currentTarget;
                      const cleaned = sanitizeWholeNumber(target.value, 3);
                      if (target.value !== cleaned) target.value = cleaned;
                    }}
                  />
                </label>
                <fieldset className="space-y-3 rounded-lg border p-3">
                  <legend className="px-1 text-sm font-medium">Contact hours</legend>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block text-sm font-medium">LEC hours
                      <input
                        name="lecture_hours"
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]{1,3}"
                        maxLength={3}
                        required
                        title="Whole numbers only (decimals are not allowed)"
                        placeholder="0"
                        className={fieldClass}
                        defaultValue={selected ? String(Math.round(selected.lecture_hours)) : "0"}
                        onInput={(event) => {
                          const target = event.currentTarget;
                          const cleaned = sanitizeWholeNumber(target.value, 3);
                          if (target.value !== cleaned) target.value = cleaned;
                        }}
                      />
                    </label>
                    <label className="block text-sm font-medium">LAB hours
                      <input
                        name="laboratory_hours"
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]{1,3}"
                        maxLength={3}
                        required
                        title="Whole numbers only (decimals are not allowed)"
                        placeholder="0"
                        className={fieldClass}
                        defaultValue={selected ? String(Math.round(selected.laboratory_hours)) : "0"}
                        onInput={(event) => {
                          const target = event.currentTarget;
                          const cleaned = sanitizeWholeNumber(target.value, 3);
                          if (target.value !== cleaned) target.value = cleaned;
                        }}
                      />
                    </label>
                  </div>
                  <p className="text-xs font-normal text-slate-500">Enter whole numbers only. Hours apply to every program assigned to this course and are separate from credits. A course with 0 LAB hours is pure lecture.</p>
                </fieldset>
              </fieldset>
            )}
            {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" disabled={busy} onClick={() => dialog.current?.close()} className={secondaryClass}>Cancel</button>
              <button type="submit" disabled={busy} className={action.kind === "remove" ? removeClass : primaryClass}>
                {busy ? "Saving…" : action.kind === "rules" ? "Save prerequisites" : action.kind === "remove" ? "Remove course" : "Save course"}
              </button>
            </div>
          </form>
        )}
      </dialog>
    </>
  );
}

function ProgramRulesEditor({ course, catalog, busy }: { course: Course; catalog: Catalog; busy: boolean }) {
  const programs = catalog.programs.filter((item) => course.program_ids.includes(item.program_id));
  const computerScience = programs.find((item) => item.program_id === "CS-02");
  const [program, setProgram] = useState(programs[0]?.program_id ?? "");
  const [rule, setRule] = useState(course.program_rules[program] ?? blankRule);
  return (
    <fieldset disabled={busy} className="space-y-4">
      <label className="block text-sm font-medium">Program
        <select name="program_id" className={fieldClass} value={program} onChange={(event) => {
          setProgram(event.target.value);
          setRule(course.program_rules[event.target.value] ?? blankRule);
        }}>
          {programs.map((item) => <option key={item.program_id} value={item.program_id}>{item.program_code}</option>)}
        </select>
      </label>
      {computerScience && program !== computerScience.program_id && <button type="button" className={secondaryClass}
        onClick={() => setRule(course.program_rules[computerScience.program_id] ?? blankRule)}>Copy from {computerScience.program_code}</button>}
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Required courses</legend>
        <p className="text-sm text-slate-600">All selected courses are required. Leave all requirements empty for no prerequisites.</p>
        <div className="max-h-48 space-y-1 overflow-y-auto rounded-lg border p-2">
          {catalog.courses.filter((item) => item.course_id !== course.course_id).map((item) => (
            <label key={item.course_id} className="flex items-start gap-2 rounded px-2 py-1 text-sm hover:bg-slate-50">
              <input type="checkbox" name="prerequisite_course_ids" value={item.course_id}
                checked={rule.prerequisite_course_ids.includes(item.course_id)}
                onChange={(event) => setRule({ ...rule, prerequisite_course_ids: event.target.checked
                  ? [...rule.prerequisite_course_ids, item.course_id]
                  : rule.prerequisite_course_ids.filter((id) => id !== item.course_id) })}
                className="mt-0.5 h-4 w-4 shrink-0 accent-blue-600" />
              <span>{item.course_code} · {item.course_name}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-medium">Minimum year standing
          <input name="minimum_year" type="text" inputMode="numeric" pattern="[1-4]" maxLength={1} title="Whole number from 1 to 4" className={fieldClass} value={rule.minimum_year ?? ""}
            onChange={(event) => {
              const cleaned = sanitizeWholeNumber(event.target.value, 1);
              setRule({ ...rule, minimum_year: cleaned ? Number(cleaned) : null });
            }} />
        </label>
        <label className="text-sm font-medium">Minimum credits (%)
          <input name="minimum_credit_percent" type="text" inputMode="numeric" pattern="[0-9]{1,3}" maxLength={3} title="Whole number from 1 to 100" className={fieldClass} value={rule.minimum_credit_percent ?? ""}
            onChange={(event) => {
              const cleaned = sanitizeWholeNumber(event.target.value, 3);
              setRule({ ...rule, minimum_credit_percent: cleaned ? Number(cleaned) : null });
            }} />
        </label>
      </div>
    </fieldset>
  );
}

"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import SuccessToast, { prepareToastSound } from "@/components/success-toast";
import { registrationGroups, strandLabels, type Field, type Program } from "@/lib/registrations";

export type StudentRecord = {
  values: Record<string, string>;
  programId: string;
  yearLevel: number;
  studentNumber: string;
  programs: Program[];
};

const inputClass = "mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100";
const sectionTitle = "bg-slate-950 px-3 py-2 text-sm font-bold uppercase tracking-wide text-white";

export default function StudentEditor({ id, record }: { id: string; record: StudentRecord }) {
  const [saved, setSaved] = useState({ ...record.values, program_id: record.programId, year_level: String(record.yearLevel) } as Record<string, string>);
  const [draft, setDraft] = useState(saved);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const legacyFields: Field[] = [
    { key: "high_school", label: "High school" },
    { key: "high_school_year_graduated", label: "Graduation year", type: "year" },
  ];
  const groups = [...registrationGroups, ...(legacyFields.some(({ key }) => key in saved) ? [{ title: "Previous school record", fields: legacyFields }] : [])];
  const dirty = Object.keys(draft).some((key) => draft[key] !== saved[key]);

  function update(key: string, value: string) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !dirty) return;
    const { program_id, year_level, ...fields } = draft;
    const changes = Object.fromEntries(Object.entries(fields).filter(([key, value]) =>
      value !== (saved[key] ?? "") && (key !== "shs_strand_other" || draft.shs_strand === "Other"),
    ));
    prepareToastSound();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/students", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action: "edit", changes,
          programId: program_id !== saved.program_id ? program_id : undefined,
          yearLevel: year_level !== saved.year_level ? year_level : undefined,
        }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result) throw new Error(result?.error ?? "Unable to save the student record.");
      const next = { ...saved, ...changes, program_id, year_level };
      setSaved(next);
      setDraft(next);
      setMessage("Student record updated.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to save the student record.");
    } finally {
      setSaving(false);
    }
  }

  function renderField(field: Field) {
    const { key, label, type, options, min, maxLength } = field;
    const required = key === "shs_strand_other" || (key !== "middle_name" && field.required !== false && Boolean(saved[key]));
    const input = { name: key, value: draft[key] ?? "", required, className: inputClass,
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => update(key, event.target.value) };
    return (
      <label key={key} className="block text-sm font-medium text-slate-700">
        {label}
        {options ? <select {...input}><option value="">Select</option>{options.map((option) => (
          <option key={option} value={option}>{key === "shs_strand" ? strandLabels[option] ?? option : option}</option>
        ))}</select> : type === "textarea" ? <textarea {...input} rows={3} maxLength={maxLength ?? 300} /> :
          <input {...input} type={type === "date" || type === "email" || type === "tel" ? type : "text"} min={min}
            maxLength={type === "year" ? 4 : maxLength ?? 300} pattern={type === "year" ? "[0-9]{4}" : undefined}
            inputMode={type === "year" ? "numeric" : type === "decimal" ? "decimal" : undefined} />}
      </label>
    );
  }

  return (
    <>
      <form onSubmit={save} aria-busy={saving} className="rounded-2xl border bg-white p-5 sm:p-8">
        <fieldset disabled={saving} className="space-y-7">
          <section className="space-y-4">
            <h2 className={sectionTitle}>Enrollment</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-medium">Program
                <select required className={inputClass} value={draft.program_id} onChange={(event) => update("program_id", event.target.value)}>
                  {record.programs.map((program) => <option key={program.program_id} value={program.program_id}>{program.program_name} ({program.program_code})</option>)}
                </select>
              </label>
              <label className="text-sm font-medium">Year level
                <select required className={inputClass} value={draft.year_level} onChange={(event) => update("year_level", event.target.value)}>
                  {[1, 2, 3, 4].map((year) => <option key={year} value={year}>Year {year}</option>)}
                </select>
              </label>
            </div>
          </section>
          {groups.map(({ title, fields }) => (
            <section key={title} className="space-y-4">
              <h2 className={sectionTitle}>{title}</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                {fields.filter(({ key }) => key !== "shs_strand_other" || draft.shs_strand === "Other").map(renderField)}
              </div>
            </section>
          ))}
        </fieldset>
        {error && <p role="alert" className="mt-5 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <Link href="/admin/students" className="rounded-xl border px-4 py-2.5 text-sm font-semibold hover:bg-slate-50">Back to students</Link>
          <button type="submit" disabled={saving || !dirty} className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
            {saving ? "Saving…" : "Save changes"}
          </button>
        </div>
      </form>
      <SuccessToast message={message} onDismiss={() => setMessage("")} />
    </>
  );
}

"use client";

import { useState } from "react";
import { apiRequest } from "@/lib/api";

type SectionChoice = { yearLevel: number; section: string };
type PreviewRow = {
  student_user_id: number;
  student_number: string;
  student_name: string;
  course_code: string;
  skip_reason: string | null;
};
type Preview = { rows: PreviewRow[]; ready_count: number; preview_token: string };

export default function SectionEnrollment({ programId, termId, choices, onSaved }: {
  programId: string;
  termId: string;
  choices: SectionChoice[];
  onSaved: () => void;
}) {
  const [selection, setSelection] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const sectionKey = (choice: SectionChoice) => choice.yearLevel + "-" + choice.section;
  const selected = choices.find((choice) => sectionKey(choice) === selection);

  async function review() {
    if (!selected || busy) return;
    setBusy(true); setPreview(null); setError(""); setMessage("");
    try {
      const result = await apiRequest<Preview>("registrar_sections", {
        method: "POST",
        body: JSON.stringify({ task: "preview_enrollment", program_id: programId, term_id: Number(termId), year_level: selected.yearLevel, section_code: selected.section }),
      });
      setPreview(result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to preview section enrollment.");
    } finally { setBusy(false); }
  }

  async function enroll() {
    if (!selected || !preview?.ready_count || busy) return;
    setBusy(true); setError("");
    try {
      const result = await apiRequest<{ message: string }>("registrar_sections", {
        method: "POST",
        body: JSON.stringify({ task: "enroll_section", program_id: programId, term_id: Number(termId), year_level: selected.yearLevel, section_code: selected.section, preview_token: preview.preview_token }),
      });
      setMessage(result.message);
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to enroll this section.");
    } finally { setPreview(null); setBusy(false); }
  }

  return (
    <section className="mt-5 overflow-hidden rounded-2xl border bg-white">
      <div className="border-b p-5">
        <h2 className="font-semibold">Enroll a section</h2>
        <p className="mt-1 text-sm text-slate-500">Review the required subjects for assigned students before adding enrollments.</p>
        {choices.length > 0 ? (
          <div className="mt-4 flex flex-wrap items-end gap-3">
            <label className="text-sm font-medium">
              Year and section
              <select value={selection} disabled={busy} onChange={(event) => {
                setSelection(event.target.value); setPreview(null); setError(""); setMessage("");
              }} className="mt-1 block rounded-lg border bg-white px-3 py-2">
                <option value="">Choose a section</option>
                {choices.map((choice) => <option key={sectionKey(choice)} value={sectionKey(choice)}>Year {choice.yearLevel} · Section {choice.section}</option>)}
              </select>
            </label>
            <button type="button" disabled={!selected || busy} onClick={review} className="rounded-lg border px-4 py-2 text-sm font-semibold text-blue-700 disabled:opacity-50">Preview enrollment</button>
            {preview && preview.ready_count > 0 && <button type="button" disabled={busy} onClick={enroll} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Confirm {preview.ready_count} subject enrollments</button>}
          </div>
        ) : <p className="mt-3 text-sm text-slate-600">Assign students to a section to preview enrollment.</p>}
        {message && <p role="status" className="mt-3 text-sm text-emerald-700">{message}</p>}
        {error && <p role="alert" className="mt-3 text-sm text-rose-700">{error}</p>}
        {preview && <p role="status" className="mt-3 text-sm text-slate-700">{preview.rows.length ? preview.ready_count + " ready · " + (preview.rows.length - preview.ready_count) + " skipped" : "No required subjects or active students found for this section."}</p>}
      </div>
      {preview && preview.rows.length > 0 && (
        <div className="max-h-80 overflow-auto">
          <table className="w-full min-w-[480px] text-left text-sm">
            <thead className="sticky top-0 bg-slate-50"><tr><th className="px-5 py-2">Student</th><th className="px-5 py-2">Subject</th><th className="px-5 py-2">Result</th></tr></thead>
            <tbody>
              {preview.rows.map((row) => (
                <tr key={row.student_user_id + "-" + row.course_code} className="border-t">
                  <td className="px-5 py-2">{row.student_name} · {row.student_number}</td>
                  <td className="px-5 py-2">{row.course_code}</td>
                  <td className="px-5 py-2">{row.skip_reason ?? "Ready"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

"use client";

import { PencilLine, UserX } from "lucide-react";
import Link from "next/link";
import { type FormEvent, useEffect, useRef, useState } from "react";
import CatalogSearch from "@/components/catalog-search";
import SuccessToast, { prepareToastSound } from "@/components/success-toast";

type Student = { id: number; fullName: string; program: string };

const columns: { key: keyof Student; label: string; render: (student: Student) => string }[] = [
  { key: "fullName", label: "Full name", render: (student) => student.fullName },
  { key: "program", label: "Program", render: (student) => student.program || "—" },
];

const rowButton = "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold";
const dialogButton = "rounded-xl px-4 py-2.5 text-sm font-semibold disabled:opacity-50";

export default function StudentRoster() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [students, setStudents] = useState<Student[]>([]);
  const [query, setQuery] = useState("");
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<Student | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/students", { signal: controller.signal });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Unable to load registered students.");
        setStudents(result.students);
      } catch (error) {
        if (!controller.signal.aborted) setLoadError(error instanceof Error ? error.message : "Unable to load registered students.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (action && !dialog.current?.open) dialog.current?.showModal();
  }, [action]);

  function openDrop(student: Student) {
    setMessage("");
    setSaveError("");
    setAction(student);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!action || saving) return;

    const student = action;
    prepareToastSound();
    setSaving(true);
    setSaveError("");
    try {
      const response = await fetch("/api/students", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "drop", id: student.id }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to update this student.");

      setStudents((current) => current.filter((item) => item.id !== student.id));
      setMessage(student.fullName + " was permanently removed.");
      dialog.current?.close();
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Unable to update this student.");
    } finally {
      setSaving(false);
    }
  }

  const searchTerms = query.toLowerCase().split(/[\s,]+/).filter(Boolean);
  const visibleStudents = students.filter((student) => {
    const searchableText = (student.fullName + " " + student.program).toLowerCase();
    return searchTerms.every((term) => searchableText.includes(term));
  }).sort((left, right) => left.fullName.localeCompare(right.fullName));
  const emptyMessage = loading ? "Loading students…" : students.length ? "No students match your search." : "No registered students to show.";
  return (
    <>
      {loadError && <p role="alert" className="mb-4 rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{loadError}</p>}
      <SuccessToast message={message} onDismiss={() => setMessage("")} />
      <div className="overflow-x-auto rounded-2xl border bg-white">
        <div className="border-b p-4 sm:px-5">
          <CatalogSearch label="Search students" placeholder="Student name or program" value={query} onChange={setQuery} />
        </div>
        <table aria-label="Registered students" aria-busy={loading} className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              {columns.map(({ key, label }) => <th key={key} scope="col" className="px-4 py-3 sm:px-5">{label}</th>)}
              <th scope="col" className="px-4 py-3 text-right sm:px-5">Actions</th>
            </tr>
          </thead>
          <tbody>
            {visibleStudents.map((student) => (
              <tr key={student.id} className="border-t">
                {columns.map(({ key, render }) => <td key={key} className="px-4 py-4 font-medium sm:px-5">{render(student)}</td>)}
                <td className="w-px whitespace-nowrap px-4 py-4 text-right sm:px-5">
                  <div className="inline-flex gap-2">
                    <Link aria-label={"Edit " + student.fullName} href={"/admin/students/" + student.id + "/edit"} className={rowButton + " border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100"}>
                      <PencilLine size={14} aria-hidden="true" className="hidden sm:block" />Edit
                    </Link>
                    <button type="button" aria-label={`Drop ${student.fullName}`} onClick={() => openDrop(student)} className={rowButton + " border-rose-200 text-rose-700 hover:bg-rose-50"}>
                      <UserX size={14} aria-hidden="true" className="hidden sm:block" />Drop
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {!loadError && visibleStudents.length === 0 && (
              <tr>
                <td colSpan={columns.length + 1} className="border-t p-8 text-center text-slate-500"><span role="status">{emptyMessage}</span></td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <dialog ref={dialog} role="alertdialog" aria-labelledby="student-action-title" aria-describedby="student-action-description"
        onCancel={(event) => { if (saving) event.preventDefault(); }} onClose={() => setAction(null)}
        className="m-auto w-11/12 max-w-lg rounded-2xl bg-white p-0 shadow-2xl backdrop:bg-slate-950/40">
        {action && (
          <form onSubmit={submit} className="p-6">
            <h2 id="student-action-title" className="text-lg font-semibold">Permanently drop this student?</h2>
            <p id="student-action-description" className="mt-2 text-sm leading-6 text-slate-600">
              {action.fullName} and all of their records (including enrollments, grades, attendance, submitted documents, and email verification history) will be permanently deleted from the database. This action cannot be undone.
            </p>
            {saveError && <p role="alert" className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{saveError}</p>}
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" disabled={saving} onClick={() => dialog.current?.close()} className={dialogButton + " border border-slate-200 text-slate-700 hover:bg-slate-50"}>Cancel</button>
              <button type="submit" disabled={saving} className={dialogButton + " bg-rose-600 text-white hover:bg-rose-700"}>
                {saving ? "Saving…" : "Drop student"}
              </button>
            </div>
          </form>
        )}
      </dialog>
    </>
  );
}

"use client";

import { PencilLine, Plus } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import CatalogSearch from "@/components/catalog-search";
import SuccessToast, { prepareToastSound } from "@/components/success-toast";
import { programRequest } from "@/lib/programs";
import type { Program } from "@/lib/registrations";

const fieldClass = "mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100";
const primaryClass = "inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50";
const secondaryClass = "inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-50";

export default function ProgramCatalog() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [programs, setPrograms] = useState<Program[] | null>(null);
  const [query, setQuery] = useState("");
  const [loadError, setLoadError] = useState("");
  const [editor, setEditor] = useState<{ program?: Program } | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void programRequest<{ programs: Program[] }>({ signal: controller.signal }).then((result) => {
      setPrograms(result.programs);
    }).catch((reason) => {
      if (!controller.signal.aborted) setLoadError(reason.message);
    });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (editor && !dialog.current?.open) dialog.current?.showModal();
  }, [editor]);

  function openEditor(program?: Program) {
    setSaveError("");
    setMessage("");
    setEditor({ program });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor || saving) return;

    const form = new FormData(event.currentTarget);
    prepareToastSound();
    setSaving(true);
    setSaveError("");
    try {
      const { program } = await programRequest<{ program: Program }>({
        method: editor.program ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          program_id: editor.program?.program_id,
          program_name: form.get("program_name"),
          program_code: form.get("program_code"),
        }),
      });
      setPrograms((current) => [...(current ?? []).filter((item) => item.program_id !== program.program_id), program]);
      setMessage(editor.program ? "Program updated." : "Program added.");
      dialog.current?.close();
    } catch (reason) {
      setSaveError(reason instanceof Error ? reason.message : "Unable to save this program.");
    } finally {
      setSaving(false);
    }
  }

  const searchTerms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const visiblePrograms = (programs ?? []).filter((program) => {
    const searchableText = (program.program_code + " " + program.program_name).toLowerCase();
    return searchTerms.every((term) => searchableText.includes(term));
  }).sort((left, right) => left.program_code.localeCompare(right.program_code));
  return (
    <>
      <section aria-label="Program catalog" className="overflow-hidden rounded-2xl border bg-white">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b p-4 sm:px-5">
          <CatalogSearch label="Search programs" placeholder="Program name or acronym" value={query} onChange={setQuery} />
          <button type="button" disabled={!programs || saving} onClick={() => openEditor()} className={primaryClass}>
            <Plus size={17} aria-hidden="true" /> Add program
          </button>
        </div>
        {loadError && <p role="alert" className="p-5 text-sm text-rose-700">{loadError}</p>}
        {!programs && !loadError && <p role="status" className="p-5 text-sm text-slate-600">Loading programs…</p>}
        {programs?.length === 0 && <p className="p-5 text-sm text-slate-600">No programs in the catalog yet.</p>}
        {!!programs?.length && visiblePrograms.length === 0 && (
          <p role="status" className="p-5 text-sm text-slate-600">No programs match your search.</p>
        )}
        {visiblePrograms.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-700">
                <tr>
                  <th scope="col" className="px-4 py-3 sm:px-5">Program name</th>
                  <th scope="col" className="px-4 py-3 sm:px-5">Acronym</th>
                  <th scope="col" className="px-4 py-3 text-right sm:px-5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {visiblePrograms.map((program) => (
                  <tr key={program.program_id}>
                    <th scope="row" className="px-4 py-3 font-medium sm:px-5">{program.program_name}</th>
                    <td className="px-4 py-3 text-slate-700 sm:px-5">{program.program_code}</td>
                    <td className="px-4 py-3 text-right sm:px-5">
                      <button type="button" aria-label={"Edit " + program.program_code} onClick={() => openEditor(program)} className={secondaryClass}>
                        <PencilLine size={15} aria-hidden="true" /> Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <SuccessToast message={message} onDismiss={() => setMessage("")} />

      <dialog ref={dialog} aria-labelledby="program-dialog-title" onClose={() => setEditor(null)}
        onCancel={(event) => { if (saving) event.preventDefault(); }}
        className="m-auto max-h-[85vh] w-11/12 max-w-lg overflow-y-auto rounded-xl p-0 shadow-2xl backdrop:bg-slate-950/40">
        {editor && (
          <form onSubmit={submit} className="space-y-4 p-5 sm:p-6">
            <h2 id="program-dialog-title" className="text-lg font-semibold">{editor.program ? "Edit program" : "Add program"}</h2>
            <fieldset disabled={saving} className="space-y-4">
              <label className="block text-sm font-medium">Program name
                <input name="program_name" className={fieldClass} required maxLength={120} defaultValue={editor.program?.program_name} />
              </label>
              <label className="block text-sm font-medium">Acronym
                <input name="program_code" className={fieldClass} required maxLength={12} defaultValue={editor.program?.program_code} />
              </label>
            </fieldset>
            {saveError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{saveError}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" disabled={saving} onClick={() => dialog.current?.close()} className={secondaryClass}>Cancel</button>
              <button type="submit" disabled={saving} className={primaryClass}>{saving ? "Saving…" : "Save program"}</button>
            </div>
          </form>
        )}
      </dialog>
    </>
  );
}

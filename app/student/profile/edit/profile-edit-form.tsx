"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import ProfileEditChanges from "@/components/profile-edit-changes";
import { profileEditFields, profileEditRequest, type EditRequestsPage, type ProfileEditRequest } from "@/lib/profile-edits";
import { registrationRequest, registrationValues, type StudentApplication } from "@/lib/registrations";

const inputClass = "mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100";

export default function ProfileEditForm() {
  const [application, setApplication] = useState<StudentApplication | null>();
  const [requests, setRequests] = useState<ProfileEditRequest[]>([]);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [fieldToAdd, setFieldToAdd] = useState("");
  const [loadingError, setLoadingError] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    void Promise.all([
      registrationRequest<{ application: StudentApplication | null }>("?view=student", options),
      profileEditRequest<EditRequestsPage>("?view=student", options),
    ]).then(([profile, history]) => {
      setApplication(profile.application);
      setRequests(history.requests);
    }).catch((cause: unknown) => {
      if (!controller.signal.aborted) setLoadingError(cause instanceof Error ? cause.message : "Unable to load your profile.");
    });
    return () => controller.abort();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!application || sending) return;
    const values = registrationValues(application);
    const changed = Object.fromEntries(Object.entries(draft).filter(([key, value]) => value !== (values[key] ?? "")));
    setSending(true);
    setError("");
    try {
      await profileEditRequest("", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ changes: changed }),
      });
      setSubmitted(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to send your request.");
    } finally {
      setSending(false);
    }
  }

  if (loadingError) return <p role="alert" className="text-sm text-rose-700">{loadingError}</p>;
  if (application === undefined) return <p role="status" className="text-sm text-slate-600">Loading profile…</p>;
  if (!application) return <p className="text-sm text-slate-600">An approved application is required to request a profile edit.</p>;
  if (submitted) return (
    <section className="rounded-xl border border-emerald-200 bg-emerald-50 p-5">
      <p role="status" className="font-semibold text-emerald-900">Your edit request was sent to the registrar.</p>
      <Link href="/student/profile" className="mt-3 inline-block text-sm font-medium text-blue-700 hover:underline">Return to Student Profile</Link>
    </section>
  );

  const current = registrationValues(application);
  const request = requests[0];
  const pending = request?.status === "pending";
  return (
    <div className="max-w-3xl space-y-5">
      {request && (
        <section className="rounded-xl border bg-white p-5">
          <h2 className="font-semibold text-slate-900">Latest edit request <span className="ml-2 text-sm font-medium capitalize text-slate-600">{request.status}</span></h2>
          <ProfileEditChanges changes={request.changes} />
          {request.status === "rejected" && request.rejection_reason && (
            <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800">
              <strong className="font-semibold">Reason for rejection:</strong> {request.rejection_reason}
            </p>
          )}
        </section>
      )}
      {!pending && (
        <form onSubmit={submit} className="space-y-4 rounded-xl border bg-white p-5" aria-busy={sending}>
          <p className="text-sm text-slate-600">Choose the fields you want to change. Your profile updates after the registrar grants the request.</p>
          <div className="flex flex-wrap items-end gap-2">
            <label className="min-w-48 flex-1 text-sm font-medium">Field to edit
              <select value={fieldToAdd} onChange={(event) => setFieldToAdd(event.target.value)} className={inputClass}>
                <option value="">Select a field</option>
                {profileEditFields.filter(({ key }) => !(key in draft)).map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
              </select>
            </label>
            <button type="button" disabled={!fieldToAdd || sending} onClick={() => {
              setDraft({ ...draft, [fieldToAdd]: current[fieldToAdd] ?? "" });
              setFieldToAdd("");
            }} className="rounded-lg border px-3 py-2 text-sm font-semibold text-blue-700 disabled:opacity-50">Add field</button>
          </div>
          {profileEditFields.filter(({ key }) => key in draft).map(({ key, label, type, options, min, maxLength, required }) => {
            const control = { className: inputClass, value: draft[key], required: required !== false, onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setDraft({ ...draft, [key]: event.target.value }) };
            return (
              <div key={key} className="rounded-lg border border-slate-200 p-3">
                <label className="block text-sm font-medium">
                  {label}
                  {options ? <select {...control}>{options.map((option) => <option key={option}>{option}</option>)}</select>
                    : type === "textarea" ? <textarea {...control} rows={3} maxLength={maxLength ?? 300} />
                    : <input {...control} type={type === "email" || type === "tel" || type === "date" ? type : "text"} min={min}
                      maxLength={type === "year" ? 4 : maxLength ?? 300} pattern={type === "year" ? "[0-9]{4}" : undefined}
                      inputMode={type === "year" ? "numeric" : type === "decimal" ? "decimal" : undefined} />}
                </label>
                <button type="button" onClick={() => {
                  const remaining = { ...draft };
                  delete remaining[key];
                  setDraft(remaining);
                }} className="mt-2 text-sm font-medium text-slate-600 hover:underline" aria-label={"Remove " + label}>Remove</button>
              </div>
            );
          })}
          {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
          <button type="submit" disabled={sending || !Object.keys(draft).some((key) => draft[key] !== (current[key] ?? ""))}
            className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
            {sending ? "Sending…" : "Send edit request"}
          </button>
        </form>
      )}
    </div>
  );
}

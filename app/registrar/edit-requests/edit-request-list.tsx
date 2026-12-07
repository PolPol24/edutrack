"use client";

import { useCallback, useEffect, useState } from "react";
import SuccessToast, { prepareToastSound } from "@/components/success-toast";
import ProfileEditChanges from "@/components/profile-edit-changes";
import { editStatuses, profileEditRequest, type EditRequestsPage, type EditStatus } from "@/lib/profile-edits";
import { applicationDate } from "@/lib/registrations";

type Filter = EditStatus | "all";
type Decision = { id: number; status: "granted" | "rejected" };

export default function EditRequestList() {
  const [filter, setFilter] = useState<Filter>("pending");
  const [pages, setPages] = useState([0]);
  const [results, setResults] = useState<EditRequestsPage | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [error, setError] = useState("");
  const [decision, setDecision] = useState<Decision | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const dismissMessage = useCallback(() => setMessage(""), []);
  const cursor = pages[pages.length - 1];

  useEffect(() => {
    const controller = new AbortController();
    void profileEditRequest<EditRequestsPage>("?status=" + filter + "&before=" + cursor, { signal: controller.signal })
      .then(setResults)
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Unable to load edit requests.");
      });
    return () => controller.abort();
  }, [cursor, filter, refresh]);

  async function save() {
    if (!decision || saving) return;
    prepareToastSound();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      await profileEditRequest("", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ edit_request_id: decision.id, status: decision.status }),
      });
      setMessage(decision.status === "granted" ? "Request granted. The student profile was updated." : "Request rejected.");
      setDecision(null);
      setRefresh((value) => value + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save this decision.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="overflow-hidden rounded-2xl border bg-white">
      <div className="border-b p-5">
        <label className="flex flex-wrap items-center gap-3 text-sm font-medium text-slate-700">Request status
          <select value={filter} disabled={saving} onChange={(event) => {
            setResults(null);
            setError("");
            setDecision(null);
            setPages([0]);
            setFilter(event.target.value as Filter);
          }} className="rounded-lg border bg-white px-3 py-2 capitalize">
            {[...editStatuses, "all"].map((status) => <option key={status} value={status}>{status}</option>)}
          </select>
        </label>
      </div>
      <SuccessToast message={message} onDismiss={dismissMessage} />
      {error && <p role="alert" className="mx-5 mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
      {!results && !error && <p role="status" className="p-5 text-sm text-slate-600">Loading edit requests…</p>}
      {results?.requests.length === 0 && <p className="p-5 text-sm text-slate-600">No edit requests match this status.</p>}
      {results?.requests.map((request) => (
        <article key={request.edit_request_id} className="border-b p-5 last:border-b-0">
          <h2 className="font-semibold text-slate-900">{request.full_name}</h2>
          <p className="mt-1 text-sm text-slate-600">
            <span className="capitalize">{request.status}</span> · {applicationDate(request.created_at)}
            {request.student_number && <> · Student {request.student_number}</>}
          </p>
          <ProfileEditChanges changes={request.changes} />
          {request.status === "pending" && (
            <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
              {decision?.id === request.edit_request_id ? (
                <>
                  <p className="mr-auto text-sm font-medium text-slate-700">
                    {decision.status === "granted" ? "Apply the changes shown above?" : "Reject these proposed changes?"}
                  </p>
                  <button type="button" disabled={saving} onClick={() => setDecision(null)} className="rounded-lg border px-3 py-2 text-sm font-semibold">Cancel</button>
                  <button type="button" disabled={saving} onClick={save} className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">
                    {saving ? "Saving…" : decision.status === "granted" ? "Confirm grant" : "Confirm rejection"}
                  </button>
                </>
              ) : (
                <>
                  <button type="button" disabled={saving} onClick={() => setDecision({ id: request.edit_request_id, status: "rejected" })}
                    className="rounded-lg border border-rose-200 px-3 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50">Reject</button>
                  <button type="button" disabled={saving} onClick={() => setDecision({ id: request.edit_request_id, status: "granted" })}
                    className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700">Grant</button>
                </>
              )}
            </div>
          )}
        </article>
      ))}
      {(pages.length > 1 || results?.hasMore) && (
        <div className="flex items-center justify-between border-t p-5 text-sm">
          <button type="button" disabled={saving || !results || pages.length === 1} onClick={() => {
            setDecision(null);
            setError("");
            setResults(null);
            setPages(pages.slice(0, -1));
          }} className="rounded-lg border px-3 py-2 disabled:opacity-50">Previous</button>
          <button type="button" disabled={saving || !results?.hasMore} onClick={() => {
            const last = results?.requests[results.requests.length - 1];
            if (!last) return;
            setDecision(null);
            setError("");
            setResults(null);
            setPages([...pages, last.edit_request_id]);
          }} className="rounded-lg border px-3 py-2 disabled:opacity-50">Next</button>
        </div>
      )}
    </section>
  );
}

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
  const [rejectionReason, setRejectionReason] = useState("");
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
    const trimmedReason = rejectionReason.trim();
    if (decision.status === "rejected" && !trimmedReason) {
      setError("Enter a reason for rejecting this profile edit request.");
      return;
    }
    prepareToastSound();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      await profileEditRequest("", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          edit_request_id: decision.id,
          status: decision.status,
          rejection_reason: decision.status === "rejected" ? trimmedReason : undefined,
        }),
      });
      setMessage(
        decision.status === "granted"
          ? "Request granted. The student profile was updated."
          : "Request rejected. The student has been notified.",
      );
      setDecision(null);
      setRejectionReason("");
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
            setRejectionReason("");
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
          {request.status === "rejected" && request.rejection_reason && (
            <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800">
              <strong className="font-semibold">Rejection reason:</strong> {request.rejection_reason}
            </p>
          )}
          {request.status === "pending" && (
            <div className="mt-4">
              {decision?.id === request.edit_request_id ? (
                decision.status === "rejected" ? (
                  <div className="space-y-3 rounded-xl border border-rose-200 bg-rose-50 p-4">
                    <label className="block text-sm font-medium text-slate-800">
                      Reason for rejection <span className="text-rose-600">*</span>
                      <textarea
                        rows={3}
                        maxLength={500}
                        required
                        disabled={saving}
                        value={rejectionReason}
                        onChange={(event) => {
                          setRejectionReason(event.target.value);
                          if (error) setError("");
                        }}
                        placeholder="Explain why these changes were rejected (this reason will be sent to the student)."
                        className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                      />
                    </label>
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => {
                          setDecision(null);
                          setRejectionReason("");
                          setError("");
                        }}
                        className="rounded-lg border bg-white px-3 py-2 text-sm font-semibold"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={saving || !rejectionReason.trim()}
                        onClick={save}
                        className="rounded-lg bg-rose-600 px-3 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                      >
                        {saving ? "Saving…" : "Confirm rejection"}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <p className="mr-auto text-sm font-medium text-slate-700">Apply the changes shown above?</p>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => {
                        setDecision(null);
                        setRejectionReason("");
                        setError("");
                      }}
                      className="rounded-lg border px-3 py-2 text-sm font-semibold"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={save}
                      className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                    >
                      {saving ? "Saving…" : "Confirm grant"}
                    </button>
                  </div>
                )
              ) : (
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => {
                      setDecision({ id: request.edit_request_id, status: "rejected" });
                      setRejectionReason("");
                      setError("");
                    }}
                    className="rounded-lg border border-rose-200 px-3 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50"
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => {
                      setDecision({ id: request.edit_request_id, status: "granted" });
                      setRejectionReason("");
                      setError("");
                    }}
                    className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                  >
                    Grant
                  </button>
                </div>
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

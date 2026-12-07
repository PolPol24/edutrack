"use client";

import { Check, Download, FileText, PencilLine, X } from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import SuccessToast, { prepareToastSound } from "@/components/success-toast";
import {
  applicationDate, applicationNumber, applicationStatusLabels, registrationDisplayValues, registrationGroups, registrationLabels, registrationRequest,
  type Application, type ApplicationStatus, type IssuedCredentials,
} from "@/lib/registrations";

const statuses = ["pending", "revision_required", "approved", "rejected", "all"] as const;
const statusClasses: Record<ApplicationStatus, string> = {
  pending: "bg-amber-50 text-amber-800",
  approved: "bg-emerald-50 text-emerald-800",
  rejected: "bg-rose-50 text-rose-800",
  revision_required: "bg-amber-100 text-amber-900",
};
type Filter = (typeof statuses)[number];
type Review = { application: Application; action: "approve" | "reject" | "request_revision" | "reset_credentials" };
type Page = { applications: Application[]; hasMore: boolean };
const actions: Record<Review["action"], { title: string; button: string }> = {
  approve: { title: "Approve application?", button: "Approve" },
  reject: { title: "Reject application?", button: "Reject" },
  request_revision: { title: "Send application for revision?", button: "Send for revision" },
  reset_credentials: { title: "Issue a new temporary password?", button: "Generate password" },
};

function applicantName(application: Application) {
  return [application.first_name, application.application_details.middle_name, application.last_name, application.application_details.name_suffix].filter(Boolean).join(" ");
}

function ApplicationDetails({ application }: { application: Application }) {
  const fields = registrationDisplayValues(application);
  return (
    <div className="space-y-4">
      <div className="rounded-xl border p-4 text-sm">
        <h3 className="font-semibold">Program choices</h3>
        <ol className="mt-1 list-decimal pl-5">
          {application.program_choices.map((program) => (
            <li key={program.program_id}>{program.program_code} · {program.program_name}</li>
          ))}
        </ol>
        {application.request_status === "approved" && <p className="mt-2">Enrolled in {application.program_name}</p>}
        {fields.high_school && <p className="mt-2">Previous high school record: {fields.high_school}</p>}
      </div>
      <dl className="grid gap-3 rounded-xl border bg-slate-50 p-4 sm:grid-cols-3">
        {registrationGroups.flatMap((group) => group.fields).map(({ key, label }) => (
          <div key={key} className="min-w-0">
            <dt className="text-xs font-semibold text-slate-500">{label}</dt>
            <dd className="whitespace-pre-wrap break-words text-sm text-slate-900">{fields[key] ?? "—"}</dd>
          </div>
        ))}
      </dl>
      <div className="rounded-xl border p-4">
        <h3 className="font-semibold text-slate-900">Application files</h3>
        <ul className="mt-3 grid gap-3 sm:grid-cols-2">
          {application.files.map((file) => {
            const href = "/api/applications?file_id=" + file.file_id;
            const image = file.mime_type.startsWith("image/");
            return (
              <li key={file.file_id} className="min-w-0 rounded-lg border border-slate-200 p-3 text-sm">
                <p className="font-medium">{registrationLabels[file.file_kind] ?? file.file_kind}</p>
                {image && (
                  <a href={href} target="_blank" rel="noopener noreferrer" className="mt-2 block w-fit">
                    <Image src={href} alt={registrationLabels[file.file_kind] ?? "Application image"} width={208} height={112} unoptimized className="max-h-28 w-auto rounded-md border object-contain" />
                  </a>
                )}
                <p className="mt-1 break-words text-xs text-slate-500">{file.original_name}</p>
                <a href={href + "&download=1"} className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 hover:underline"
                  aria-label={"Download " + (registrationLabels[file.file_kind] ?? file.original_name)}>
                  <Download size={15} aria-hidden="true" /> Download
                </a>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

export default function ReviewQueue({ admission = false }: { admission?: boolean }) {
  const [filter, setFilter] = useState<Filter>("pending");
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [requests, setRequests] = useState<Page | null>(null);
  const [loadError, setLoadError] = useState("");
  const [review, setReview] = useState<Review | null>(null);
  const [saving, setSaving] = useState(false);
  const [reviewError, setReviewError] = useState("");
  const [reasons, setReasons] = useState([""]);
  const [message, setMessage] = useState("");
  const dismissMessage = useCallback(() => setMessage(""), []);
  const [credentials, setCredentials] = useState<(IssuedCredentials & { name: string; contact: string }) | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (review && !dialog.current?.open) dialog.current?.showModal();
  }, [review]);

  useEffect(() => {
    const controller = new AbortController();
    void registrationRequest<Page>("?status=" + filter + "&page=" + page, { signal: controller.signal })
      .then(setRequests)
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setLoadError(cause instanceof Error ? cause.message : "Unable to load applications.");
      });
    return () => controller.abort();
  }, [filter, page, revision]);

  function selectPage(number: number, status = filter) {
    if (page === number && filter === status) return;
    setRequests(null);
    setLoadError("");
    setPage(number);
    setFilter(status);
  }

  function openReview(application: Application, action: Review["action"]) {
    setReview({ application, action });
    setReasons([""]);
    setReviewError("");
  }

  function updateReason(index: number, value: string) {
    setReasons((current) => {
      const next = current.map((reason, position) => position === index ? value : reason);
      while (next.length > 1 && !next.at(-1)?.trim() && !next.at(-2)?.trim()) next.pop();
      if (next.at(-1)?.trim() && next.length < 30) next.push("");
      return next;
    });
  }

  async function submitReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!review || saving) return;
    setReviewError("");
    prepareToastSound();
    setSaving(true);
    setMessage("");
    const form = new FormData(event.currentTarget);
    try {
      const result = await registrationRequest<{ credentials: IssuedCredentials | null }>("", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          request_id: review.application.request_id,
          action: review.action,
          revision_number: review.application.revision_number,
          review_note: form.get("review_note") ?? "",
          program_id: review.action === "approve" ? form.get("program_id") : undefined,
          revision_reasons: review.action === "request_revision" ? reasons.map((reason) => reason.trim()).filter(Boolean) : undefined,
        }),
      });
      setCredentials(result.credentials ? {
        ...result.credentials, name: applicantName(review.application), contact: review.application.email,
      } : null);
      const messages: Record<Review["action"], string> = {
        approve: "Application approved. The student can now access their portal.",
        reject: "Application rejected.",
        request_revision: "Application sent for revision. The applicant can see the reasons on their dashboard.",
        reset_credentials: "New temporary password issued.",
      };
      setMessage(messages[review.action]);
      setLoadError("");
      setRevision((current) => current + 1);
      dialog.current?.close();
    } catch (cause) {
      setReviewError(cause instanceof Error ? cause.message : "Unable to save the review.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="overflow-hidden rounded-2xl border bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b p-5">
        <label className="flex items-center gap-3 text-sm font-medium text-slate-700">
          Application status
          <select value={filter} onChange={(event) => selectPage(1, event.target.value as Filter)} className="rounded-lg border bg-white px-3 py-2 capitalize">
            {statuses.map((status) => <option key={status} value={status}>{status === "all" ? "All" : applicationStatusLabels[status]}</option>)}
          </select>
        </label>
      </div>

      <SuccessToast message={message} onDismiss={dismissMessage} />
      {credentials && (
        <section className="mx-5 my-4 rounded-xl border border-blue-200 bg-blue-50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">Sign-in details for {credentials.name}</h2>
            <button type="button" onClick={() => setCredentials(null)} className="text-sm font-semibold text-blue-800 hover:underline">Hide details</button>
          </div>
          <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
            <div><dt className="text-slate-600">Applicant contact</dt><dd className="break-all">{credentials.contact}</dd></div>
            {credentials.studentNumber && <div><dt className="text-slate-600">Student number</dt><dd>{credentials.studentNumber}</dd></div>}
            <div><dt className="text-slate-600">Sign-in email</dt><dd className="break-all">{credentials.schoolEmail}</dd></div>
            <div><dt className="text-slate-600">Temporary password</dt><dd><code className="break-all">{credentials.temporaryPassword}</code></dd></div>
          </dl>
          <p className="mt-3 text-sm text-slate-600">Atlas displays these details for the registrar to hand over. The student must change the temporary password at first sign-in.</p>
        </section>
      )}
      {loadError && <p role="alert" className="m-5 text-sm text-rose-700">{loadError}</p>}
      {!requests && !loadError && <p role="status" className="p-5 text-sm text-slate-500">Loading applications…</p>}
      {requests?.applications.length === 0 && <p className="p-5 text-sm text-slate-500">No applications match this status.</p>}
      {requests?.applications.map((application) => (
        <article key={application.request_id} className="border-t p-5 first:border-t-0">
          <h2 className="font-semibold text-slate-900">{applicantName(application)}</h2>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-500">
            <span className={"rounded-full px-2.5 py-1 text-xs font-semibold " + statusClasses[application.request_status]}>{applicationStatusLabels[application.request_status]}</span>
            <span>{applicationNumber(application.request_id)} · {application.program_code} · Year {application.year_level}</span>
            <span>Submitted {applicationDate(application.created_at)}</span>
          </div>
          <details className="mt-3">
            <summary className="w-fit cursor-pointer rounded px-1 py-2 text-sm font-semibold text-blue-700">View application</summary>
            <ApplicationDetails application={application} />
            {application.review_note && <p className="mt-4 text-sm text-slate-600"><strong>Review note</strong> {application.review_note}</p>}
            {application.revision_reasons.length > 0 && (
              <div className="mt-4 text-sm text-slate-700">
                <p className="font-semibold">Revision reasons</p>
                <ul className="mt-1 list-disc space-y-1 pl-5">
                  {application.revision_reasons.map((reason, index) => <li key={index} className="whitespace-pre-wrap break-words">{reason}</li>)}
                </ul>
              </div>
            )}
            {application.school_email && (
              <p className="mt-4 break-words text-sm text-slate-600">EduTrack login email {application.school_email}
                {application.student_number && <> · Student {application.student_number}</>}
              </p>
            )}
            {!admission && application.request_status === "pending" && (
              <div className="mt-4 flex flex-wrap justify-end gap-2">
                <button type="button" onClick={() => openReview(application, "reject")} className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50"><X size={16} aria-hidden="true" /> Reject</button>
                <button type="button" onClick={() => openReview(application, "approve")} className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700"><Check size={16} aria-hidden="true" /> Approve</button>
              </div>
            )}
            {application.can_reset_password && <button type="button" onClick={() => openReview(application, "reset_credentials")} className="mt-3 text-sm font-semibold text-blue-700 hover:underline">Generate a new temporary password</button>}
          </details>
          {admission && application.request_status === "pending" && (
            <div className="mt-3 flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => openReview(application, "request_revision")} className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 px-3 py-2 text-sm font-semibold text-amber-800 hover:bg-amber-50"><PencilLine size={16} aria-hidden="true" /> Send for revision</button>
              <button type="button" onClick={() => openReview(application, "approve")} className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700"><Check size={16} aria-hidden="true" /> Approve</button>
            </div>
          )}
        </article>
      ))}
      {(page > 1 || requests?.hasMore) && (
        <div className="flex items-center justify-between gap-3 border-t p-5 text-sm text-slate-700">
          <button type="button" onClick={() => selectPage(page - 1)} disabled={page === 1 || !requests} className="rounded-lg border px-3 py-2 disabled:opacity-45">Previous</button>
          <span>Page {page}</span>
          <button type="button" onClick={() => selectPage(page + 1)} disabled={!requests?.hasMore} className="rounded-lg border px-3 py-2 disabled:opacity-45">Next</button>
        </div>
      )}

      <dialog ref={dialog} aria-labelledby="review-title" onClose={() => setReview(null)}
        onCancel={(event) => { if (saving) event.preventDefault(); }}
        className="m-auto max-h-[85vh] w-11/12 max-w-md overflow-y-auto rounded-2xl bg-white p-0 shadow-2xl backdrop:bg-slate-950/40">
        {review && (
          <form onSubmit={submitReview} className="space-y-4 p-6">
            <div>
              <h2 id="review-title" className="text-lg font-semibold">{actions[review.action].title}</h2>
              <p className="mt-1 flex items-center gap-2 text-sm text-slate-600">
                <FileText size={16} aria-hidden="true" /> {applicantName(review.application)} · {applicationNumber(review.application.request_id)}
              </p>
            </div>
            {review.action === "approve" && (
              <label className="block text-sm font-medium">Program to enroll in
                <select name="program_id" required disabled={saving} defaultValue={review.application.program_choices.length === 1 ? review.application.program_choices[0].program_id : ""} className="mt-1 block w-full rounded-lg border p-2 font-normal">
                  <option value="" disabled>Select a program</option>
                  {review.application.program_choices.map((program, index) => (
                    <option key={program.program_id} value={program.program_id}>{index + 1}. {program.program_code} · {program.program_name}</option>
                  ))}
                </select>
              </label>
            )}
            {review.action === "reset_credentials" ? (
              <p className="text-sm text-slate-600">Issuing a new password invalidates the previous temporary password.</p>
            ) : review.action === "request_revision" ? (
              <fieldset className="space-y-3" disabled={saving}>
                <legend className="mb-2 text-sm text-slate-600">Enter what the applicant should change. Another field appears as you type.</legend>
                {reasons.map((reason, index) => (
                  <label key={index} className="block text-sm font-medium">
                    Reason {index + 1}
                    <textarea rows={2} maxLength={500} value={reason} onChange={(event) => updateReason(index, event.target.value)}
                      className="mt-1 block w-full rounded-lg border p-2 font-normal" />
                  </label>
                ))}
              </fieldset>
            ) : (
              <label htmlFor="review-note" className="block text-sm font-medium">Review note <span className="font-normal text-slate-500">Optional</span>
                <textarea id="review-note" name="review_note" rows={3} maxLength={500} className="mt-1 block w-full rounded-lg border p-2 font-normal" />
              </label>
            )}
            {reviewError && <p role="alert" className="text-sm text-rose-700">{reviewError}</p>}
            <div className="flex justify-end gap-3">
              <button type="button" disabled={saving} onClick={() => dialog.current?.close()} className="rounded-lg border px-4 py-2 text-sm font-semibold">Cancel</button>
              <button type="submit" disabled={saving || (review.action === "request_revision" && !reasons.some((reason) => reason.trim()))} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60">{saving ? "Saving…" : actions[review.action].button}</button>
            </div>
          </form>
        )}
      </dialog>
    </section>
  );
}

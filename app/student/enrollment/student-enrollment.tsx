"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, RefreshCw, RotateCcw, Trash2 } from "lucide-react";
import Link from "next/link";
import { enrollmentRequest, semesterLabel, type EnrollmentContext, type EnrollmentCourse, type EnrollmentPlan, type EnrollmentReceipt } from "@/lib/enrollment";

function SubjectList({
  title,
  courses,
  blocked = false,
  actionLabel,
  actionVariant = "drop",
  actionDisabled = false,
  onAction,
}: {
  title: string;
  courses: EnrollmentCourse[];
  blocked?: boolean;
  actionLabel?: string;
  actionVariant?: "drop" | "restore";
  actionDisabled?: boolean;
  onAction?: (courseId: number) => void;
}) {
  return <section className="overflow-hidden rounded-2xl border bg-white"><h2 className="border-b px-5 py-4 font-semibold">{title} <span className="ml-1 text-sm font-normal text-slate-500">({courses.length})</span></h2>
    {courses.length ? <div className="overflow-x-auto"><table className="w-full min-w-[430px] text-left text-sm">
      <caption className="sr-only">{title}</caption>
      <thead className="border-b text-slate-600"><tr>
        <th scope="col" className="px-5 py-3">Course</th>
        <th scope="col" className="px-5 py-3">Instructor</th>
        <th scope="col" className="px-5 py-3 text-right">Credits</th>
        {onAction && <th scope="col" className="px-5 py-3 text-right">Action</th>}
      </tr></thead>
      <tbody className="divide-y">{courses.map(course => <tr key={course.course_id}>
        <th scope="row" className="px-5 py-4 font-semibold">{course.course_code} <span className="ml-1 font-normal">{course.course_title}</span>
          {course.teaching_section && <span className="mt-1 block font-normal text-slate-500">Section {course.teaching_section}</span>}
          {blocked && <ul className="mt-2 space-y-1 font-normal text-rose-700">{course.reasons.map((reason, i) => <li key={i}>{reason.message}</li>)}</ul>}
        </th><td className="px-5 py-4 text-slate-600">{course.instructor_name ?? (course.offering_id ? "Awaiting assignment" : "—")}</td>
        <td className="px-5 py-4 text-right tabular-nums text-slate-600">{course.credits}</td>
        {onAction && <td className="px-5 py-4 text-right">
          <button
            type="button"
            disabled={actionDisabled}
            onClick={() => onAction(course.course_id)}
            className={actionVariant === "restore"
              ? "inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-50"
              : "inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"}
          >
            {actionVariant === "restore" ? <RotateCcw size={14} aria-hidden="true" /> : <Trash2 size={14} aria-hidden="true" />}
            {actionLabel}
          </button>
        </td>}
      </tr>)}</tbody>
    </table></div> : <p className="px-5 py-5 text-sm text-slate-500">No subjects in this group.</p>}
  </section>;
}

export default function StudentEnrollment() {
  const [context, setContext] = useState<EnrollmentContext | null>(null);
  const [preview, setPreview] = useState<{ preview_id: string; plan: EnrollmentPlan } | null>(null);
  const [receipt, setReceipt] = useState<EnrollmentReceipt | null>(null);
  const [loading, setLoading] = useState(true); const [busy, setBusy] = useState(false);
  const [error, setError] = useState(""); const [confirmError, setConfirmError] = useState("");
  const [advanceId, setAdvanceId] = useState("");
  const [droppedIds, setDroppedIds] = useState<number[]>([]);
  const dialog = useRef<HTMLDialogElement>(null); const confirmationKey = useRef("");
  const load = useCallback(async () => {
    setLoading(true); setError(""); setPreview(null); setAdvanceId(""); setDroppedIds([]);
    try {
      const current = await enrollmentRequest<EnrollmentContext>("/api/enrollment"); setContext(current); setReceipt(current.receipt);
      if (current.available && !current.receipt) {
        const generated = await enrollmentRequest<{ preview_id: string; plan: EnrollmentPlan }>("/api/enrollment", { action: "preview" });
        setPreview(generated); confirmationKey.current = crypto.randomUUID();
      }
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to load enrollment."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  async function regeneratePreview(nextAdvanceId: string, nextDroppedIds: number[]) {
    if (!preview || busy) return;
    setBusy(true); setError("");
    try {
      const generated = await enrollmentRequest<{ preview_id: string; plan: EnrollmentPlan }>("/api/enrollment", {
        action: "preview",
        advance_course_id: nextAdvanceId === "" ? null : Number(nextAdvanceId),
        dropped_course_ids: nextDroppedIds,
      });
      setPreview(generated);
      setAdvanceId(nextAdvanceId);
      setDroppedIds(nextDroppedIds);
      confirmationKey.current = crypto.randomUUID();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to update your selection."); }
    finally { setBusy(false); }
  }
  async function updateSelection() {
    await regeneratePreview(advanceId, droppedIds);
  }
  function dropCourse(courseId: number) {
    if (droppedIds.includes(courseId)) return;
    void regeneratePreview(advanceId, [...droppedIds, courseId]);
  }
  function restoreCourse(courseId: number) {
    void regeneratePreview(advanceId, droppedIds.filter(id => id !== courseId));
  }
  async function confirm() {
    if (!preview || busy) return; setBusy(true); setConfirmError("");
    try {
      const saved = await enrollmentRequest<{ receipt: EnrollmentReceipt }>("/api/enrollment", {
        action: "confirm", preview_id: preview.preview_id, plan_hash: preview.plan.plan_hash, idempotency_key: confirmationKey.current,
      });
      setReceipt(saved.receipt); setPreview(null); dialog.current?.close();
    } catch (reason) { setConfirmError(reason instanceof Error ? reason.message : "Unable to confirm enrollment."); }
    finally { setBusy(false); }
  }
  async function confirmUnlocked() {
    const review = context?.conditional;
    if (!review?.courses.length || busy) return;
    setBusy(true); setConfirmError("");
    try {
      const saved = await enrollmentRequest<{ receipt: EnrollmentReceipt }>("/api/enrollment", {
        action: "confirm_conditional", plan_hash: review.plan_hash,
      });
      setReceipt(saved.receipt);
      dialog.current?.close();
      await load();
    } catch (reason) { setConfirmError(reason instanceof Error ? reason.message : "Unable to add the newly eligible subjects."); }
    finally { setBusy(false); }
  }
  const plan = receipt?.plan ?? preview?.plan;
  const active = (courses: EnrollmentCourse[]) => receipt ? courses.filter(course => receipt.active_course_ids.includes(course.course_id)) : courses;
  const approved = active(plan?.approved ?? []);
  const retakes = active(plan?.retakes ?? []);
  const dropped = plan?.dropped ?? [];
  const nextYear = active(plan?.advance_course ? [plan.advance_course] : []);
  const conditional = receipt ? context?.conditional : null;
  const unlocked = conditional?.courses ?? [];
  const pending = conditional
    ? [...(plan?.blocked ?? []).filter(course => !conditional.held_ids.includes(course.course_id)), ...conditional.blocked]
    : plan?.blocked ?? [];
  const heldForIncomplete = pending.filter(course => course.reasons.some(reason => reason.code === "PREREQUISITE_INCOMPLETE"));
  const completed = [...(plan?.completed ?? []), ...(conditional?.completed ?? [])];
  const eligible = approved.length + retakes.length + nextYear.length;
  const selectionChanged = advanceId !== (preview?.plan.advance_course?.course_id.toString() ?? "");
  const canDrop = !receipt && Boolean(context?.available);
  return <div className="max-w-5xl space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-white p-5">
      <div><p className="font-semibold">{plan?.academic_year ?? (context?.term ? `${context.term.academic_year_start}–${Number(context.term.academic_year_start) + 1}` : "Academic term unavailable")}</p>
        <p className="mt-1 text-sm text-slate-600">{plan ? semesterLabel(plan.semester) : context?.term ? semesterLabel(Number(context.term.semester)) : ""}{plan ? ` · ${plan.section}` : ""}</p></div>
      <button type="button" disabled={loading || busy} onClick={() => void load()} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium disabled:opacity-50"><RefreshCw size={16} />Refresh</button>
    </div>
    {loading && <p role="status" className="rounded-xl border bg-white p-5">Pre-filling your available subjects…</p>}
    {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</p>}
    {!loading && !context?.available && context?.message && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-amber-900">{context.message}</p>}
    {receipt && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-900">
      <p className="flex items-center gap-2 font-semibold"><CheckCircle2 size={18} />{heldForIncomplete.length ? "Conditional enrollment confirmed" : "Enrollment confirmed"}</p>
      <p className="mt-2 text-sm">Receipt #{receipt.submission_id} · Confirmed {receipt.confirmed_at} (campus server time).</p>
      {dropped.length > 0 && <p className="mt-2 text-sm">You dropped {dropped.length} available {dropped.length === 1 ? "subject" : "subjects"} this term. Your status is marked as <strong>Irregular</strong> on your <Link href="/student/dashboard" className="font-semibold underline">dashboard</Link>.</p>}
    </div>}
    {plan && <>
      <div className={`grid gap-4 sm:grid-cols-3 ${dropped.length > 0 ? "lg:grid-cols-4" : ""}`}>
        {[
          [receipt ? "Active regular subjects" : "Available subjects", approved.length],
          ["Retake subjects", retakes.length],
          ...(dropped.length > 0 ? [["Dropped subjects", dropped.length] as const] : []),
          [receipt ? "Active credits" : "Total credits", receipt?.active_credits ?? plan.total_credits],
        ].map(([label, value]) => <div key={label} className="rounded-2xl border bg-white p-5"><p className="text-sm text-slate-500">{label}</p><p className="mt-1 text-2xl font-bold">{value}</p></div>)}
      </div>
      {!receipt && <p className="text-sm text-slate-600">Your available subjects for this year level and semester are pre-filled from your program checklist. You may drop any available subjects before confirming—dropping subjects will mark you as an irregular student on your dashboard. Seats are checked again when you confirm.</p>}
      {!receipt && dropped.length > 0 && <div role="status" className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-700" aria-hidden="true" />
        <p><strong>Irregular student notice:</strong> You have dropped {dropped.length} available {dropped.length === 1 ? "subject" : "subjects"}. Confirming your enrollment with dropped subjects will mark you as an <strong>Irregular</strong> student on your dashboard.</p>
      </div>}
      {receipt && <p className="text-sm text-slate-600">View finalized results in <Link href="/student/grades" className="font-semibold text-blue-700 underline">Grades</Link>.</p>}
      <SubjectList
        title={receipt ? "Enrolled subjects" : "Available for enrollment"}
        courses={approved}
        actionLabel={canDrop ? "Drop" : undefined}
        actionVariant="drop"
        actionDisabled={loading || busy}
        onAction={canDrop ? dropCourse : undefined}
      />
      <SubjectList
        title="Retake subjects"
        courses={retakes}
        actionLabel={canDrop ? "Drop" : undefined}
        actionVariant="drop"
        actionDisabled={loading || busy}
        onAction={canDrop ? dropCourse : undefined}
      />
      {dropped.length > 0 && <SubjectList
        title={receipt ? "Dropped subjects (excluded from enrollment)" : "Dropped subjects"}
        courses={dropped}
        actionLabel={canDrop ? "Restore" : undefined}
        actionVariant="restore"
        actionDisabled={loading || busy}
        onAction={canDrop ? restoreCourse : undefined}
      />}
      {nextYear.length > 0 && <SubjectList title="Next-year subject" courses={nextYear} />}
      {heldForIncomplete.length > 0 && <>
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">You can enroll in your other eligible subjects. Courses waiting on an INC require a passing grade in that prerequisite before you can add them.</p>
        <SubjectList title="Waiting on an incomplete prerequisite" courses={heldForIncomplete} blocked />
      </>}
      <SubjectList title="Blocked or unavailable subjects" courses={pending.filter(course => !heldForIncomplete.includes(course))} blocked />
      {completed.length > 0 && <SubjectList title="Already completed — excluded from enrollment" courses={completed} />}
      {unlocked.length > 0 && <>
        <SubjectList title="Newly eligible subjects" courses={unlocked} />
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-white p-5">
          <p className="text-sm text-slate-600">Add these courses to your existing enrollment.</p>
          <button type="button" disabled={loading || busy} onClick={() => { setConfirmError(""); dialog.current?.showModal(); }} className="rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white disabled:opacity-50">Add eligible subjects</button>
        </div>
      </>}
      {!receipt && !!plan.advance_options?.length && <section className="rounded-2xl border bg-white p-5">
        <h2 className="font-semibold">Fill a gap with one next-year subject</h2>
        <p className="mt-2 text-sm text-slate-600">A failed prerequisite blocks one of your required subjects. You may choose one eligible subject from the next year.</p>
        <div className="mt-4 flex flex-wrap items-end gap-3"><label className="min-w-0 flex-1 text-sm font-medium">Next-year subject
          <select value={advanceId} disabled={busy || loading} onChange={event => setAdvanceId(event.target.value)} className="mt-1 block w-full rounded-lg border bg-white px-3 py-2">
            <option value="">No additional subject</option>{plan.advance_options.map(course => <option key={course.course_id} value={course.course_id}>{course.course_code} · {course.course_title} · {course.teaching_section}</option>)}
          </select></label><button type="button" disabled={!selectionChanged || loading || busy} onClick={() => void updateSelection()} className="rounded-lg border px-4 py-2 text-sm font-semibold disabled:opacity-50">Update preview</button></div>
      </section>}
      {!receipt && context?.available && <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-white p-5"><p className="text-sm text-slate-600">{selectionChanged
        ? "Update your preview before confirming."
        : !eligible && dropped.length > 0
          ? "Keep at least one available subject to confirm your enrollment."
          : `Confirm ${eligible} ${eligible === 1 ? "subject" : "subjects"} · ${plan.total_credits} credits.${dropped.length > 0 ? ` ${dropped.length} dropped ${dropped.length === 1 ? "subject" : "subjects"} will mark you as Irregular.` : " Blocked subjects will be excluded."}`}</p><button type="button" disabled={!eligible || loading || busy || selectionChanged} onClick={() => { setConfirmError(""); dialog.current?.showModal(); }} className="rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white disabled:opacity-50">Confirm enrollment</button></div>}
    </>}
    <dialog ref={dialog} onCancel={event => { if (busy) event.preventDefault(); }} aria-labelledby="confirm-enrollment-title" className="m-auto w-11/12 max-w-md rounded-2xl bg-white p-6 shadow-xl backdrop:bg-slate-950/40">
      <h2 id="confirm-enrollment-title" className="text-lg font-semibold">{receipt ? "Add newly eligible subjects?" : "Confirm your enrollment?"}</h2>
      <p className="mt-3 text-sm text-slate-600">{receipt ? `Add ${unlocked.map(course => course.course_code).join(", ")} to your current enrollment.` : `Save ${eligible} ${eligible === 1 ? "subject" : "subjects"} totaling ${plan?.total_credits ?? 0} credits.`}</p>
      {!receipt && dropped.length > 0 && <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Dropping {dropped.map(course => course.course_code).join(", ")} will mark you as an <strong>Irregular</strong> student on your dashboard.</p>}
      {confirmError && <p role="alert" className="mt-4 text-sm text-rose-700">{confirmError} Close this dialog and refresh to review the latest summary. If your connection was interrupted, retry confirmation to retrieve the saved receipt.</p>}
      <div className="mt-6 flex justify-end gap-3"><button type="button" disabled={busy} onClick={() => dialog.current?.close()} className="rounded-lg border px-4 py-2">Review subjects</button><button type="button" disabled={busy} onClick={() => void (receipt ? confirmUnlocked() : confirm())} className="rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white disabled:opacity-50">{busy ? "Confirming…" : receipt ? "Confirm additions" : "Confirm enrollment"}</button></div>
    </dialog>
  </div>;
}

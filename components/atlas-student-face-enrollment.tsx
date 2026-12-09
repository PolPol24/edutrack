"use client";

import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Camera, CircleCheck, RefreshCw, ScanFace, ShieldCheck, Smartphone } from "lucide-react";
import ActionConfirmation from "@/components/ActionConfirmation";
import type { FaceCapture } from "@/components/FaceEnrollmentCapture";
import {
  getStudentFaceEnrollment,
  revokeStudentFace,
  saveStudentFace,
  type FaceEnrollment,
} from "@/lib/student-attendance-service";

const FaceEnrollmentCapture = dynamic(() => import("@/components/FaceEnrollmentCapture"), {
  ssr: false,
  loading: () => <p role="status" className="p-3 text-sm text-slate-500">Loading camera controls…</p>,
});

export default function StudentFaceEnrollment() {
  const [enrollment, setEnrollment] = useState<FaceEnrollment>(null);
  const [consent, setConsent] = useState(false);
  const [capture, setCapture] = useState<FaceCapture | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [useMobileCamera, setUseMobileCamera] = useState(false);

  const load = useCallback(async () => {
    try {
      setEnrollment(await getStudentFaceEnrollment());
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load face enrollment status.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const ua = navigator.userAgent || "";
    const isMobileDevice =
      /Android|iPhone|iPad|iPod|Mobile|Windows Phone/i.test(ua) ||
      (window.matchMedia?.("(pointer: coarse)").matches && window.innerWidth <= 1024);
    const liveCameraUnavailable = !window.isSecureContext || !navigator.mediaDevices?.getUserMedia;
    setUseMobileCamera(isMobileDevice || liveCameraUnavailable);
    if (new URLSearchParams(window.location.search).get("enrolled") === "1") {
      setMessage("Face enrollment saved! Your face is now ready for classroom check-in.");
    }
    void load();
  }, [load]);

  async function saveFace() {
    if (!capture || !consent || busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await saveStudentFace(capture, consent);
      setMessage(result.message);
      setCapture(null);
      setConsent(false);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to enroll your face.");
    } finally {
      setBusy(false);
    }
  }

  async function revokeFace() {
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await revokeStudentFace();
      setMessage(result.message);
      setRevoking(false);
      setConsent(false);
      setCapture(null);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to revoke face enrollment.");
    } finally {
      setBusy(false);
    }
  }

  const active = enrollment?.template_status === "active";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600">
          Your student record has been approved by the registrar. Complete face enrollment once so classroom attendance kiosks can recognize you automatically.
        </p>
        <button
          type="button"
          disabled={refreshing || busy}
          onClick={() => {
            setRefreshing(true);
            void load().finally(() => setRefreshing(false));
          }}
          className="inline-flex items-center gap-2 rounded-lg border bg-white px-3 py-2 text-sm disabled:opacity-50"
        >
          <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} />
          Refresh status
        </button>
      </div>

      {error && !revoking && (
        <p role="alert" className="rounded-xl bg-rose-50 p-3.5 text-sm text-rose-700">
          {error}
          <button type="button" onClick={() => void load()} className="ml-2 font-medium underline">
            Try again
          </button>
        </p>
      )}
      {message && (
        <p role="status" className="rounded-xl bg-emerald-50 p-3.5 text-sm text-emerald-800">
          {message}
        </p>
      )}

      {loading ? (
        <p role="status" className="rounded-2xl border bg-white p-8 text-sm text-slate-500">
          Checking your face enrollment status…
        </p>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
          <section className="rounded-2xl border bg-white p-5 shadow-sm sm:p-6">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-blue-50 p-2.5 text-blue-600">
                <ScanFace size={22} />
              </div>
              <div>
                <h2 className="font-semibold text-slate-900">Biometric Face Enrollment</h2>
                <p className="text-xs text-slate-500">Local face recognition · university attendance</p>
              </div>
            </div>

            {active ? (
              <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-950">
                <p className="flex items-center gap-2 text-base font-semibold text-emerald-900">
                  <CircleCheck size={20} /> Face enrollment complete
                </p>
                <p className="mt-2">
                  Your face template is active and ready for classroom attendance kiosks. Registered on{" "}
                  <span className="font-medium">{enrollment!.created_at.slice(0, 10)}</span>.
                </p>
                <div className="mt-4 flex flex-wrap gap-3">
                  <Link
                    href="/student/schedule"
                    className="rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                  >
                    View My Schedule
                  </Link>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setRevoking(true);
                      setError("");
                    }}
                    className="rounded-lg border border-emerald-300 bg-white px-3.5 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 disabled:opacity-50"
                  >
                    Revoke &amp; re-enroll face
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                <p className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-950">
                  {enrollment
                    ? "Your previous face enrollment was revoked. Re-enroll below to use classroom attendance kiosks."
                    : "Action required: your face is not enrolled yet. Enroll your face below to check in at classroom attendance kiosks."}
                </p>

                <label className="flex items-start gap-2.5 text-sm leading-5 text-slate-700">
                  <input
                    type="checkbox"
                    checked={consent}
                    disabled={busy}
                    onChange={(e) => {
                      setConsent(e.target.checked);
                      if (!e.target.checked) setCapture(null);
                    }}
                    className="mt-1 h-4 w-4 accent-blue-600"
                  />
                  <span>
                    I consent to capturing and storing my face template in EduTrack’s local face recognition service for classroom attendance. I can revoke my enrollment at any time and request staff verification from the registrar.
                  </span>
                </label>

                {consent ? (
                  useMobileCamera ? (
                    <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4">
                      <p className="flex items-center gap-2 text-sm font-semibold text-blue-950">
                        <Smartphone size={18} className="text-blue-600" /> Mobile Camera Enrollment
                      </p>
                      <p className="mt-1.5 text-xs leading-5 text-blue-900">
                        Open the dedicated in-app camera page to capture 3 live front-camera photos directly inside EduTrack (gallery uploads are disabled).
                      </p>
                      <Link
                        href="/student/face-enrollment/camera"
                        className="mt-3.5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700"
                      >
                        <Camera size={18} /> Open camera page
                      </Link>
                    </div>
                  ) : (
                    <>
                      <FaceEnrollmentCapture onCapture={setCapture} buttonLabel="Capture my face" />
                      <p className="text-xs text-slate-500">
                        Prefer taking photos on a mobile device or over HTTP?{" "}
                        <Link href="/student/face-enrollment/camera" className="font-medium text-blue-700 underline">
                          Open mobile camera page
                        </Link>
                      </p>
                    </>
                  )
                ) : (
                  <p className="rounded-xl border border-dashed p-5 text-center text-xs text-slate-500">
                    Confirm the consent checkbox above to enable face capture.
                  </p>
                )}

                {!useMobileCamera && (
                  <button
                    type="button"
                    disabled={busy || !capture || !consent}
                    onClick={() => void saveFace()}
                    className="w-full rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {busy ? "Saving face enrollment…" : "Save face enrollment"}
                  </button>
                )}
              </div>
            )}
          </section>

          <aside className="space-y-4 rounded-2xl border bg-white p-5 shadow-sm sm:p-6">
            <div className="flex items-center gap-2.5 text-slate-900">
              <ShieldCheck size={18} className="text-blue-600" />
              <h2 className="font-semibold">Enrollment guidelines</h2>
            </div>
            <ol className="space-y-3 text-sm text-slate-600">
              <li>
                <span className="font-semibold text-slate-800">1. Good lighting:</span> Face a light source and avoid strong backlighting or shadows across your face.
              </li>
              <li>
                <span className="font-semibold text-slate-800">2. Center &amp; blink:</span> Look straight at the camera without sunglasses or face coverings, then blink naturally when prompted.
              </li>
              <li>
                <span className="font-semibold text-slate-800">3. Classroom check-in:</span> Once saved, simply walk up to your classroom’s Attendance Kiosk during class hours — your section and course are matched automatically.
              </li>
            </ol>
            <div className="rounded-xl bg-slate-50 p-3.5 text-xs leading-5 text-slate-500">
              If the kiosk cannot recognize you later, you can revoke and re-enroll your face here or ask the registrar for verified attendance assistance.
            </div>
          </aside>
        </div>
      )}

      <ActionConfirmation
        open={revoking}
        title="Revoke face enrollment?"
        description="Your stored face template will be removed from the local face recognition service. Classroom kiosks will not recognize you until you enroll again. Existing attendance history is preserved."
        confirmLabel="Revoke enrollment"
        danger
        busy={busy}
        error={error}
        onCancel={() => {
          setRevoking(false);
          setError("");
        }}
        onConfirm={revokeFace}
      />
    </div>
  );
}

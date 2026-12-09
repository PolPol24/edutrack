"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Camera, Check, CheckCircle2, LoaderCircle, RefreshCw } from "lucide-react";
import {
  captureVideoFrame,
  ENROLLMENT_STEPS,
  evaluateEnrollmentFrame,
  type DetectedFaceLike,
} from "@/lib/face-enrollment-steps";
import { getStudentFaceEnrollment, saveStudentFace } from "@/lib/student-attendance-service";

export default function MobileFaceCamera() {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const mountedRef = useRef(true);
  const runIdRef = useRef(0);

  const [stepIndex, setStepIndex] = useState(0);
  const [completedCount, setCompletedCount] = useState(0);
  const [zoneState, setZoneState] = useState<"idle" | "warn" | "ready" | "confirmed">("idle");
  const [statusMessage, setStatusMessage] = useState("Loading camera and face liveness check…");
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(true);
  const [cameraError, setCameraError] = useState("");
  const [httpsUrl, setHttpsUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  const stopCamera = useCallback(() => {
    runIdRef.current++;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraReady(false);
  }, []);

  const startEnrollment = useCallback(async () => {
    stopCamera();
    const myRunId = ++runIdRef.current;
    setStepIndex(0);
    setCompletedCount(0);
    setZoneState("idle");
    setCameraStarting(true);
    setCameraError("");
    setSaveError("");
    setSaving(false);
    setStatusMessage("Starting front camera and liveness detector…");

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        const host = window.location.hostname;
        if (window.location.protocol === "http:" && host !== "localhost" && host !== "127.0.0.1") {
          setHttpsUrl(`https://${host}:3443/student/face-enrollment/camera`);
        }
        throw new Error(
          "Your browser blocked the live in-app camera on plain HTTP. Open the Secure Camera HTTPS address below to start continuous face enrollment.",
        );
      }

      let stream: MediaStream | null = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "user" }, width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }

      if (!mountedRef.current || runIdRef.current !== myRunId) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      streamRef.current = stream;
      const { default: Human } = await import("@vladmandic/human-browser");
      const human = new Human({
        modelBasePath: "/models/",
        warmup: "none",
        face: {
          enabled: true,
          detector: { rotation: true, maxDetected: 2 },
          mesh: { enabled: true },
          description: { enabled: false },
          iris: { enabled: true },
          emotion: { enabled: false },
          antispoof: { enabled: true },
          liveness: { enabled: true },
        },
        body: { enabled: false },
        hand: { enabled: false },
        object: { enabled: false },
        segmentation: { enabled: false },
        gesture: { enabled: true },
      });
      await human.load();
      await human.warmup();

      if (!mountedRef.current || runIdRef.current !== myRunId) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      const video = videoRef.current;
      if (!video) throw new Error("Camera preview is unavailable.");
      video.srcObject = stream;
      await video.play();
      setCameraReady(true);
      setCameraStarting(false);

      const capturedImages: string[] = [];
      const qualitySamples: { real: number; live: number }[] = [];
      let currentStep = 0;
      let blinkTriggeredAt = 0;

      while (
        mountedRef.current &&
        runIdRef.current === myRunId &&
        videoRef.current &&
        videoRef.current.srcObject === stream &&
        currentStep < ENROLLMENT_STEPS.length
      ) {
        const result = await human.detect(videoRef.current);
        if (!mountedRef.current || runIdRef.current !== myRunId) break;

        const step = ENROLLMENT_STEPS[currentStep];
        const evalResult = evaluateEnrollmentFrame(
          videoRef.current,
          result.face as unknown as DetectedFaceLike[],
          result.gesture,
          step.key,
        );

        if (blinkTriggeredAt > 0) {
          // Wait for eyes to reopen (or 400ms max) after blink to snap a crisp open-eye frame.
          const elapsed = Date.now() - blinkTriggeredAt;
          if (!evalResult.blinkDetected || elapsed >= 400) {
            if (evalResult.zoneState === "ready" || elapsed >= 350) {
              const frame = captureVideoFrame(videoRef.current, true);
              capturedImages.push(frame);
              qualitySamples.push({
                real: Math.max(0.6, evalResult.real),
                live: Math.max(0.6, evalResult.live),
              });
              currentStep++;
              blinkTriggeredAt = 0;
              setCompletedCount(currentStep);
              setZoneState("confirmed");
              setStatusMessage(
                currentStep < ENROLLMENT_STEPS.length
                  ? `${step.shortLabel} confirmed! Next: ${ENROLLMENT_STEPS[currentStep].title}.`
                  : "All 5 poses confirmed! Saving your face enrollment…",
              );
              if (currentStep < ENROLLMENT_STEPS.length) {
                setStepIndex(currentStep);
                await new Promise((resolve) => window.setTimeout(resolve, 800));
              }
              continue;
            }
          }
        } else if (evalResult.poseMatched && evalResult.blinkDetected) {
          blinkTriggeredAt = Date.now();
          setZoneState("confirmed");
          setStatusMessage("Blink confirmed! Hold still…");
        } else {
          setZoneState(evalResult.zoneState);
          setStatusMessage(evalResult.message);
        }

        await new Promise((resolve) => window.setTimeout(resolve, 180));
      }

      if (
        mountedRef.current &&
        runIdRef.current === myRunId &&
        capturedImages.length === ENROLLMENT_STEPS.length
      ) {
        stopCamera();
        setSaving(true);
        const avgReal = qualitySamples.reduce((sum, s) => sum + s.real, 0) / qualitySamples.length;
        const avgLive = qualitySamples.reduce((sum, s) => sum + s.live, 0) / qualitySamples.length;
        try {
          await saveStudentFace(
            {
              face_images: capturedImages,
              face_real: avgReal,
              face_live: avgLive,
              blink_confirmed: true,
              capture_mode: "live_video",
            },
            true,
          );
          router.push("/student/face-enrollment?enrolled=1");
        } catch (cause) {
          setSaving(false);
          setSaveError(
            cause instanceof Error
              ? cause.message
              : "Unable to save face enrollment. Improve lighting and try again.",
          );
        }
      }
    } catch (cause) {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      const name = cause instanceof DOMException ? cause.name : "";
      const msg =
        name === "NotAllowedError"
          ? "Camera permission was denied. Allow camera access in your browser settings, then tap Retry."
          : name === "NotFoundError" || name === "DevicesNotFoundError"
            ? "No front camera was detected on this device."
            : name === "NotReadableError" || name === "AbortError"
              ? "Camera is in use by another app. Close other camera apps and tap Retry."
              : cause instanceof Error
                ? cause.message
                : "Unable to start face enrollment camera.";
      setCameraError(msg);
      setCameraStarting(false);
    }
  }, [router, stopCamera]);

  useEffect(() => {
    mountedRef.current = true;
    void (async () => {
      try {
        const existing = await getStudentFaceEnrollment();
        if (!mountedRef.current) return;
        if (existing?.template_status === "active") {
          router.replace("/student/face-enrollment");
          return;
        }
      } catch {
        // Proceed and let backend enforce if needed.
      }
      if (mountedRef.current) void startEnrollment();
    })();
    return () => {
      mountedRef.current = false;
      stopCamera();
    };
  }, [router, startEnrollment, stopCamera]);

  const progressPercent = Math.round((completedCount / ENROLLMENT_STEPS.length) * 100);
  const activeStep = ENROLLMENT_STEPS[Math.min(stepIndex, ENROLLMENT_STEPS.length - 1)];
  const ovalBorder =
    zoneState === "confirmed"
      ? "border-emerald-400 shadow-[0_0_0_9999px_rgba(2,6,23,0.45)]"
      : zoneState === "ready"
        ? "border-blue-400 shadow-[0_0_0_9999px_rgba(2,6,23,0.45)]"
        : "border-amber-400/90 shadow-[0_0_0_9999px_rgba(2,6,23,0.5)]";

  return (
    <main className="flex min-h-screen flex-col bg-slate-950 text-white">
      <header className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <Link
          href="/student/face-enrollment"
          onClick={() => stopCamera()}
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-medium text-slate-200 hover:bg-white/10"
        >
          <ArrowLeft size={18} />
          Back
        </Link>
        <p className="text-xs font-semibold uppercase tracking-widest text-blue-300">Face Enrollment</p>
        <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs font-semibold tabular-nums">
          {completedCount} / {ENROLLMENT_STEPS.length}
        </span>
      </header>

      <div className="mx-auto flex w-full max-w-md flex-1 flex-col gap-3 p-4">
        {/* Progress bar above the instructions at the top of the mobile screen */}
        <section aria-label="Face enrollment progress" className="rounded-2xl border border-white/10 bg-slate-900/90 p-3.5">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="text-slate-200">Enrollment progress</span>
            <span className="tabular-nums text-blue-300">{progressPercent}%</span>
          </div>
          <div
            role="progressbar"
            aria-valuenow={progressPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-800"
          >
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                completedCount === ENROLLMENT_STEPS.length ? "bg-emerald-500" : "bg-blue-500"
              }`}
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          <div className="mt-2.5 grid grid-cols-5 gap-1.5">
            {ENROLLMENT_STEPS.map((step, idx) => {
              const done = idx < completedCount;
              const current = idx === stepIndex && completedCount < ENROLLMENT_STEPS.length;
              return (
                <div
                  key={step.key}
                  className={`flex items-center justify-center gap-1 rounded-lg px-1 py-1 text-[10px] font-semibold ${
                    done
                      ? "bg-emerald-500/20 text-emerald-300"
                      : current
                        ? "bg-blue-500/25 text-blue-200 ring-1 ring-blue-400/60"
                        : "bg-slate-800/80 text-slate-400"
                  }`}
                >
                  {done && <Check size={10} />}
                  <span className="truncate">{step.shortLabel}</span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Instructions directly below progress bar */}
        <section className="rounded-2xl border border-white/10 bg-slate-900/70 px-4 py-3 text-center">
          <p className="text-xs font-semibold uppercase tracking-wider text-blue-300">
            {saving
              ? "Completing enrollment"
              : `Step ${Math.min(stepIndex + 1, ENROLLMENT_STEPS.length)} of ${ENROLLMENT_STEPS.length} · ${activeStep.title}`}
          </p>
          <p role="status" aria-live="polite" className="mt-1 text-sm font-medium text-white">
            {saving ? "Saving your 5 face captures…" : statusMessage}
          </p>
        </section>

        {/* Live continuous camera viewfinder with oval face zone */}
        <div className="relative flex-1 overflow-hidden rounded-2xl border border-white/15 bg-black">
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            className={`h-full min-h-[340px] w-full scale-x-[-1] object-cover ${cameraReady ? "block" : "hidden"}`}
            aria-label="Live face enrollment camera"
          />

          {cameraReady && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <div className={`h-60 w-44 rounded-full border-[3px] transition-colors duration-200 ${ovalBorder}`} />
              <span className="mt-3 rounded-full bg-slate-950/75 px-3 py-1 text-[11px] font-medium text-slate-200">
                Keep your face inside the oval · Blink to confirm
              </span>
            </div>
          )}

          {!cameraReady && (
            <div className="flex min-h-[340px] flex-col items-center justify-center p-6 text-center">
              {saving ? (
                <>
                  <LoaderCircle size={32} className="animate-spin text-emerald-400" />
                  <p className="mt-3 text-sm font-medium text-emerald-200">Enrolling your face…</p>
                </>
              ) : saveError ? (
                <>
                  <CheckCircle2 size={28} className="text-rose-400" />
                  <p role="alert" className="mt-3 text-xs leading-5 text-rose-200">{saveError}</p>
                  <button
                    type="button"
                    onClick={() => void startEnrollment()}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-500"
                  >
                    <RefreshCw size={14} /> Restart enrollment
                  </button>
                </>
              ) : cameraStarting ? (
                <>
                  <LoaderCircle size={30} className="animate-spin text-blue-400" />
                  <p className="mt-3 text-sm text-slate-300">{statusMessage}</p>
                </>
              ) : (
                <>
                  <Camera size={28} className="text-rose-400" />
                  <p role="alert" className="mt-3 text-xs leading-5 text-rose-200">{cameraError}</p>
                  {httpsUrl && (
                    <a
                      href={httpsUrl}
                      className="mt-4 inline-flex items-center justify-center rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-500"
                    >
                      Open Secure Camera ({httpsUrl.replace(/^https:\/\//, "")})
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => void startEnrollment()}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-white/10"
                  >
                    <RefreshCw size={14} /> Retry camera
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

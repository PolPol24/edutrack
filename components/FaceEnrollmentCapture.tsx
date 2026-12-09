"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, Check, CircleCheck, LoaderCircle } from "lucide-react";
import {
  captureVideoFrame,
  ENROLLMENT_STEPS,
  evaluateEnrollmentFrame,
  type DetectedFaceLike,
} from "@/lib/face-enrollment-steps";

export type FaceCapture = {
  face_images: string[];
  face_real: number;
  face_live: number;
  blink_confirmed: boolean;
  capture_mode?: "live_video" | "mobile_camera";
};

const kioskFrameCount = 5;

export default function FaceEnrollmentCapture({
  onCapture,
  buttonLabel = "Start face enrollment",
  autoStart = false,
  enabled = true,
  mode,
}: {
  onCapture: (value: FaceCapture | null) => void;
  buttonLabel?: string;
  autoStart?: boolean;
  enabled?: boolean;
  mode?: "enroll" | "kiosk";
}) {
  const effectiveMode = mode ?? (autoStart ? "kiosk" : "enroll");
  const videoRef = useRef<HTMLVideoElement>(null);
  const captureRef = useRef(onCapture);
  const startRef = useRef<() => Promise<void>>();
  const activeRef = useRef(true);
  const streamRef = useRef<MediaStream>();
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  const [running, setRunning] = useState(false);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState(
    effectiveMode === "enroll"
      ? "Start the camera and follow the 5 guided head positions. Blink once to confirm each step."
      : "Center your face in the frame, then blink when prompted.",
  );
  const [captured, setCaptured] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [completedCount, setCompletedCount] = useState(0);
  const [zoneState, setZoneState] = useState<"idle" | "warn" | "ready" | "confirmed">("idle");

  useEffect(() => {
    captureRef.current = onCapture;
  }, [onCapture]);

  useEffect(() => {
    activeRef.current = true;
    const timer = autoStart ? window.setTimeout(() => void startRef.current?.(), 300) : undefined;
    return () => {
      activeRef.current = false;
      if (timer) clearTimeout(timer);
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, [autoStart]);

  async function stop() {
    setRunning(false);
    const video = videoRef.current;
    if (video?.srcObject) (video.srcObject as MediaStream).getTracks().forEach((track) => track.stop());
    if (video) video.srcObject = null;
  }

  async function start() {
    setLoading(true);
    setStepIndex(0);
    setCompletedCount(0);
    setZoneState("idle");
    setStatus("Loading the on-device face & liveness check…");
    let stream: MediaStream | undefined;
    try {
      const previousStream = videoRef.current?.srcObject as MediaStream | null;
      previousStream?.getTracks().forEach((track) => track.stop());
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        throw new Error("Camera access requires EduTrack over a secure HTTPS connection. Open the secure EduTrack address and allow camera access.");
      }
      let cameraError: unknown;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "user" }, width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        });
      } catch (error) {
        cameraError = error;
      }
      if (!stream) {
        try {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        } catch {
          throw cameraError;
        }
      }
      streamRef.current = stream;
      if (!activeRef.current) {
        stream?.getTracks().forEach((track) => track.stop());
        return;
      }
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
      if (!activeRef.current) {
        stream?.getTracks().forEach((track) => track.stop());
        return;
      }
      const video = videoRef.current;
      if (!video) throw new Error("Camera preview is unavailable.");
      video.srcObject = stream;
      await video.play();
      setRunning(true);
      setLoading(false);

      if (effectiveMode === "enroll") {
        // Continuous 5-step guided pose + blink enrollment (no shutter button).
        const images: string[] = [];
        const quality: { real: number; live: number }[] = [];
        let currentStep = 0;
        let blinkTriggeredAt = 0;

        while (
          activeRef.current &&
          videoRef.current &&
          videoRef.current.srcObject === stream &&
          currentStep < ENROLLMENT_STEPS.length
        ) {
          const result = await human.detect(videoRef.current);
          if (!activeRef.current) break;

          const step = ENROLLMENT_STEPS[currentStep];
          const evalResult = evaluateEnrollmentFrame(
            videoRef.current,
            result.face as unknown as DetectedFaceLike[],
            result.gesture,
            step.key,
          );

          if (blinkTriggeredAt > 0) {
            const elapsed = Date.now() - blinkTriggeredAt;
            if (!evalResult.blinkDetected || elapsed >= 400) {
              if (evalResult.zoneState === "ready" || elapsed >= 350) {
                images.push(captureVideoFrame(videoRef.current, true));
                quality.push({
                  real: Math.max(0.6, evalResult.real),
                  live: Math.max(0.6, evalResult.live),
                });
                currentStep++;
                blinkTriggeredAt = 0;
                setCompletedCount(currentStep);
                setZoneState("confirmed");
                if (currentStep < ENROLLMENT_STEPS.length) {
                  setStepIndex(currentStep);
                  setStatus(`${step.shortLabel} confirmed! Next: ${ENROLLMENT_STEPS[currentStep].title}.`);
                  await new Promise((resolve) => window.setTimeout(resolve, 800));
                }
                continue;
              }
            }
          } else if (evalResult.poseMatched && evalResult.blinkDetected) {
            blinkTriggeredAt = Date.now();
            setZoneState("confirmed");
            setStatus("Blink confirmed! Hold still…");
          } else {
            setZoneState(evalResult.zoneState);
            setStatus(evalResult.message);
          }

          await new Promise((resolve) => window.setTimeout(resolve, 180));
        }

        if (activeRef.current && images.length === ENROLLMENT_STEPS.length) {
          captureRef.current({
            face_images: images,
            face_real: quality.reduce((sum, sample) => sum + sample.real, 0) / quality.length,
            face_live: quality.reduce((sum, sample) => sum + sample.live, 0) / quality.length,
            blink_confirmed: true,
            capture_mode: "live_video",
          });
          setCaptured(true);
          setStatus("All 5 face poses captured and verified. Click Save face enrollment below.");
          await stop();
        }
        return;
      }

      // Fast 1-blink check-in mode for classroom attendance kiosks.
      setStatus("Hold still, look at the camera, and blink once.");
      let blinkConfirmed = false;
      const images: string[] = [];
      const quality: { real: number; live: number }[] = [];
      while (videoRef.current && videoRef.current.srcObject === stream) {
        if (!enabledRef.current) {
          blinkConfirmed = false;
          images.length = 0;
          quality.length = 0;
          setStatus("Camera ready. Waiting for an active scheduled class.");
          await new Promise((resolve) => window.setTimeout(resolve, 500));
          continue;
        }
        const result = await human.detect(videoRef.current);
        if (!activeRef.current) break;
        if (!enabledRef.current) continue;
        const face = result.face?.[0];
        const blinkDetected = result.gesture?.some((gesture) => gesture.gesture.startsWith("blink ")) ?? false;
        if (!face || result.face.length !== 1) {
          blinkConfirmed = false;
          images.length = 0;
          quality.length = 0;
          setStatus("Show one face, centered in the frame.");
        } else if ((face.real ?? 0) < 0.6 || (face.live ?? 0) < 0.6) {
          images.length = 0;
          quality.length = 0;
          setStatus("Face check is unclear. Improve the lighting and try again.");
        } else if (blinkDetected) {
          blinkConfirmed = true;
          images.length = 0;
          quality.length = 0;
          setStatus("Blink confirmed. Open your eyes and hold still for matching.");
        } else if (!blinkConfirmed) setStatus("Face detected. Blink once to confirm you are here.");
        else {
          images.push(captureVideoFrame(videoRef.current, false));
          quality.push({ real: face.real ?? 0, live: face.live ?? 0 });
          if (images.length >= kioskFrameCount) {
            captureRef.current({
              face_images: images,
              face_real: quality.reduce((sum, sample) => sum + sample.real, 0) / quality.length,
              face_live: quality.reduce((sum, sample) => sum + sample.live, 0) / quality.length,
              blink_confirmed: true,
            });
            setCaptured(true);
            setStatus("Face images captured for the local face recognition service.");
            await stop();
            break;
          }
          setStatus(`Blink confirmed. Hold still for matching (${images.length}/${kioskFrameCount}).`);
        }
        await new Promise((resolve) => window.setTimeout(resolve, 250));
      }
    } catch (error) {
      stream?.getTracks().forEach((track) => track.stop());
      setRunning(false);
      const name = error instanceof DOMException ? error.name : "";
      const message =
        name === "NotFoundError" || name === "DevicesNotFoundError"
          ? "No camera was detected. Connect a webcam to this device, then retry camera access."
          : name === "NotReadableError" || name === "AbortError"
            ? "The camera could not start. Close other apps or browser tabs using the camera, then try again."
            : name === "NotAllowedError"
              ? "Camera permission was blocked. Allow camera access for EduTrack in the browser, then try again."
              : error instanceof Error
                ? error.message
                : "Camera or face model could not start.";
      setStatus(message);
      setLoading(false);
    }
  }

  startRef.current = start;

  const progressPercent = Math.round((completedCount / ENROLLMENT_STEPS.length) * 100);
  const activeStep = ENROLLMENT_STEPS[Math.min(stepIndex, ENROLLMENT_STEPS.length - 1)];
  const ovalBorder =
    zoneState === "confirmed"
      ? "border-emerald-400"
      : zoneState === "ready"
        ? "border-blue-400"
        : "border-amber-400/90";

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
      {effectiveMode === "enroll" && (running || captured) && (
        <div className="mb-3 rounded-xl border border-slate-200 bg-white p-3">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
            <span>Enrollment progress ({completedCount}/{ENROLLMENT_STEPS.length})</span>
            <span className="tabular-nums text-blue-700">{progressPercent}%</span>
          </div>
          <div
            role="progressbar"
            aria-valuenow={progressPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-200"
          >
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                completedCount === ENROLLMENT_STEPS.length ? "bg-emerald-500" : "bg-blue-600"
              }`}
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          <div className="mt-2 grid grid-cols-5 gap-1">
            {ENROLLMENT_STEPS.map((step, idx) => {
              const done = idx < completedCount;
              const current = idx === stepIndex && completedCount < ENROLLMENT_STEPS.length;
              return (
                <div
                  key={step.key}
                  className={`flex items-center justify-center gap-1 rounded-md px-1 py-1 text-[10px] font-semibold ${
                    done
                      ? "bg-emerald-50 text-emerald-700"
                      : current
                        ? "bg-blue-50 text-blue-700 ring-1 ring-blue-300"
                        : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {done && <Check size={10} />}
                  <span className="truncate">{step.shortLabel}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {effectiveMode === "enroll" && running && (
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-blue-700">
          Step {Math.min(stepIndex + 1, ENROLLMENT_STEPS.length)} of {ENROLLMENT_STEPS.length}: {activeStep.title}
        </p>
      )}

      <div className={`relative overflow-hidden rounded-lg ${running ? "mb-3 block" : "hidden"}`}>
        <video
          ref={videoRef}
          muted
          playsInline
          className="aspect-video w-full scale-x-[-1] bg-slate-950 object-cover"
          aria-label="Face enrollment camera"
        />
        {effectiveMode === "enroll" && running && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className={`h-48 w-36 rounded-full border-[3px] transition-colors duration-200 ${ovalBorder} shadow-[0_0_0_9999px_rgba(2,6,23,0.35)]`} />
          </div>
        )}
      </div>

      <p role="status" aria-live="polite" className="text-sm text-slate-700">{status}</p>

      {autoStart && (running || captured) ? null : captured ? (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-sm font-medium text-emerald-700">
            <CircleCheck size={17} /> All 5 face poses ready
          </div>
          <button
            type="button"
            onClick={() => {
              setCaptured(false);
              setStepIndex(0);
              setCompletedCount(0);
              captureRef.current(null);
              setStatus("Start the camera and follow the 5 guided head positions. Blink once to confirm each step.");
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700"
          >
            Restart face enrollment
          </button>
        </div>
      ) : (
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            disabled={loading || running}
            onClick={() => void start()}
            className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {loading ? (
              <>
                <LoaderCircle size={16} className="animate-spin" /> Preparing camera…
              </>
            ) : (
              <>
                <Camera size={16} /> {buttonLabel}
              </>
            )}
          </button>
          {running && !autoStart && (
            <button
              type="button"
              onClick={() => {
                void stop();
                setStatus("Face enrollment paused.");
              }}
              className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700"
            >
              Stop camera
            </button>
          )}
        </div>
      )}
    </div>
  );
}

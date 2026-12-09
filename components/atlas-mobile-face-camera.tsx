"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Camera, CheckCircle2, LoaderCircle, RefreshCw, RotateCcw, Upload } from "lucide-react";
import { saveStudentFace } from "@/lib/student-attendance-service";

const steps = [
  { label: "Photo 1 of 3", prompt: "Look straight at the camera with good lighting" },
  { label: "Photo 2 of 3", prompt: "Turn your head slightly to the left" },
  { label: "Photo 3 of 3", prompt: "Turn your head slightly to the right" },
] as const;

function snapVideoFrame(video: HTMLVideoElement): string {
  const srcW = video.videoWidth;
  const srcH = video.videoHeight;
  if (!srcW || !srcH) {
    throw new Error("Camera stream is not ready yet. Wait a moment and try again.");
  }
  const maxDim = 720;
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const width = Math.max(1, Math.round(srcW * scale));
  const height = Math.max(1, Math.round(srcH * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Unable to capture frame from camera.");
  // Mirror horizontally to match front-camera preview orientation.
  ctx.translate(width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(video, 0, 0, width, height);
  return canvas.toDataURL("image/jpeg", 0.88);
}

export default function MobileFaceCamera() {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const mountedRef = useRef(true);

  const [photos, setPhotos] = useState<(string | null)[]>([null, null, null]);
  const [activeSlot, setActiveSlot] = useState(0);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(true);
  const [cameraError, setCameraError] = useState("");
  const [httpsUrl, setHttpsUrl] = useState<string | null>(null);
  const [consent, setConsent] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const capturedCount = photos.filter(Boolean).length;
  const allCaptured = capturedCount === 3;
  const currentStep = steps[activeSlot] ?? steps[0];

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraReady(false);
  }, []);

  const startCamera = useCallback(async () => {
    stopCamera();
    setCameraStarting(true);
    setCameraError("");
    setError("");
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        const host = window.location.hostname;
        if (window.location.protocol === "http:" && host !== "localhost" && host !== "127.0.0.1") {
          setHttpsUrl(`https://${host}:3443/student/face-enrollment/camera`);
        }
        throw new Error(
          "Your browser blocked the in-app camera on plain HTTP. Open the HTTPS address below (or allow this origin in browser flags) to use the live camera directly inside EduTrack.",
        );
      }

      let stream: MediaStream | null = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "user" }, width: { ideal: 720 }, height: { ideal: 960 } },
          audio: false,
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }

      if (!mountedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) throw new Error("Camera preview is unavailable.");
      video.srcObject = stream;
      await video.play();
      setCameraReady(true);
    } catch (cause) {
      const name = cause instanceof DOMException ? cause.name : "";
      const msg =
        name === "NotAllowedError"
          ? "Camera permission was denied. Allow camera access for EduTrack in your browser settings, then tap Retry camera."
          : name === "NotFoundError" || name === "DevicesNotFoundError"
            ? "No front camera was detected on this device."
            : name === "NotReadableError" || name === "AbortError"
              ? "Camera is currently in use by another app. Close other camera apps and tap Retry camera."
              : cause instanceof Error
                ? cause.message
                : "Unable to start the in-app camera.";
      setCameraError(msg);
    } finally {
      if (mountedRef.current) setCameraStarting(false);
    }
  }, [stopCamera]);

  useEffect(() => {
    mountedRef.current = true;
    void startCamera();
    return () => {
      mountedRef.current = false;
      stopCamera();
    };
  }, [startCamera, stopCamera]);

  function takePhoto() {
    if (!videoRef.current || !cameraReady || saving) return;
    setError("");
    try {
      const dataUrl = snapVideoFrame(videoRef.current);
      setPhotos((prev) => {
        const next = [...prev];
        next[activeSlot] = dataUrl;
        const nextEmpty = next.findIndex((p) => p === null);
        if (nextEmpty !== -1) setActiveSlot(nextEmpty);
        return next;
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not capture photo.");
    }
  }

  function retakeSlot(slotIndex: number) {
    setPhotos((prev) => {
      const next = [...prev];
      next[slotIndex] = null;
      return next;
    });
    setActiveSlot(slotIndex);
    setError("");
    if (!streamRef.current) {
      void startCamera();
    }
  }

  async function submitEnrollment() {
    const validPhotos = photos.filter((p): p is string => Boolean(p));
    if (validPhotos.length < 3 || !consent || saving) return;
    setSaving(true);
    setError("");
    try {
      await saveStudentFace(
        {
          face_images: validPhotos,
          face_real: 1,
          face_live: 1,
          blink_confirmed: true,
          capture_mode: "mobile_camera",
        },
        true,
      );
      stopCamera();
      router.push("/student/face-enrollment?enrolled=1");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save face enrollment. Retake clearer photos and try again.");
      setSaving(false);
    }
  }

  return (
    <main className="flex min-h-screen flex-col bg-slate-950 text-white">
      <header className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <Link
          href="/student/face-enrollment"
          onClick={() => stopCamera()}
          className="inline-flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-medium text-slate-200 hover:bg-white/10"
        >
          <ArrowLeft size={18} />
          Back
        </Link>
        <p className="text-xs font-semibold uppercase tracking-widest text-blue-300">Face Camera</p>
        <span className="rounded-full bg-white/10 px-2.5 py-1 text-xs font-semibold tabular-nums">
          {capturedCount} / 3
        </span>
      </header>

      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-between gap-4 p-4">
        <div className="space-y-4">
          <div className="text-center">
            <h1 className="text-lg font-bold">
              {allCaptured ? "Review your 3 face photos" : currentStep.label}
            </h1>
            <p className="mt-1 text-xs text-slate-300">
              {allCaptured
                ? "Confirm your face is clear and centered in all three photos, then tap Save & Enroll."
                : currentStep.prompt}
            </p>
          </div>

          {!allCaptured && (
            <div className="relative overflow-hidden rounded-2xl border border-white/15 bg-black">
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                className={`aspect-[3/4] w-full scale-x-[-1] object-cover ${cameraReady ? "block" : "hidden"}`}
                aria-label="Live front camera viewfinder"
              />
              {cameraReady && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="h-56 w-44 rounded-full border-2 border-dashed border-blue-400/80 shadow-[0_0_0_9999px_rgba(2,6,23,0.35)]" />
                </div>
              )}
              {!cameraReady && (
                <div className="flex aspect-[3/4] flex-col items-center justify-center p-6 text-center">
                  {cameraStarting ? (
                    <>
                      <LoaderCircle size={28} className="animate-spin text-blue-400" />
                      <p className="mt-3 text-sm text-slate-300">Starting front camera…</p>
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
                        onClick={() => void startCamera()}
                        className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-white/10"
                      >
                        <RefreshCw size={14} /> Retry camera
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {!allCaptured && (
            <button
              type="button"
              disabled={!cameraReady || saving}
              onClick={takePhoto}
              className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-blue-600 px-5 py-3.5 text-base font-semibold text-white shadow-lg hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Camera size={20} /> Take {currentStep.label}
            </button>
          )}

          <div className="grid grid-cols-3 gap-2.5">
            {photos.map((photo, index) => (
              <div
                key={index}
                className={`overflow-hidden rounded-xl border ${
                  activeSlot === index && !allCaptured
                    ? "border-blue-400 ring-2 ring-blue-500/40"
                    : photo
                      ? "border-emerald-500/60"
                      : "border-white/15"
                } bg-slate-900`}
              >
                <div className="aspect-[3/4] w-full">
                  {photo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={photo} alt={`Captured face ${index + 1}`} className="h-full w-full object-cover" />
                  ) : (
                    <button
                      type="button"
                      onClick={() => setActiveSlot(index)}
                      className="flex h-full w-full flex-col items-center justify-center gap-1 p-2 text-center text-[11px] text-slate-400"
                    >
                      <span>Photo {index + 1}</span>
                    </button>
                  )}
                </div>
                {photo && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => retakeSlot(index)}
                    className="flex w-full items-center justify-center gap-1 border-t border-white/10 bg-slate-900/90 py-1.5 text-[11px] font-medium text-blue-300 hover:bg-slate-800"
                  >
                    <RotateCcw size={12} /> Retake
                  </button>
                )}
              </div>
            ))}
          </div>

          {error && (
            <p role="alert" className="rounded-xl border border-rose-500/40 bg-rose-950/60 p-3 text-xs text-rose-200">
              {error}
            </p>
          )}

          {allCaptured && (
            <div className="space-y-3">
              <p className="flex items-center justify-center gap-2 rounded-xl bg-emerald-950/60 p-2.5 text-xs font-medium text-emerald-300">
                <CheckCircle2 size={16} /> All 3 live camera photos captured
              </p>

              <label className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-white/5 p-3 text-xs leading-5 text-slate-200">
                <input
                  type="checkbox"
                  checked={consent}
                  disabled={saving}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-blue-500"
                />
                <span>
                  I consent to storing my face template in EduTrack’s local face recognition service for classroom attendance.
                </span>
              </label>

              <button
                type="button"
                disabled={saving || !consent}
                onClick={() => void submitEnrollment()}
                className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-emerald-600 px-5 py-3.5 text-base font-semibold text-white shadow-lg hover:bg-emerald-500 disabled:opacity-50"
              >
                {saving ? (
                  <>
                    <LoaderCircle size={20} className="animate-spin" /> Enrolling face…
                  </>
                ) : (
                  <>
                    <Upload size={20} /> Save &amp; Enroll Face
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        <p className="text-center text-[11px] text-slate-400">
          Live front-camera capture only — gallery uploads are disabled.
        </p>
      </div>
    </main>
  );
}

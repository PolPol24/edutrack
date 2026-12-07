"use client";

import { CheckCircle2, X } from "lucide-react";
import { useEffect, useRef } from "react";

let toastAudio: AudioContext | undefined;

export function prepareToastSound() {
  try {
    toastAudio ??= new AudioContext();
    void toastAudio.resume().catch(() => {});
  } catch {
    // The toast still works when audio is unavailable.
  }
}

function ringBell() {
  if (!toastAudio || toastAudio.state !== "running") return;
  const start = toastAudio.currentTime;
  for (const [pitch, volume, duration] of [[880, 0.065, 0.42], [2200, 0.018, 0.24]]) {
    const tone = toastAudio.createOscillator();
    const envelope = toastAudio.createGain();
    tone.frequency.value = pitch;
    envelope.gain.setValueAtTime(0.001, start);
    envelope.gain.exponentialRampToValueAtTime(volume, start + 0.012);
    envelope.gain.exponentialRampToValueAtTime(0.001, start + duration);
    tone.connect(envelope).connect(toastAudio.destination);
    tone.onended = () => { tone.disconnect(); envelope.disconnect(); };
    tone.start(start);
    tone.stop(start + duration);
  }
}

export default function SuccessToast({ message, onDismiss }: { message: string; onDismiss: () => void }) {
  const lastMessage = useRef("");

  useEffect(() => {
    if (message && message !== lastMessage.current) ringBell();
    lastMessage.current = message;
  }, [message]);

  return (
    <div className="pointer-events-none fixed inset-x-4 bottom-24 z-50 flex justify-end lg:bottom-5 lg:right-5 print:hidden">
      <div className={message ? "success-toast pointer-events-auto relative flex w-full max-w-xs items-start gap-2.5 overflow-hidden rounded-xl border border-emerald-200 bg-white p-3 pb-4 shadow-lg" : "sr-only"}>
        {message && <CheckCircle2 size={20} aria-hidden="true" className="shrink-0 text-emerald-700" />}
        <p role="status" aria-atomic="true" className="min-w-0 flex-1 pt-0.5 text-sm font-medium text-slate-900">{message}</p>
        {message && <button type="button" onClick={onDismiss}
          className="-mr-0.5 -mt-0.5 rounded p-1 text-slate-600 hover:bg-slate-100" aria-label="Dismiss notification">
          <X size={16} aria-hidden="true" />
        </button>}
        {message && <div key={message} aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1 bg-emerald-100">
          <div className="success-toast-countdown h-full origin-left bg-emerald-600"
            onAnimationEnd={onDismiss} />
        </div>}
      </div>
    </div>
  );
}

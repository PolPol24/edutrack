"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { Camera, CheckCircle2, Clock3, LoaderCircle, Settings2, Wifi, WifiOff, XCircle } from "lucide-react";
import type { FaceCapture } from "@/components/FaceEnrollmentCapture";
import { apiRequest, ApiError } from "@/lib/attendance-api";
import { displayTime } from "@/lib/scheduling-ui";
import KioskConfiguration, { KioskPairing } from "@/components/KioskConfiguration";
const FaceEnrollmentCapture = dynamic(() => import("@/components/FaceEnrollmentCapture"), { ssr: false, loading: () => <p role="status" className="p-3 text-sm text-slate-500">Loading camera controls…</p> });
type KioskState = {
  server_time?: string;
  kiosk: { kiosk_name: string; room: string };
  next: { course_code: string; course_title: string; section_code: string; starts_at: string } | null;
  session: null | { session_id: number; status: string; course_code: string; course_title: string; section_code: string; instructor_name: string | null; starts_at: string; ends_at?: string; attendance_deadline: string; checked_in: number };
  checkin?: { success: boolean; message: string } | null;
};
const pairingKey = "edutrack-attendance-kiosk";
function isLocalNetworkHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (!host) return false;
  if (host === "localhost" || host === "127.0.0.1" || host === "::1") return true;
  if (host.endsWith(".local") || host.endsWith(".lan") || !host.includes(".")) return true;
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    return a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254);
  }
  return host.startsWith("fc") || host.startsWith("fd") || host.startsWith("fe80:");
}

export default function AttendanceKioskPage() {
  const [pairing, setPairing] = useState<KioskPairing | null>(null); const [loaded, setLoaded] = useState(false); const [local, setLocal] = useState(true);
  const [configuring, setConfiguring] = useState(false); const [state, setState] = useState<KioskState | null>(null); const [error, setError] = useState("");
  const [result, setResult] = useState<{ success: boolean; message: string } | null>(null); const [captureKey, setCaptureKey] = useState(0);
  const [processing, setProcessing] = useState(false); const [now, setNow] = useState(Date.now()); const [serverOffset, setServerOffset] = useState(0);
  const [lastSync, setLastSync] = useState<number | null>(null); const [retry, setRetry] = useState(0);
  const submitting = useRef(false); const generation = useRef(0); const rearm = useRef<ReturnType<typeof setTimeout>>();
  const invalidate = useCallback(() => { generation.current++; }, []);
  useEffect(() => {
    setLocal(isLocalNetworkHost(window.location.hostname));
    try { const saved = localStorage.getItem(pairingKey); if (saved) { const stored = JSON.parse(saved) as KioskPairing; if (Number.isSafeInteger(stored.kiosk_id) && stored.kiosk_id > 0 && /^[a-f0-9]{64}$/.test(stored.secret)) setPairing(stored); } }
    catch { setError("This browser cannot read the saved room assignment. Enable local storage and authorize the kiosk again."); }
    setLoaded(true);
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => { clearInterval(timer); if (rearm.current) clearTimeout(rearm.current); invalidate(); };
  }, [invalidate]);
  const apply = useCallback((latest: KioskState) => {
    setState(latest); setError(""); setLastSync(Date.now());
    if (latest.server_time) { const server = Date.parse(latest.server_time); if (Number.isFinite(server)) setServerOffset(server - Date.now()); }
  }, []);
  useEffect(() => {
    if (!pairing || configuring || !local) return;
    const version = ++generation.current; const controller = new AbortController(); let inFlight = false;
    const run = async () => {
      if (document.hidden || inFlight || submitting.current) return;
      inFlight = true;
      try {
        const latest = await apiRequest<KioskState>("kiosk_state", { method: "POST", signal: controller.signal, body: JSON.stringify(pairing) });
        if (generation.current === version) apply(latest);
      } catch (cause) {
        if (controller.signal.aborted || generation.current !== version) return;
        setError(cause instanceof Error ? cause.message : "Kiosk connection failed.");
        if (cause instanceof ApiError && cause.status === 401) { setState(null); setConfiguring(true); }
      } finally { inFlight = false; }
    };
    void run(); const timer = setInterval(() => void run(), 5000);
    window.addEventListener("online", run); document.addEventListener("visibilitychange", run);
    return () => { invalidate(); controller.abort(); clearInterval(timer); window.removeEventListener("online", run); document.removeEventListener("visibilitychange", run); };
  }, [pairing, configuring, local, retry, apply, invalidate]);
  function configure() { if (rearm.current) clearTimeout(rearm.current); generation.current++; setConfiguring(true); setResult(null); }
  function savePairing(value: KioskPairing) {
    try { localStorage.setItem(pairingKey, JSON.stringify(value)); }
    catch { throw new Error("The room could not be saved on this device. Enable browser local storage, then authorize it again."); }
    setPairing(value); setConfiguring(false); setState(null); setResult(null); setError("");
  }
  async function submitFace(face: FaceCapture) {
    if (!pairing || !state?.session || submitting.current || error) return;
    const version = generation.current; submitting.current = true; setProcessing(true); setResult(null);
    try {
      const response = await apiRequest<KioskState>("kiosk_state", { method: "POST", body: JSON.stringify({ ...pairing, ...face }) });
      if (version !== generation.current) return;
      apply(response); setResult(response.checkin ?? { success: false, message: "The active class changed. Please face the camera again." });
    } catch (cause) {
      if (version !== generation.current) return;
      setResult({ success: false, message: cause instanceof Error ? cause.message : "Attendance check-in failed. Please try again." });
      if (cause instanceof ApiError && cause.status === 401) { setState(null); setConfiguring(true); }
      else if (cause instanceof ApiError && (cause.status === 0 || cause.status >= 500)) setError(cause.message);
    } finally {
      submitting.current = false;
      setProcessing(false);
      if (version === generation.current) rearm.current = setTimeout(() => { setCaptureKey(n => n + 1); setResult(null); }, 3500);
    }
  }
  if (!loaded) return <main className="grid min-h-screen place-items-center bg-slate-950 text-white"><p role="status">Loading the saved room assignment…</p></main>;
  if (!local) return <main className="grid min-h-screen place-items-center bg-slate-950 p-5"><section className="max-w-md rounded-2xl bg-white p-8"><h1 className="text-xl font-bold">Open the kiosk on a local network device</h1><p className="mt-3 text-sm text-slate-600">Attendance scanning and room configuration are available on localhost or devices connected to the local campus network (such as 192.168.x.x or 10.x.x.x).</p><Link href="/" className="mt-5 inline-block text-sm font-semibold text-blue-700">Return to sign in</Link></section></main>;
  if (!pairing || configuring) return <KioskConfiguration current={pairing ? { ...pairing, room: state?.kiosk.room ?? pairing.room } : null} onConfigured={savePairing} onCancel={pairing ? () => setConfiguring(false) : undefined} />;
  const current = state?.session;
  const time = now + serverOffset;
  const deadline = current ? Date.parse(`${current.attendance_deadline.replace(" ", "T")}+08:00`) : 0;
  const secondsLeft = Math.max(0, Math.ceil((deadline - time) / 1000));
  const scanning = !!current && current.status === "active" && secondsLeft > 0 && !error && !processing;
  const status = error ? "Connection interrupted" : !state ? "Connecting" : !current ? "Waiting for class" : current.status === "paused" ? "Attendance paused" : current.status === "closed" || !secondsLeft ? "Check-in closed" : "Attendance open";
  return <main className="min-h-screen bg-slate-950 p-5 text-white sm:p-8">
    <header className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-widest text-blue-300">EduTrack Atlas · Attendance Kiosk</p><h1 className="mt-2 text-3xl font-bold">{state?.kiosk.room ?? pairing.room}</h1><p className="mt-1 text-xs text-slate-400">{state?.kiosk.kiosk_name ?? "Classroom device"}</p></div><div className="text-right"><p className="text-2xl font-semibold tabular-nums">{new Date(time).toLocaleTimeString("en-US", { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit", second: "2-digit" })}</p><p className="mt-1 text-xs text-slate-400">{new Date(time).toLocaleDateString("en-US", { timeZone: "Asia/Manila", weekday: "long", month: "long", day: "numeric" })}</p><p className={`mt-2 inline-flex items-center gap-2 text-xs ${error ? "text-rose-300" : state ? "text-emerald-300" : "text-slate-400"}`}>{error ? <WifiOff size={14} /> : <Wifi size={14} />}{error ? "Reconnecting automatically" : state ? "Connected" : "Connecting…"}</p></div></header>
    {error && <div role="alert" className="mx-auto mt-5 flex max-w-7xl flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-800 bg-rose-950/60 p-4 text-sm text-rose-100"><p>{error} Scanning is paused until the connection is restored.</p><button onClick={() => setRetry(n => n + 1)} className="rounded-lg border border-rose-700 px-3 py-2">Retry connection</button></div>}
    <section className="mx-auto mt-6 grid max-w-7xl gap-6 lg:grid-cols-2"><div className="flex min-h-[440px] flex-col rounded-3xl border border-white/10 bg-slate-900 p-7 sm:p-10"><p className="text-xs font-semibold uppercase tracking-widest text-slate-400">Current active class</p><p className={`mt-5 flex items-center gap-2 text-sm font-semibold ${scanning ? "text-emerald-300" : "text-amber-200"}`}><span className={`h-2 w-2 rounded-full ${scanning ? "animate-pulse bg-emerald-400" : "bg-amber-300"}`} />{status}</p>
      {current ? <><h2 className="mt-6 text-3xl font-bold">{current.course_code}</h2><p className="mt-2 text-xl text-slate-200">{current.course_title}</p><dl className="mt-6 space-y-3 text-sm"><div><dt className="text-slate-400">Section</dt><dd className="mt-1 font-medium">{current.section_code}</dd></div><div><dt className="text-slate-400">Instructor</dt><dd className="mt-1">{current.instructor_name || "Instructor unassigned"}</dd></div><div><dt className="text-slate-400">Class schedule</dt><dd className="mt-1">{displayTime(current.starts_at)}{current.ends_at ? `–${displayTime(current.ends_at)}` : ""}</dd></div></dl><div className="mt-6 grid grid-cols-2 gap-4 border-t border-white/10 pt-5"><div><p className="text-3xl font-bold tabular-nums">{current.checked_in}</p><p className="mt-1 text-xs text-slate-400">Students checked in</p></div><div><p className="text-2xl font-bold tabular-nums">{secondsLeft && current.status === "active" ? `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, "0")}` : "—"}</p><p className="mt-1 text-xs text-slate-400">{secondsLeft && current.status === "active" ? "Remaining to check in" : `Window ends ${displayTime(current.attendance_deadline)}`}</p></div></div>{current.status === "paused" && <p className="mt-5 text-sm text-amber-200">An administrator has paused attendance. The scanner resumes automatically when attendance reopens.</p>}{(!secondsLeft || current.status === "closed") && <p className="mt-5 text-sm text-slate-300">The check-in window has ended. Ask the registrar about a verified attendance correction.</p>}</> : <div className="my-auto py-10"><Clock3 size={36} className="text-blue-300" /><h2 className="mt-5 text-3xl font-bold">{state ? "Waiting for class" : "Loading classroom schedule…"}</h2><p className="mt-3 text-sm leading-6 text-slate-300">{state ? "There is no active published offering in this room. Attendance starts automatically when a scheduled class begins." : "The assigned room is being checked against the current course offering schedules."}</p>{state?.next && <div className="mt-6 rounded-xl bg-white/5 p-4"><p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Up next · {displayTime(state.next.starts_at)}</p><p className="mt-2 font-semibold">{state.next.course_code} · {state.next.section_code}</p><p className="mt-1 text-sm text-slate-300">{state.next.course_title}</p></div>}</div>}
    </div><div className="rounded-3xl bg-white p-6 text-slate-900 sm:p-9"><div className="flex items-center gap-3"><Camera className="text-blue-600" /><h2 className="text-xl font-bold">Attendance scanner</h2></div><p className="mt-3 text-sm leading-6 text-slate-500">Face the camera and blink when prompted. Your class and enrollment are determined automatically from this room’s schedule.</p>
      <div className="mt-5">{state && !error ? <FaceEnrollmentCapture autoStart enabled={scanning} key={`${current?.session_id ?? "idle"}-${captureKey}`} onCapture={face => { if (face) void submitFace(face); }} buttonLabel="Retry camera" /> : <div className="grid aspect-video place-items-center rounded-xl bg-slate-100 p-5 text-center text-sm text-slate-500">{error ? "Camera paused while reconnecting." : "The camera will initialize after the room is verified."}</div>}</div>
      {processing && <p role="status" className="mt-4 flex items-center gap-2 rounded-xl bg-blue-50 p-4 text-sm font-semibold text-blue-900"><LoaderCircle size={20} className="animate-spin" />Recognizing your face with CompreFace…</p>}
      {result && <div role={result.success ? "status" : "alert"} className={`mt-4 flex items-start gap-3 rounded-xl p-4 ${result.success ? "bg-emerald-50 text-emerald-900" : "bg-amber-50 text-amber-950"}`}>{result.success ? <CheckCircle2 className="shrink-0" /> : <XCircle className="shrink-0" />}<div><p className="font-semibold">{result.success ? "Attendance recorded" : "Check-in not recorded"}</p><p className="mt-1 text-sm">{result.message}</p><p className="mt-2 text-xs">The scanner resets automatically for the next student.</p></div></div>}
      <p className="mt-5 text-xs leading-5 text-slate-500">If you cannot check in, confirm your face enrollment and approved course enrollment, then ask the registrar for help. No course or section selection is required.</p>
    </div></section>
    <footer className="mx-auto mt-6 flex max-w-7xl flex-wrap items-center justify-between gap-3 text-xs text-slate-400"><p>{lastSync ? `Last connected ${new Date(lastSync).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : "Waiting for server connection"} · University hours: 7:00 AM–6:00 PM</p><button disabled={processing} onClick={configure} className="inline-flex items-center gap-2 rounded-lg border border-white/20 px-3 py-2 text-slate-200 disabled:opacity-40"><Settings2 size={14} />Configure kiosk · Secret key required</button></footer>
  </main>;
}

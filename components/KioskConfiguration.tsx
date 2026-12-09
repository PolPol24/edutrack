"use client";
import { FormEvent, useState } from "react";
import Link from "next/link";
import { apiRequest } from "@/lib/attendance-api";

export type KioskPairing = { kiosk_id: number; secret: string; room: string; kiosk_name?: string };

export default function KioskConfiguration({
  current,
  onConfigured,
  onCancel,
}: {
  current: KioskPairing | null;
  onConfigured: (value: KioskPairing) => void;
  onCancel?: () => void;
}) {
  const [key, setKey] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const trimmed = key.trim();
    if (trimmed.length !== 12) {
      setError("Enter a valid 12-character room secret key.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await apiRequest<KioskPairing>("kiosk_config", {
        method: "POST",
        body: JSON.stringify({ configuration_key: trimmed }),
      });
      setKey("");
      onConfigured(response);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Kiosk authorization failed.");
      setKey("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 p-5">
      <form onSubmit={submit} aria-busy={busy} className="w-full max-w-md rounded-2xl bg-white p-8 text-slate-900">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-blue-600">EduTrack Atlas · Local network device</p>
        <h1 className="text-2xl font-bold">Attendance Kiosk</h1>
        <ol className="mt-5 flex gap-6 border-b pb-4 text-xs">
          <li className="font-semibold text-blue-700">1. Secret key</li>
          <li className="text-slate-400">2. Scan attendance</li>
        </ol>
        <p className="mt-4 text-sm text-slate-500">
          Enter the 12-character room secret key from Kiosk Management to start scanning attendance for its assigned room immediately.
        </p>
        {current?.room && (
          <p className="mt-3 rounded-lg bg-slate-100 p-3 text-xs text-slate-700">
            Currently assigned to <strong>Room {current.room}</strong>. Enter another room’s 12-character key to switch rooms.
          </p>
        )}
        <fieldset disabled={busy}>
          <label className="mt-5 block text-sm">
            Room Secret Key (12 characters)
            <input
              required
              autoFocus
              maxLength={12}
              autoComplete="off"
              type="password"
              value={key}
              onChange={e => setKey(e.target.value.replace(/\s+/g, ""))}
              placeholder="12-character room secret key"
              className="mt-1 w-full rounded-lg border p-3 font-mono tracking-wider"
            />
          </label>
          {error && <p role="alert" className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
          <button
            disabled={busy || key.trim().length !== 12}
            className="mt-5 w-full rounded-lg bg-blue-600 p-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {busy ? "Starting kiosk…" : "Start Attendance Kiosk"}
          </button>
        </fieldset>
        {onCancel && (
          <button type="button" disabled={busy} onClick={onCancel} className="mt-3 w-full text-sm text-slate-600">
            Return to scanner
          </button>
        )}
        <Link href="/" className="mt-4 block text-center text-sm text-blue-700">
          Return to sign in
        </Link>
      </form>
    </main>
  );
}

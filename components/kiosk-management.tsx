"use client";
import Link from "next/link";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy, KeyRound, Monitor, RefreshCw } from "lucide-react";
import { apiRequest } from "@/lib/attendance-api";
import type { Room } from "@/lib/scheduling-ui";

type Kiosk = { kiosk_id: number; kiosk_name: string; room: string; kiosk_status: string; kiosk_secret_key?: string | null };
type CreatedKey = { room_id: number; room_number: string; secret_key: string };

export default function KioskManagement() {
  const [kiosks, setKiosks] = useState<Kiosk[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [selectedRoomId, setSelectedRoomId] = useState("");
  const [customKey, setCustomKey] = useState("");
  const [createdKey, setCreatedKey] = useState<CreatedKey | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [kioskQuery, setKioskQuery] = useState("");
  const [action, setAction] = useState<{ kiosk: Kiosk; kind: "revoke" | "reissue" } | null>(null);
  const [busy, setBusy] = useState(false);
  const modal = useRef<HTMLDialogElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await apiRequest<{ kiosks: Kiosk[]; rooms: Room[] }>("attendance_admin", { cache: "no-store" });
      setKiosks(result.kiosks);
      setRooms(result.rooms ?? []);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load kiosks.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (action) modal.current?.showModal(); }, [action]);

  function close() {
    modal.current?.close();
    setAction(null);
    setError("");
  }

  async function createRoomKey(event: FormEvent) {
    event.preventDefault();
    if (!selectedRoomId || busy) return;
    const trimmed = customKey.trim();
    if (trimmed && trimmed.length !== 12) {
      setError("Secret key must be exactly 12 characters long (or leave blank to auto-generate).");
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    setCopiedKey(null);
    try {
      const result = await apiRequest<CreatedKey & { message: string }>("room_kiosk_key", {
        method: "POST",
        body: JSON.stringify({
          room_id: Number(selectedRoomId),
          ...(trimmed ? { secret_key: trimmed } : {}),
        }),
      });
      setCreatedKey({ room_id: result.room_id, room_number: result.room_number, secret_key: result.secret_key });
      setCustomKey("");
      setMessage(result.message);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to create room secret key.");
    } finally {
      setBusy(false);
    }
  }

  async function copyKey(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(value);
      setTimeout(() => setCopiedKey(cur => (cur === value ? null : cur)), 2500);
    } catch {
      setCopiedKey(null);
    }
  }

  async function saveKioskAction(event: FormEvent) {
    event.preventDefault();
    if (!action || busy) return;
    setBusy(true);
    setError("");
    try {
      await apiRequest("attendance_admin", {
        method: "PATCH",
        body: JSON.stringify({ kiosk_id: action.kiosk.kiosk_id, kiosk_action: action.kind }),
      });
      const notice = action.kind === "revoke"
        ? "Kiosk access revoked. The device must be authorized again with the room's 12-character secret key before scanning."
        : "Kiosk authorization reset. Pair the classroom device again using the room's 12-character secret key.";
      close();
      setMessage(notice);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to update kiosk authorization.");
    } finally {
      setBusy(false);
    }
  }

  const trimmedLen = customKey.trim().length;

  return (
    <section className="space-y-6 rounded-2xl border bg-white p-5 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-semibold"><Monitor size={19} />Kiosk Management</h2>
          <p className="mt-2 text-sm text-slate-500">Create 12-character secret keys per room and manage local classroom kiosk devices.</p>
        </div>
        <button onClick={() => void load()} disabled={loading || busy} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm disabled:opacity-50">
          <RefreshCw size={15} className={loading ? "animate-spin" : ""} />Refresh kiosks
        </button>
      </header>

      <div className="rounded-xl bg-blue-50 p-4 text-sm text-blue-950">
        Create a <strong>12-character secret key</strong> for each room below. On any device connected to the local network (or this host PC), open <strong>/attendance-kiosk</strong> and enter that room’s 12-character key to bind the device to that room.
      </div>

      {message && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
      {error && !action && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}

      {createdKey && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-950">
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">New 12-character secret key · Room {createdKey.room_number}</p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <code className="rounded-lg border border-emerald-300 bg-white px-3.5 py-2 text-lg font-bold tracking-widest text-slate-900 select-all">
              {createdKey.secret_key}
            </code>
            <button
              type="button"
              onClick={() => void copyKey(createdKey.secret_key)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              {copiedKey === createdKey.secret_key ? <><Check size={14} />Copied</> : <><Copy size={14} />Copy key</>}
            </button>
          </div>
          <p className="mt-2 text-xs text-emerald-800">Enter this 12-character key at <strong>/attendance-kiosk</strong> to start scanning for Room {createdKey.room_number} immediately.</p>
        </div>
      )}

      <form onSubmit={createRoomKey} className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 sm:p-5">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <KeyRound size={16} className="text-blue-600" />Create or rotate room secret key
        </h3>
        <p className="mt-1 text-xs text-slate-500">
          Each key must be <strong>exactly 12 characters</strong> long. Leave the key field blank to auto-generate a random 12-character key.
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium">
            Room
            <select
              required
              disabled={busy || loading || !rooms.length}
              value={selectedRoomId}
              onChange={e => setSelectedRoomId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm font-normal"
            >
              <option value="">Select a room</option>
              {rooms.map(r => (
                <option key={r.room_id} value={r.room_id}>
                  {r.room_number}{r.room_name ? ` · ${r.room_name}` : ""}{r.has_kiosk_key ? " (Key configured)" : " (No key yet)"}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium">
            12-character secret key (optional)
            <input
              type="text"
              disabled={busy || loading}
              maxLength={12}
              value={customKey}
              onChange={e => setCustomKey(e.target.value.replace(/\s+/g, ""))}
              placeholder="Leave blank to auto-generate"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2.5 font-mono text-sm font-normal tracking-wider"
            />
            <span className={`mt-1 block text-xs ${trimmedLen > 0 && trimmedLen !== 12 ? "text-rose-600" : "text-slate-500"}`}>
              {trimmedLen === 0 ? "Auto-generates a 12-character key." : `${trimmedLen} / 12 characters`}
            </span>
          </label>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={busy || loading || !selectedRoomId || (trimmedLen > 0 && trimmedLen !== 12)}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {busy ? "Creating key…" : trimmedLen === 12 ? "Save 12-char secret key" : "Generate 12-char secret key"}
          </button>
          <Link href="/admin/rooms" className="text-sm font-medium text-blue-700 hover:underline">Manage registered rooms</Link>
        </div>
      </form>

      <div>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h3 className="text-sm font-semibold text-slate-900">Paired kiosk devices ({kiosks.length})</h3>
          <input
            aria-label="Search paired kiosks"
            value={kioskQuery}
            onChange={e => setKioskQuery(e.target.value)}
            placeholder="Search room, device, or secret key"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm sm:w-64"
          />
        </div>
        {loading ? (
          <p role="status" className="py-6 text-center text-sm text-slate-500">Loading kiosk devices…</p>
        ) : kiosks.length ? (
          <div className="mt-3 max-h-[460px] overflow-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="sticky top-0 bg-slate-50 text-xs text-slate-500">
                <tr>{["Device", "Assigned room", "Secret Key (12 chars)", "Status", "Authorization"].map(label => <th key={label} className="p-3">{label}</th>)}</tr>
              </thead>
              <tbody>
                {kiosks
                  .filter(k => `${k.kiosk_name} ${k.room} ${k.kiosk_secret_key ?? ""}`.toLowerCase().includes(kioskQuery.toLowerCase()))
                  .map(kiosk => (
                  <tr key={kiosk.kiosk_id} className="border-t">
                    <td className="p-3 font-medium">{kiosk.kiosk_name}</td>
                    <td className="p-3">{kiosk.room}</td>
                    <td className="p-3">
                      {kiosk.kiosk_secret_key ? (
                        <div className="inline-flex items-center gap-2">
                          <code className="rounded bg-slate-100 px-2 py-1 font-mono text-xs font-semibold tracking-wider text-slate-900 select-all">
                            {kiosk.kiosk_secret_key}
                          </code>
                          <button
                            type="button"
                            aria-label={`Copy secret key for room ${kiosk.room}`}
                            onClick={() => void copyKey(kiosk.kiosk_secret_key!)}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                          >
                            {copiedKey === kiosk.kiosk_secret_key ? <><Check size={12} className="text-emerald-600" />Copied</> : <><Copy size={12} />Copy</>}
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">Not set</span>
                      )}
                    </td>
                    <td className="p-3">
                      <span className={`rounded-full px-2 py-1 text-xs font-medium ${kiosk.kiosk_status === "active" ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800"}`}>
                        {kiosk.kiosk_status}
                      </span>
                    </td>
                    <td className="p-3">
                      <div className="flex flex-wrap gap-2">
                        {kiosk.kiosk_status === "active" && (
                          <button
                            disabled={busy}
                            onClick={() => { setError(""); setAction({ kiosk, kind: "revoke" }); }}
                            className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                          >
                            Revoke access
                          </button>
                        )}
                        <button
                          disabled={busy}
                          onClick={() => { setError(""); setAction({ kiosk, kind: "reissue" }); }}
                          className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                        >
                          {kiosk.kiosk_status === "active" ? "Reset authorization" : "Authorize again"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-3 rounded-xl border border-dashed p-6 text-center text-sm text-slate-500">
            No kiosks paired yet. Create a 12-character room secret key above, then open /attendance-kiosk on a local device to pair it.
          </p>
        )}
      </div>

      <dialog
        ref={modal}
        aria-labelledby="kiosk-management-action"
        onCancel={event => { if (busy) event.preventDefault(); else close(); }}
        className="m-auto w-11/12 max-w-md rounded-2xl bg-white p-6 backdrop:bg-slate-950/40"
      >
        <form onSubmit={saveKioskAction}>
          <h2 id="kiosk-management-action" className="font-semibold">
            {action?.kind === "revoke" ? "Revoke kiosk access?" : "Reset kiosk authorization?"}
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            {action?.kiosk.kiosk_name} · Room {action?.kiosk.room}. The classroom device will need to re-enter the room’s 12-character secret key before scanning attendance again.
          </p>
          {error && <p role="alert" className="mt-3 text-sm text-rose-700">{error}</p>}
          <div className="mt-5 flex justify-end gap-3">
            <button type="button" disabled={busy} onClick={close} className="rounded-lg border px-4 py-2 text-sm">Cancel</button>
            <button disabled={busy} className="rounded-lg bg-slate-900 px-4 py-2 text-sm text-white disabled:opacity-50">
              {busy ? "Updating…" : "Confirm"}
            </button>
          </div>
        </form>
      </dialog>
    </section>
  );
}

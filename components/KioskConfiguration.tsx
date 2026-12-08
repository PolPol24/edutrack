"use client";
import { FormEvent, useState } from "react";
import Link from "next/link";
import { apiRequest, ApiError } from "@/lib/attendance-api";
import type { Room } from "@/components/OfferingScheduleEditor";

export type KioskPairing = { kiosk_id: number; secret: string; room: string; kiosk_name?: string };
export default function KioskConfiguration({ current, onConfigured, onCancel }: { current: KioskPairing | null; onConfigured: (value: KioskPairing) => void; onCancel?: () => void }) {
  const [key, setKey] = useState(""); const [rooms, setRooms] = useState<Room[] | null>(null);
  const [matchedRoom, setMatchedRoom] = useState<string | null>(null);
  const [room, setRoom] = useState(current?.room ?? ""); const [name, setName] = useState(current?.kiosk_name ?? "Classroom kiosk");
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError("");
    try {
      if (!rooms) {
        const response = await apiRequest<{ rooms: Room[]; matched_room?: string | null }>("kiosk_config", { method: "POST", body: JSON.stringify({ operation: "unlock", configuration_key: key.trim() }) });
        setRooms(response.rooms);
        if (response.matched_room) {
          setMatchedRoom(response.matched_room);
          setRoom(response.matched_room);
        } else {
          setMatchedRoom(null);
        }
      } else {
        const response = await apiRequest<KioskPairing>("kiosk_config", { method: "POST", body: JSON.stringify({ configuration_key: key.trim(), kiosk_id: current?.kiosk_id, room, kiosk_name: name }) });
        onConfigured({ ...response, kiosk_name: name }); setKey(""); setMatchedRoom(null);
      }
    } catch (e) { setError(e instanceof Error ? e.message : "Kiosk configuration failed."); if (!rooms || (e instanceof ApiError && e.status === 403)) { setKey(""); setRooms(null); setMatchedRoom(null); } }
    finally { setBusy(false); }
  }
  return <main className="flex min-h-screen items-center justify-center bg-slate-950 p-5"><form onSubmit={submit} aria-busy={busy} className="w-full max-w-md rounded-2xl bg-white p-8 text-slate-900"><p className="mb-2 text-xs font-semibold uppercase tracking-wider text-blue-600">EduTrack Atlas · Local network device</p><h1 className="text-2xl font-bold">Attendance Kiosk</h1><ol className="mt-5 flex gap-4 border-b pb-4 text-xs"><li className={!rooms ? "font-semibold text-blue-700" : "text-emerald-700"}>1. {rooms ? "Authorized" : "Secret key"}</li><li className={rooms ? "font-semibold text-blue-700" : "text-slate-400"}>2. Assign room</li><li className="text-slate-400">3. Scan attendance</li></ol><p className="mt-4 text-sm text-slate-500">{rooms ? (matchedRoom ? `This 12-character key is bound to Room ${matchedRoom}. Confirm the device name to start scanning.` : "Assign this device to exactly one room. The assignment will be remembered on this browser.") : "Enter the 12-character room secret key from Kiosk Management to authorize this device."}</p>
    <fieldset disabled={busy}>{!rooms ? <label className="mt-5 block text-sm">Room Secret Key (12 characters)<input required autoComplete="off" type="password" value={key} onChange={e => setKey(e.target.value)} placeholder="12-character room secret key" className="mt-1 w-full rounded-lg border p-3 font-mono tracking-wider" /></label> : <><label className="mt-5 block text-sm">Device name<input required maxLength={120} value={name} onChange={e => setName(e.target.value)} className="mt-1 w-full rounded-lg border p-3" /></label><label className="mt-4 block text-sm">Room assignment<select required disabled={!!matchedRoom} value={room} onChange={e => setRoom(e.target.value)} className="mt-1 w-full rounded-lg border p-3 disabled:bg-slate-100"><option value="">Select one room</option>{rooms.map(r => <option key={r.room_id} value={r.room_number}>{r.room_number}{r.room_name ? ` · ${r.room_name}` : Number(r.is_laboratory) ? " · Laboratory" : " · Lecture room"}</option>)}</select></label>{current?.room && room && current.room !== room && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-900">This device will move from {current.room} to {room}. Attendance will follow the new room’s course offerings.</p>}{!rooms.length && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">No rooms are registered. An administrator must add rooms in Room Management first. A room does not need a schedule before it can have a kiosk.</p>}</>}
    {error && <p role="alert" className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}<button disabled={busy || (rooms !== null && (!rooms.length || !room || !name.trim()))} className="mt-5 w-full rounded-lg bg-blue-600 p-3 font-semibold text-white disabled:opacity-50">{busy ? rooms ? "Saving assignment…" : "Checking key…" : rooms ? "Save room and start kiosk" : "Unlock configuration"}</button>{rooms && <button type="button" onClick={() => { setRooms(null); setMatchedRoom(null); setKey(""); setError(""); }} className="mt-3 w-full text-sm text-slate-600">Lock configuration</button>}</fieldset>{onCancel && <button type="button" disabled={busy} onClick={onCancel} className="mt-3 w-full text-sm">Return to scanner</button>}<Link href="/" className="mt-4 block text-center text-sm text-blue-700">Return to sign in</Link>
  </form></main>;
}

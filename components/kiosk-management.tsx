"use client";
import Link from "next/link";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { Monitor, RefreshCw } from "lucide-react";
import { apiRequest } from "@/lib/attendance-api";
type Kiosk = { kiosk_id: number; kiosk_name: string; room: string; kiosk_status: string };
export default function KioskManagement() {
  const [kiosks, setKiosks] = useState<Kiosk[]>([]); const [loading, setLoading] = useState(true);
  const [error, setError] = useState(""); const [message, setMessage] = useState("");
  const [action, setAction] = useState<{ kiosk: Kiosk; kind: "revoke" | "reissue" } | null>(null);
  const [key, setKey] = useState(""); const [busy, setBusy] = useState(false); const modal = useRef<HTMLDialogElement>(null);
  const load = useCallback(async () => {
    setLoading(true);
    try { const result = await apiRequest<{ kiosks: Kiosk[] }>("attendance_admin", { cache: "no-store" }); setKiosks(result.kiosks); setError(""); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to load kiosks."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (action) modal.current?.showModal(); }, [action]);
  function close() { modal.current?.close(); setAction(null); setKey(""); setError(""); }
  async function save(event: FormEvent) {
    event.preventDefault(); if (!action || busy) return; setBusy(true); setError("");
    try {
      await apiRequest("attendance_admin", { method: "PATCH", body: JSON.stringify({ kiosk_id: action.kiosk.kiosk_id, kiosk_action: action.kind, configuration_key: key }) });
      const notice = action.kind === "revoke" ? "Kiosk access revoked. The device must be authorized again before scanning." : "Kiosk authorization reset. Configure the classroom device again using the secret key.";
      close(); setMessage(notice); await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to update kiosk authorization."); }
    finally { setBusy(false); }
  }
  return <section className="rounded-2xl border bg-white p-5 sm:p-6"><header className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="flex items-center gap-2 font-semibold"><Monitor size={19}/>Kiosk Management</h2><p className="mt-2 text-sm text-slate-500">Manage classroom device authorization and review assigned rooms.</p></div><button onClick={() => void load()} disabled={loading || busy} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm disabled:opacity-50"><RefreshCw size={15} className={loading ? "animate-spin" : ""}/>Refresh kiosks</button></header>
    <div className="mt-4 rounded-xl bg-blue-50 p-4 text-sm text-blue-950">To configure a classroom device, use the Attendance Kiosk button beside Dark Mode on the login page. The secret key is required before selecting or changing its room.</div>
    <Link href="/admin/rooms" className="mt-4 inline-block text-sm font-semibold text-blue-700">Manage registered rooms</Link>
    {message && <p role="status" className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}{error && !action && <p role="alert" className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
    {loading ? <p role="status" className="py-8 text-center text-sm text-slate-500">Loading kiosk devices…</p> : kiosks.length ? <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[540px] text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-500"><tr>{["Device", "Assigned room", "Status", "Authorization"].map(label => <th key={label} className="p-3">{label}</th>)}</tr></thead><tbody>{kiosks.map(kiosk => <tr key={kiosk.kiosk_id} className="border-t"><td className="p-3 font-medium">{kiosk.kiosk_name}</td><td className="p-3">{kiosk.room}</td><td className="p-3"><span className={`rounded-full px-2 py-1 text-xs font-medium ${kiosk.kiosk_status === "active" ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800"}`}>{kiosk.kiosk_status}</span></td><td className="p-3"><div className="flex flex-wrap gap-3">{kiosk.kiosk_status === "active" && <button disabled={busy} onClick={() => { setError(""); setAction({ kiosk, kind: "revoke" }); }} className="text-xs font-semibold text-rose-700">Revoke access</button>}<button disabled={busy} onClick={() => { setError(""); setAction({ kiosk, kind: "reissue" }); }} className="text-xs font-semibold text-blue-700">{kiosk.kiosk_status === "active" ? "Reset authorization" : "Authorize again"}</button></div></td></tr>)}</tbody></table></div> : <p className="mt-5 rounded-xl border border-dashed p-6 text-center text-sm text-slate-500">No kiosks configured. Authorize the classroom device from the login page to register its room assignment.</p>}
    <dialog ref={modal} aria-labelledby="kiosk-management-action" onCancel={event => { if (busy) event.preventDefault(); else close(); }} className="m-auto w-11/12 max-w-md rounded-2xl bg-white p-6 backdrop:bg-slate-950/40"><form onSubmit={save}><h2 id="kiosk-management-action" className="font-semibold">{action?.kind === "revoke" ? "Revoke kiosk access" : "Reset kiosk authorization"}</h2><p className="mt-2 text-sm text-slate-600">{action?.kiosk.kiosk_name} · {action?.kiosk.room}. The secret key is required to change device authorization.</p><label className="mt-4 block text-sm">Secret key<input autoFocus required type="password" autoComplete="off" disabled={busy} value={key} onChange={event => setKey(event.target.value)} className="mt-1 w-full rounded-lg border p-2.5"/></label>{error && <p role="alert" className="mt-3 text-sm text-rose-700">{error}</p>}<div className="mt-5 flex justify-end gap-3"><button type="button" disabled={busy} onClick={close} className="rounded-lg border px-4 py-2 text-sm">Cancel</button><button disabled={busy || !key} className="rounded-lg bg-slate-900 px-4 py-2 text-sm text-white disabled:opacity-50">{busy ? "Authorizing…" : "Confirm"}</button></div></form></dialog>
  </section>;
}

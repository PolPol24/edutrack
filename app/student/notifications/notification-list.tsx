"use client";

import { Bell, CheckCheck } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

type Notice = { notification_id: number; title: string; message: string; created_at: string; seen_at: string | null };

export default function NotificationList() {
  const [notices, setNotices] = useState<Notice[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const response = await fetch("/api/notifications", { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Unable to load notifications.");
    setNotices(data.notifications);
  }, []);
  useEffect(() => { load().catch(e => setError(e.message)); }, [load]);
  async function markSeen(id?: number) {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/notifications", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(id ? { notification_id: id } : { all: true }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to update notifications.");
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Please try again."); }
    finally { setBusy(false); }
  }
  const unseen = notices?.filter(n => !n.seen_at).length ?? 0;
  return <section aria-label="Student notifications" className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-slate-600" aria-live="polite">{notices ? `${unseen} unseen notification${unseen === 1 ? "" : "s"}` : "Loading notifications…"}</p>
      <button disabled={busy || !unseen} onClick={() => markSeen()} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"><CheckCheck size={17} /> Mark all as seen</button>
    </div>
    {error && <div role="alert" className="rounded-xl bg-rose-50 p-4 text-rose-700">{error} <button onClick={() => { setError(""); load().catch(e => setError(e.message)); }} className="underline">Retry</button></div>}
    {notices?.length === 0 && <div className="rounded-2xl border bg-white p-10 text-center"><Bell className="mx-auto mb-3 text-blue-600" /><h2 className="font-semibold">No notifications yet</h2><p className="mt-2 text-sm text-slate-600">Application approvals and granted profile edit requests will appear here.</p></div>}
    <ul className="space-y-3">{notices?.map(n => <li key={n.notification_id} className={"rounded-2xl border p-5 " + (n.seen_at ? "bg-white" : "border-blue-200 bg-blue-50")}>
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">{n.title}</h2><span className={"rounded-full px-2.5 py-1 text-xs font-medium " + (n.seen_at ? "bg-slate-100 text-slate-600" : "bg-blue-100 text-blue-700")}>{n.seen_at ? "Seen" : "Unseen"}</span></div>
      <p className="mt-2 text-sm text-slate-700">{n.message}</p>
      <p className="mt-2 text-xs text-slate-500">{n.created_at}</p>
      <div className="mt-4 flex flex-wrap gap-4 text-sm"><Link href="/student/profile" className="font-medium text-blue-700 hover:underline">View student profile</Link>{!n.seen_at && <button disabled={busy} onClick={() => markSeen(n.notification_id)} className="font-medium text-blue-700 hover:underline disabled:opacity-50">Mark as seen</button>}</div>
    </li>)}</ul>
  </section>;
}

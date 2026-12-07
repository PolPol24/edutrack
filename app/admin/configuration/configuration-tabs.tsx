"use client";
import { useEffect, useState, type KeyboardEvent } from "react";
import AcademicConfiguration from "./academic-configuration";
import KioskManagement from "@/components/kiosk-management";
type Tab = "academic" | "kiosks";
export default function ConfigurationTabs() {
  const [tab, setTab] = useState<Tab>("academic");
  useEffect(() => { if (new URLSearchParams(window.location.search).get("tab") === "kiosks") setTab("kiosks"); }, []);
  function select(next: Tab) { setTab(next); const url = new URL(window.location.href); url.searchParams.set("tab", next); window.history.replaceState(null, "", url); }
  function navigate(event: KeyboardEvent<HTMLButtonElement>) { if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return; event.preventDefault(); const next = event.key === "Home" ? "academic" : event.key === "End" ? "kiosks" : tab === "academic" ? "kiosks" : "academic"; select(next); document.getElementById(`configuration-${next}-tab`)?.focus(); }
  return <><div role="tablist" aria-label="Configuration tabs" className="mb-5 flex flex-wrap gap-2 rounded-xl border bg-white p-2">{([['academic', 'Academic Settings'], ['kiosks', 'Kiosk Management']] as const).map(([value, label]) => <button key={value} id={`configuration-${value}-tab`} role="tab" aria-selected={tab === value} aria-controls={`configuration-${value}-panel`} tabIndex={tab === value ? 0 : -1} onKeyDown={navigate} onClick={() => select(value)} className={`rounded-lg px-4 py-2 text-sm font-semibold ${tab === value ? "bg-blue-50 text-blue-800" : "text-slate-600 hover:bg-slate-50"}`}>{label}</button>)}</div><div role="tabpanel" id="configuration-academic-panel" aria-labelledby="configuration-academic-tab" hidden={tab !== "academic"}><AcademicConfiguration/></div>{tab === "kiosks" && <div role="tabpanel" id="configuration-kiosks-panel" aria-labelledby="configuration-kiosks-tab"><KioskManagement/></div>}</>;
}

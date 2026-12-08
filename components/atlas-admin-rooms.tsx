"use client";
import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Plus, Search, RefreshCw } from "lucide-react";
import Sidebar from "@/components/Sidebar";
import ActionConfirmation from "@/components/ActionConfirmation";
import { displayDay, displayTime, roomCourseCategories, type Room, type Offering, type ScheduleMeeting } from "@/lib/scheduling-ui";
import { apiRequest, ApiError } from "@/lib/attendance-api";

type ProgramOption = { program_id: string; program_code: string; program_name: string };
type Data = {
  rooms: Room[];
  programs?: ProgramOption[];
  course_categories?: string[];
  meetings: ScheduleMeeting[];
  offerings: Offering[];
  kiosks: { room: string; kiosk_name: string; kiosk_status: string }[];
};
const input = "mt-1 w-full rounded-lg border border-slate-200 bg-white p-2.5 text-sm";

function toggleItem(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter(item => item !== value) : [...list, value];
}

export default function RoomsPage() {
  const [data, setData] = useState<Data | null>(null);
  const [id, setId] = useState<number | null>(null);
  const [number, setNumber] = useState("");
  const [name, setName] = useState("");
  const [lab, setLab] = useState(false);
  const [allowedPrograms, setAllowedPrograms] = useState<string[]>([]);
  const [allowedCategories, setAllowedCategories] = useState<string[]>([]);
  const [key, setKey] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("");
  const [programFilter, setProgramFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [removing, setRemoving] = useState<Room | null>(null);
  const [viewing, setViewing] = useState<Room | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await apiRequest<Data>("attendance_admin"));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load rooms.");
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  function reset() {
    setId(null);
    setNumber("");
    setName("");
    setLab(false);
    setAllowedPrograms([]);
    setAllowedCategories([]);
    setKey("");
  }

  function handleLabChange(checked: boolean) {
    setLab(checked);
    if (!checked) {
      setAllowedCategories(current => current.filter(c => c !== "Laboratory"));
    }
  }

  const current = data?.rooms.find(r => r.room_id === id);
  const rename = !!current && current.room_number !== number.trim();
  const programOptions = data?.programs ?? [];
  const categoryOptions = data?.course_categories?.length ? data.course_categories : [...roomCourseCategories];

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await apiRequest("rooms", {
        method: id ? "PATCH" : "POST",
        body: JSON.stringify({
          room_id: id,
          room_number: number.trim(),
          room_name: name.trim(),
          is_laboratory: lab,
          allowed_programs: allowedPrograms,
          allowed_course_categories: allowedCategories,
          ...(rename ? { configuration_key: key } : {}),
        }),
      });
      reset();
      setMessage("Room saved. Scheduling constraints, offering references, and kiosk room references update automatically.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save room.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!removing) return;
    setError("");
    setBusy(true);
    try {
      await apiRequest("rooms", { method: "DELETE", body: JSON.stringify({ room_id: removing.room_id }) });
      if (id === removing.room_id) reset();
      setRemoving(null);
      setMessage("Unused room deleted.");
      await load();
    } catch (cause) {
      setError(cause instanceof ApiError && cause.status === 409
        ? "This room is referenced by a course offering, kiosk, or attendance history. Keep the room or move its current assignments first."
        : cause instanceof Error ? cause.message : "Unable to delete room.");
    } finally {
      setBusy(false);
    }
  }

  const byId = new Map(data?.offerings.map(o => [Number(o.offering_id), o]));
  const sessions = (data?.meetings ?? []).filter(m => Number(byId.get(Number(m.offering_id))?.schedule_published));
  const visible = (data?.rooms ?? []).filter(r => {
    const programs = r.allowed_programs ?? [];
    const categories = r.allowed_course_categories ?? [];
    const matchesQuery = `${r.room_number} ${r.room_name ?? ""} ${programs.join(" ")} ${categories.join(" ")}`
      .toLowerCase()
      .includes(query.toLowerCase());
    const matchesKind = !kind || Boolean(Number(r.is_laboratory)) === (kind === "laboratory");
    const matchesProgram = !programFilter || programs.includes(programFilter);
    const matchesCategory = !categoryFilter || categories.includes(categoryFilter);
    return matchesQuery && matchesKind && matchesProgram && matchesCategory;
  });

  return (
    <div className="flex min-h-screen bg-slate-50">
      <Sidebar role="admin" />
      <main className="min-w-0 flex-1 p-5 pb-24 sm:p-8 lg:ml-64">
        <div className="mx-auto max-w-7xl">
          <header className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-blue-600">Classroom resources</p>
              <h1 className="mt-1 text-2xl font-bold">Room Management</h1>
              <p className="mt-2 text-sm text-slate-500">Register rooms, configure allowed programs and course categories for automated scheduling, and review room use from course offerings.</p>
            </div>
            <Link href="/admin/schedule" className="rounded-lg border bg-white px-4 py-2 text-sm">Manage offering schedules</Link>
          </header>

          {error && !removing && <p role="alert" className="my-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
          {message && <p role="status" className="my-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}

          <div className="my-5 grid gap-3 sm:grid-cols-3">
            {[
              ["Registered rooms", data?.rooms.length ?? "—"],
              ["Laboratories", data?.rooms.filter(r => Number(r.is_laboratory)).length ?? "—"],
              ["Constrained rooms", data?.rooms.filter(r => (r.allowed_programs?.length ?? 0) > 0 || (r.allowed_course_categories?.length ?? 0) > 0).length ?? "—"],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border bg-white p-4">
                <p className="text-sm text-slate-500">{label}</p>
                <p className="mt-1 text-2xl font-bold">{value}</p>
              </div>
            ))}
          </div>

          <div className="grid items-start gap-6 xl:grid-cols-[340px_minmax(0,1fr)]">
            <form id="room-form" onSubmit={save} className="scroll-mt-5 space-y-4 rounded-2xl border bg-white p-5">
              <h2 className="flex items-center gap-2 font-semibold"><Plus size={18} />{id ? "Edit room" : "Add room"}</h2>
              <fieldset disabled={busy || loading} className="space-y-4">
                <label className="block text-sm">
                  Room Number
                  <input required maxLength={100} value={number} onChange={e => setNumber(e.target.value)} placeholder="Room 331 or COMLAB-1" className={input} />
                </label>
                <label className="block text-sm">
                  Room name (optional)
                  <input maxLength={160} value={name} onChange={e => setName(e.target.value)} placeholder="Science Laboratory or Computer Laboratory 1 (CL1)" className={input} />
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={lab} onChange={e => handleLabChange(e.target.checked)} />
                  Is Laboratory
                </label>
                <p className="text-xs leading-5 text-slate-500">Only confirmed laboratories can host laboratory sessions.</p>

                <fieldset className="space-y-2 rounded-xl border border-slate-200 p-3">
                  <legend className="px-1 text-xs font-semibold text-slate-700">Allowed Programs</legend>
                  <p className="text-xs text-slate-500">Leave unchecked to allow all programs.</p>
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    {programOptions.map(program => (
                      <label key={program.program_id} className="flex items-center gap-2 text-xs text-slate-700">
                        <input
                          type="checkbox"
                          checked={allowedPrograms.includes(program.program_code)}
                          onChange={() => setAllowedPrograms(cur => toggleItem(cur, program.program_code))}
                        />
                        <span>{program.program_code}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>

                <fieldset className="space-y-2 rounded-xl border border-slate-200 p-3">
                  <legend className="px-1 text-xs font-semibold text-slate-700">Allowed Course Categories</legend>
                  <p className="text-xs text-slate-500">Leave unchecked to allow any matching category.</p>
                  <div className="flex flex-wrap gap-3 pt-1">
                    {categoryOptions.map(category => {
                      const disabled = category === "Laboratory" && !lab;
                      return (
                        <label key={category} className={`flex items-center gap-2 text-xs ${disabled ? "text-slate-400" : "text-slate-700"}`}>
                          <input
                            type="checkbox"
                            disabled={disabled}
                            checked={allowedCategories.includes(category)}
                            onChange={() => setAllowedCategories(cur => toggleItem(cur, category))}
                          />
                          <span>{category}</span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>

                {rename && (
                  <label className="block text-sm">
                    Secret key for room rename
                    <input required type="password" autoComplete="off" value={key} onChange={e => setKey(e.target.value)} className={input} />
                    <span className="mt-1 block text-xs text-slate-500">Renaming also changes the kiosk’s room reference.</span>
                  </label>
                )}

                <div className="flex gap-3">
                  <button disabled={busy || loading || !number.trim() || (rename && !key)} className="rounded-lg bg-blue-600 px-4 py-2 text-sm text-white disabled:opacity-50">
                    {busy ? "Saving…" : "Save room"}
                  </button>
                  {id && <button type="button" onClick={reset} className="text-sm">Cancel</button>}
                </div>
              </fieldset>
            </form>

            <section className="overflow-hidden rounded-2xl border bg-white">
              <div className="flex flex-wrap gap-3 border-b p-4">
                <label className="flex min-w-40 flex-1 items-center gap-2 text-slate-400">
                  <Search size={16} />
                  <input aria-label="Search rooms" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search room number, name, program, or category" className="w-full text-sm text-slate-900 outline-none" />
                </label>
                <select aria-label="Room type" value={kind} onChange={e => setKind(e.target.value)} className="rounded-lg border p-2 text-sm">
                  <option value="">All room types</option>
                  <option value="laboratory">Laboratory</option>
                  <option value="lecture">Lecture room</option>
                </select>
                <select aria-label="Filter by program" value={programFilter} onChange={e => setProgramFilter(e.target.value)} className="rounded-lg border p-2 text-sm">
                  <option value="">All programs</option>
                  {programOptions.map(p => <option key={p.program_id} value={p.program_code}>{p.program_code}</option>)}
                </select>
                <select aria-label="Filter by category" value={categoryFilter} onChange={e => setCategoryFilter(e.target.value)} className="rounded-lg border p-2 text-sm">
                  <option value="">All categories</option>
                  {categoryOptions.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
                <button onClick={() => { setError(""); void load(); }} disabled={loading} aria-label="Refresh rooms" className="rounded-lg border p-2">
                  <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs text-slate-500">
                    <tr>
                      {["Room ID", "Room Number", "Is Laboratory", "Allowed Programs", "Allowed Categories", "Weekly sessions", "Kiosk", "Actions"].map(s => <th key={s} className="p-3">{s}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map(r => (
                      <tr key={r.room_id} className="border-t">
                        <td className="p-3 text-slate-500">{r.room_id}</td>
                        <td className="p-3 font-medium">
                          {r.room_number}
                          {r.room_name && <span className="mt-1 block text-xs font-normal text-slate-500">{r.room_name}</span>}
                        </td>
                        <td className="p-3">
                          <span className={`rounded-full px-2 py-1 text-xs ${Number(r.is_laboratory) ? "bg-violet-50 text-violet-800" : "bg-slate-100 text-slate-600"}`}>
                            {Number(r.is_laboratory) ? "True · Lab" : "False · Lecture"}
                          </span>
                        </td>
                        <td className="p-3">
                          {r.allowed_programs?.length ? (
                            <div className="flex flex-wrap gap-1">
                              {r.allowed_programs.map(p => <span key={p} className="rounded bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-800">{p}</span>)}
                            </div>
                          ) : <span className="text-xs text-slate-400">Any</span>}
                        </td>
                        <td className="p-3">
                          {r.allowed_course_categories?.length ? (
                            <div className="flex flex-wrap gap-1">
                              {r.allowed_course_categories.map(c => <span key={c} className="rounded bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800">{c}</span>)}
                            </div>
                          ) : <span className="text-xs text-slate-400">Any</span>}
                        </td>
                        <td className="p-3">
                          <button onClick={() => setViewing(r)} className="text-blue-700 underline">
                            {sessions.filter(m => m.room === r.room_number).length} sessions
                          </button>
                        </td>
                        <td className="p-3 text-xs">{data?.kiosks.find(k => k.room === r.room_number)?.kiosk_status ?? "Unassigned"}</td>
                        <td className="p-3">
                          <div className="flex gap-3">
                            <button
                              disabled={busy}
                              onClick={() => {
                                setId(r.room_id);
                                setNumber(r.room_number);
                                setName(r.room_name ?? "");
                                setLab(Boolean(Number(r.is_laboratory)));
                                setAllowedPrograms(r.allowed_programs ?? []);
                                setAllowedCategories(r.allowed_course_categories ?? []);
                                setKey("");
                                setError("");
                                document.getElementById("room-form")?.scrollIntoView({ behavior: "smooth" });
                              }}
                              className="text-blue-700"
                            >
                              Edit
                            </button>
                            <button disabled={busy} onClick={() => { setRemoving(r); setError(""); }} className="text-rose-700">Delete</button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {loading && <p role="status" className="p-6 text-center text-sm text-slate-500">Loading rooms…</p>}
              {!loading && !visible.length && <p className="p-8 text-center text-sm text-slate-500">{data?.rooms.length ? "No rooms match your filters." : "No rooms yet. Add a room using the form."}</p>}
            </section>
          </div>

          {viewing && (
            <section className="mt-6 rounded-2xl border bg-white p-5">
              <div className="flex justify-between">
                <h2 className="font-semibold">{viewing.room_number} · Published weekly sessions</h2>
                <button onClick={() => setViewing(null)} className="text-sm text-slate-500">Close</button>
              </div>
              <p className="mt-1 text-xs text-slate-500">Generated from course offerings. Make changes in Class Schedules.</p>
              <div className="mt-3 divide-y">
                {sessions.filter(m => m.room === viewing.room_number).map((m, i) => (
                  <p key={m.meeting_id ?? i} className="py-3 text-sm">
                    {displayDay(m.day_of_week)} · {displayTime(m.start_time)}–{displayTime(m.end_time)} · {byId.get(Number(m.offering_id))?.course_code} · {byId.get(Number(m.offering_id))?.section_code} <span className="capitalize text-slate-500">· {m.session_type}</span>
                  </p>
                ))}
              </div>
              {!sessions.some(m => m.room === viewing.room_number) && <p className="py-5 text-sm text-slate-500">No published offerings currently use this room.</p>}
            </section>
          )}

          <ActionConfirmation
            open={!!removing}
            title={`Delete ${removing?.room_number ?? "room"}?`}
            description="Only an unused room can be deleted. Rooms referenced by kiosks or class history are protected."
            confirmLabel="Delete unused room"
            danger
            busy={busy}
            error={error}
            onCancel={() => { setRemoving(null); setError(""); }}
            onConfirm={remove}
          />
        </div>
      </main>
    </div>
  );
}

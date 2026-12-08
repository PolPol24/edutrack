"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Printer, RefreshCw } from "lucide-react";
import Sidebar from "@/components/Sidebar";
import ThemeToggle from "@/components/theme-toggle";
import { apiRequest } from "@/lib/attendance-api";
import { useLiveRefresh } from "@/lib/use-live-refresh";
import { displayDay, displayTime } from "@/lib/scheduling-ui";

const days = [
  { key: "monday", label: "Monday" },
  { key: "tuesday", label: "Tuesday" },
  { key: "wednesday", label: "Wednesday" },
  { key: "thursday", label: "Thursday" },
  { key: "friday", label: "Friday" },
  { key: "saturday", label: "Saturday" },
] as const;

type Day = (typeof days)[number]["key"];
type Meeting = {
  course_code: string;
  course_title: string;
  section_code: string;
  instructor_name: string | null;
  session_type: string | null;
  day_of_week: Day | null;
  start_time: string | null;
  end_time: string | null;
  room: string | null;
};
type Schedule = {
  term: { term_name: string; year_label: string } | null;
  meetings: Meeting[];
};
type MeetingLayout = { meeting: Meeting; startIndex: number; endIndex: number; rowSpan: number; startMinutes: number; endMinutes: number };

function timeInMinutes(value: string) {
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

function formatTime(minutes: number) {
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  const twelveHour = hour % 12 || 12;
  return `${twelveHour}:${String(minute).padStart(2, "0")} ${hour < 12 ? "AM" : "PM"}`;
}

function tileCourseCode(meeting: Meeting): string {
  if (meeting.session_type === "lecture") return `${meeting.course_code} (LEC)`;
  if (meeting.session_type === "laboratory") return `${meeting.course_code} (LAB)`;
  return meeting.course_code;
}

export default function StudentSchedulePage() {
  const [schedule, setSchedule] = useState<Schedule | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [view, setView] = useState<"list" | "week">("list");
  const [updated, setUpdated] = useState<Date | null>(null);

  const load = useCallback(async () => {
    try { setSchedule(await apiRequest<Schedule>("student_schedule", { cache: "no-store" })); setUpdated(new Date()); setError(""); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to load your schedule."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  useLiveRefresh(load);
  const published = schedule?.meetings.filter(m => m.day_of_week && m.start_time && m.end_time) ?? [];
  const unscheduled = schedule?.meetings.filter(m => !m.day_of_week) ?? [];

  const slots = useMemo(
    () => Array.from({ length: 22 }, (_, index) => 7 * 60 + index * 30),
    [],
  );
  const meetingsByDay = useMemo(() => {
    const startOfDay = slots[0];
    const endOfDay = slots[slots.length - 1] + 30;
    const layouts: Record<Day, MeetingLayout[]> = {
      monday: [],
      tuesday: [],
      wednesday: [],
      thursday: [],
      friday: [],
      saturday: [],
    };

    for (const meeting of schedule?.meetings ?? []) {
      if (!meeting.day_of_week || !meeting.start_time || !meeting.end_time) continue;
      const start = timeInMinutes(meeting.start_time);
      const end = timeInMinutes(meeting.end_time);
      if (start < startOfDay || end > endOfDay || end <= start) continue;
      const startIndex = Math.floor((start - startOfDay) / 30);
      const endIndex = Math.ceil((end - startOfDay) / 30);
      layouts[meeting.day_of_week].push({ meeting, startIndex, endIndex, rowSpan: endIndex - startIndex, startMinutes: start, endMinutes: end });
    }

    for (const dayMeetings of Object.values(layouts)) {
      for (const layout of dayMeetings) {
        const overlaps = dayMeetings.some((other) =>
          other !== layout && other.startIndex < layout.endIndex && other.endIndex > layout.startIndex,
        );
        if (overlaps) layout.rowSpan = 1;
      }
    }
    return layouts;
  }, [schedule, slots]);

  return (
    <div className="flex min-h-screen bg-slate-50 print:block print:min-h-0 print:bg-white">
      <div className="print:hidden"><Sidebar role="student" /></div>
      <main className="min-w-0 flex-1 p-4 pb-20 sm:p-5 lg:ml-64 lg:pb-6 print:m-0 print:p-0">
        <div className="mx-auto max-w-6xl print:hidden">
          <div className="mb-2 flex justify-end"><ThemeToggle /></div>
          <div className="mb-4">
            <p className="text-xs font-medium text-blue-600">
              {schedule?.term ? `${schedule.term.term_name} · ${schedule.term.year_label}` : "No current semester configured"}
            </p>
            <h1 className="mt-0.5 text-xl font-bold">My Schedule</h1>
            <p className="mt-0.5 text-xs text-slate-500">
              Generated from your approved course offerings. Schedule changes refresh automatically.
            </p>
          </div>
          {error && <p role="alert" className="mb-3 rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">{error}</p>}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex rounded-lg border bg-white p-0.5" role="group" aria-label="Schedule view">
              <button onClick={() => setView("list")} aria-pressed={view === "list"} className={`rounded-md px-3 py-1.5 text-xs font-medium sm:text-sm ${view === "list" ? "bg-blue-50 text-blue-800" : "text-slate-600"}`}>Class list</button>
              <button onClick={() => setView("week")} aria-pressed={view === "week"} className={`rounded-md px-3 py-1.5 text-xs font-medium sm:text-sm ${view === "week" ? "bg-blue-50 text-blue-800" : "text-slate-600"}`}>Weekly timetable</button>
            </div>
            <div className="flex gap-2">
              <button onClick={() => { setRefreshing(true); void load().finally(() => setRefreshing(false)); }} disabled={refreshing} className="inline-flex items-center gap-1.5 rounded-lg border bg-white px-3 py-1.5 text-xs font-medium sm:text-sm"><RefreshCw size={14} className={refreshing ? "animate-spin" : ""} />Refresh</button>
              <button disabled={!published.length} onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-lg border bg-white px-3 py-1.5 text-xs font-medium disabled:opacity-50 sm:text-sm"><Printer size={14} />Print schedule</button>
            </div>
          </div>
          {loading && <p role="status" className="mb-3 rounded-xl border bg-white p-4 text-xs text-slate-500">Loading your enrolled course offerings…</p>}
          {!loading && schedule && !schedule.meetings.length && <div className="mb-4 rounded-xl border bg-white p-6 text-center"><p className="text-sm font-semibold">{schedule.term ? "No approved course offerings yet" : "No active academic term"}</p><p className="mt-1.5 text-xs text-slate-500">{schedule.term ? "Your schedule appears automatically after enrollment is approved." : "The registrar needs to activate the academic term before your schedule is available."}</p><Link href="/student/enrollment" className="mt-3 inline-block text-xs font-semibold text-blue-700">View enrollment</Link></div>}
          {unscheduled.length > 0 && <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950"><p className="font-semibold">Awaiting schedule publication</p><p className="mt-1">You are enrolled in these courses, but their complete weekly sessions have not been published. They will appear automatically once scheduled.</p><ul className="mt-1.5 list-disc pl-5">{unscheduled.map((m, i) => <li key={i}>{m.course_code} · {m.course_title} · {m.section_code}</li>)}</ul></div>}
          {view === "list" && <div className="space-y-3">{days.filter(d => published.some(m => m.day_of_week === d.key)).map(day => <section key={day.key} className="overflow-hidden rounded-xl border bg-white"><h2 className="border-b bg-slate-50 px-4 py-2 text-sm font-semibold">{day.label}</h2><div className="divide-y">{published.filter(m => m.day_of_week === day.key).sort((a, b) => a.start_time!.localeCompare(b.start_time!)).map((m, i) => <article key={i} className="flex flex-wrap justify-between gap-2 px-4 py-3 text-sm"><div><p className="font-semibold text-blue-800">{m.course_code} <span className="ml-1.5 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium capitalize text-slate-600">{m.session_type ?? "Class"}</span></p><h3 className="mt-0.5 text-xs font-medium sm:text-sm">{m.course_title}</h3><p className="mt-1 text-xs text-slate-500">Instructor: {m.instructor_name || "To be assigned"} · {m.section_code}</p></div><div className="text-xs sm:text-right"><p className="font-semibold">{displayTime(m.start_time)}–{displayTime(m.end_time)}</p><p className="mt-1 text-slate-600">Room: {m.room || "To be assigned"}</p></div></article>)}</div></section>)}</div>}
          <section className={`${view === "week" ? "" : "hidden"} overflow-hidden rounded-xl border bg-white shadow-sm`}>
            <div className="border-b px-4 py-2.5">
              <h2 className="text-sm font-semibold">Weekly timetable</h2>
              <p className="text-xs text-slate-500">
                Published lecture and laboratory meetings, from 7:00 AM to 6:00 PM.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] border-collapse text-left text-[11px]">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th scope="col" className="sticky left-0 z-10 w-[13%] border-b border-r bg-slate-50 px-2 py-1.5 font-semibold">Time</th>
                    {days.map((day) => <th scope="col" key={day.key} className="border-b border-r px-2 py-1.5 text-center font-semibold">{day.label}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {slots.map((start, slotIndex) => (
                    <tr key={start} className="h-7">
                      <th scope="row" className="sticky left-0 z-10 whitespace-nowrap border-b border-r bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600">
                        {formatTime(start)} – {formatTime(start + 30)}
                      </th>
                      {days.map((day) => {
                        const dayMeetings = meetingsByDay[day.key];
                        if (dayMeetings.some((layout) => layout.startIndex < slotIndex && layout.startIndex + layout.rowSpan > slotIndex)) return null;
                        const meetings = dayMeetings.filter((layout) => layout.startIndex === slotIndex);
                        const rowSpan = Math.max(1, ...meetings.map((layout) => layout.rowSpan));
                        return (
                          <td key={day.key} rowSpan={rowSpan} className="w-[14.5%] border-b border-r p-0.5 align-top">
                            {meetings.map(({ meeting, rowSpan: meetingSpan, startMinutes, endMinutes }, index) => (
                              <div
                                key={`${meeting.course_code}-${meeting.start_time}-${index}`}
                                title={`${meeting.course_title} (${formatTime(startMinutes)} – ${formatTime(endMinutes)})`}
                                style={{ minHeight: `${Math.max(24, meetingSpan * 28 - 4)}px` }}
                                className="mb-0.5 flex flex-col items-center justify-center rounded bg-blue-50 px-1.5 py-1 text-center text-[11px] leading-tight text-blue-900"
                              >
                                <span className="font-semibold">{tileCourseCode(meeting)}</span>
                                <span>{meeting.instructor_name || "Instructor unassigned"}</span>
                                <span className="text-blue-700">Room: {meeting.room || "TBA"}</span>
                              </div>
                            ))}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!loading && !error && !schedule?.meetings.some((meeting) => meeting.day_of_week) && (
              <p className="border-t px-4 py-3 text-xs text-slate-500">No class meeting times have been published yet.</p>
            )}
            {loading && <p className="border-t px-4 py-3 text-xs text-slate-500">Loading your schedule…</p>}
          </section>
          {updated && <p className="mt-3 text-[11px] text-slate-400">Updates automatically every 15 seconds. Last synchronized {updated.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}.</p>}
        </div>

        <section className="student-schedule-print">
          <h1>EduTrack Atlas · My Schedule</h1>
          <p className="attendance-print-subtitle">
            {schedule?.term ? `${schedule.term.term_name} · ${schedule.term.year_label}` : "Current Academic Term"}
          </p>
          {view === "week" ? (
            <table className="print-timetable">
              <thead>
                <tr>
                  <th>Time</th>
                  {days.map((day) => <th key={day.key}>{day.label}</th>)}
                </tr>
              </thead>
              <tbody>
                {slots.map((start, slotIndex) => (
                  <tr key={start}>
                    <th>{formatTime(start)} – {formatTime(start + 30)}</th>
                    {days.map((day) => {
                      const dayMeetings = meetingsByDay[day.key];
                      if (dayMeetings.some((layout) => layout.startIndex < slotIndex && layout.startIndex + layout.rowSpan > slotIndex)) return null;
                      const meetings = dayMeetings.filter((layout) => layout.startIndex === slotIndex);
                      const rowSpan = Math.max(1, ...meetings.map((layout) => layout.rowSpan));
                      return (
                        <td key={day.key} rowSpan={rowSpan}>
                          {meetings.map(({ meeting }, index) => (
                            <div key={`${meeting.course_code}-${meeting.start_time}-${index}`} style={{ padding: "1mm 0" }}>
                              <div><strong>{tileCourseCode(meeting)}</strong></div>
                              <div>{meeting.instructor_name || "Instructor unassigned"}</div>
                              <div>Room: {meeting.room || "TBA"}</div>
                            </div>
                          ))}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table>
              <thead>
                <tr>
                  {["Course", "Course name", "Section", "Instructor", "Session", "Day", "Time", "Room"].map(s => <th key={s}>{s}</th>)}
                </tr>
              </thead>
              <tbody>
                {published.map((m, i) => (
                  <tr key={i}>
                    <td>{tileCourseCode(m)}</td>
                    <td>{m.course_title}</td>
                    <td>{m.section_code}</td>
                    <td>{m.instructor_name || "To be assigned"}</td>
                    <td style={{ textTransform: "capitalize" }}>{m.session_type ?? "Class"}</td>
                    <td>{displayDay(m.day_of_week!)}</td>
                    <td>{displayTime(m.start_time)}–{displayTime(m.end_time)}</td>
                    <td>Room: {m.room || "TBA"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </main>
    </div>
  );
}

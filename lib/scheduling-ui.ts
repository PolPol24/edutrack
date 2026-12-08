export const scheduleDays = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday"] as const;
export const roomCourseCategories = ["Major", "GNED", "Laboratory"] as const;
export type Room = {
  room_id: number;
  room_number: string;
  room_name?: string | null;
  is_laboratory: boolean | number;
  allowed_programs?: string[];
  allowed_course_categories?: string[];
  has_kiosk_key?: boolean;
  kiosk_key_updated_at?: string | null;
};
export type Offering = {
  offering_id: number;
  section_code: string;
  program_code?: string;
  course_code: string;
  course_title: string;
  course_category?: string;
  instructor_name: string | null;
  schedule_published: boolean | number;
  lecture_minutes: number | null;
  laboratory_minutes: number | null;
  source_reference: string | null;
  term_start?: string;
  term_end?: string;
};
export type ScheduleMeeting = { meeting_id?: number; offering_id: number; session_type: string | null; day_of_week: string; start_time: string; end_time: string; room: string };

export function offeringProgramCode(offering: Pick<Offering, "program_code" | "section_code">): string {
  if (offering.program_code?.trim()) return offering.program_code.trim();
  const match = offering.section_code.trim().match(/^(.+?)-\d+[A-Z]$/i);
  return match ? match[1] : "";
}

export function effectiveSessionCategory(offering: Pick<Offering, "course_category" | "course_code">, sessionType: string | null): string {
  if (sessionType === "laboratory") return "Laboratory";
  if (offering.course_category?.trim()) return offering.course_category.trim();
  const upper = offering.course_code.trim().toUpperCase();
  if (["GNED", "NSTP", "PATHFIT", "CVSU"].some(prefix => upper.startsWith(prefix))) return "GNED";
  return "Major";
}

export function roomEligibilityIssue(room: Room, offering: Pick<Offering, "program_code" | "section_code" | "course_category" | "course_code">, sessionType: string | null): string | null {
  if (sessionType === "laboratory" && !Number(room.is_laboratory)) {
    return "laboratory sessions require a laboratory room.";
  }
  const allowedPrograms = room.allowed_programs ?? [];
  const programCode = offeringProgramCode(offering);
  if (allowedPrograms.length > 0 && programCode && !allowedPrograms.some(p => p.toLowerCase() === programCode.toLowerCase())) {
    return `room ${room.room_number} only allows programs [${allowedPrograms.join(", ")}] (offering is ${programCode}).`;
  }
  const allowedCategories = room.allowed_course_categories ?? [];
  const neededCategory = effectiveSessionCategory(offering, sessionType);
  if (allowedCategories.length > 0 && !allowedCategories.some(c => c.toLowerCase() === neededCategory.toLowerCase())) {
    return `room ${room.room_number} only allows categories [${allowedCategories.join(", ")}] (session requires ${neededCategory}).`;
  }
  return null;
}

export function minutesOf(value: string): number {
  if (!/^([01]\d|2[0-3]):[0-5]\d(?::00)?$/.test(value)) return NaN;
  const [h, m] = value.split(":").map(Number);
  return h * 60 + m;
}
export function displayTime(value: string | null | undefined): string {
  if (!value) return "—";
  const time = value.includes(" ") ? value.split(" ")[1] : value;
  const minutes = minutesOf(time.slice(0, 5));
  if (!Number.isFinite(minutes)) return "—";
  const hours = Math.floor(minutes / 60);
  return `${hours % 12 || 12}:${String(minutes % 60).padStart(2, "0")} ${hours < 12 ? "AM" : "PM"}`;
}
export function displayDay(day: string): string { return day.charAt(0).toUpperCase() + day.slice(1); }
export function durationLabel(minutes: number): string {
  return `${Math.floor(minutes / 60)}h${minutes % 60 ? ` ${minutes % 60}m` : ""}`;
}
export function scheduleTotals(rows: ScheduleMeeting[]) {
  const totals = { lecture: 0, laboratory: 0 };
  for (const row of rows) {
    const duration = minutesOf(row.end_time) - minutesOf(row.start_time);
    if ((row.session_type === "lecture" || row.session_type === "laboratory") && Number.isFinite(duration) && duration > 0) totals[row.session_type] += duration;
  }
  return totals;
}

// Immediate guidance for the editor. The server remains authoritative, including
// conflicts across overlapping academic terms and simultaneous requests.
export function scheduleDraftIssues(offering: Offering, instructor: string, rows: ScheduleMeeting[], rooms: Room[], offerings: Offering[], meetings: ScheduleMeeting[]): string[] {
  const issues: string[] = [];
  if (offering.lecture_minutes == null || offering.laboratory_minutes == null) issues.push("Course contact hours are missing. Update them in the course catalog.");
  if (!instructor.trim()) issues.push("Assign an instructor.");
  if (!rows.length) issues.push("Add the complete weekly lecture and laboratory sessions.");
  const totals = scheduleTotals(rows);
  for (const type of ["lecture", "laboratory"] as const) {
    const required = offering[type === "lecture" ? "lecture_minutes" : "laboratory_minutes"];
    if (required != null && totals[type] !== Number(required)) issues.push(`${displayDay(type)} total: ${durationLabel(totals[type])} of ${durationLabel(Number(required))} required.`);
  }
  const published = new Map(offerings.filter(o => Number(o.schedule_published)).map(o => [Number(o.offering_id), o]));
  rows.forEach((row, index) => {
    const name = `Session ${index + 1}`;
    const start = minutesOf(row.start_time); const end = minutesOf(row.end_time);
    if (!scheduleDays.some(d => d === row.day_of_week)) issues.push(`${name}: choose a valid day.`);
    if (!["lecture", "laboratory"].includes(row.session_type ?? "")) issues.push(`${name}: choose lecture or laboratory.`);
    if (!Number.isFinite(start) || !Number.isFinite(end)) issues.push(`${name}: enter start and end times.`);
    else if (start < 420 || end > 1080 || end <= start) issues.push(`${name}: use a positive time range between 7:00 AM and 6:00 PM.`);
    const room = rooms.find(r => r.room_number === row.room);
    if (!room) issues.push(`${name}: choose a registered room.`);
    else {
      const eligibility = roomEligibilityIssue(room, offering, row.session_type);
      if (eligibility) issues.push(`${name}: ${eligibility}`);
    }
    for (const other of rows.slice(0, index)) {
      if (row.day_of_week === other.day_of_week && start < minutesOf(other.end_time) && end > minutesOf(other.start_time)) issues.push(`${name}: overlaps another session in this offering.`);
    }
    for (const other of meetings) {
      const target = published.get(Number(other.offering_id));
      if (!target || Number(other.offering_id) === Number(offering.offering_id) || row.day_of_week !== other.day_of_week || !(start < minutesOf(other.end_time) && end > minutesOf(other.start_time))) continue;
      if (target.term_start && target.term_end && offering.term_start && offering.term_end && (target.term_end < offering.term_start || target.term_start > offering.term_end)) continue;
      const normalize = (s: string) => s.trim().toLocaleLowerCase();
      const detail = `${target.course_code} · ${target.section_code} (${displayDay(other.day_of_week)}, ${displayTime(other.start_time)}–${displayTime(other.end_time)})`;
      if (normalize(other.room) === normalize(row.room)) issues.push(`${name}: room conflict with ${detail}.`);
      const sharedNstp = normalize(offering.course_code).startsWith("nstp") && normalize(target.course_code) === normalize(offering.course_code);
      if (!sharedNstp && normalize(target.instructor_name ?? "") === normalize(instructor) && instructor.trim()) issues.push(`${name}: instructor conflict with ${detail}.`);
      if (normalize(target.section_code) === normalize(offering.section_code)) issues.push(`${name}: section conflict with ${detail}.`);
    }
  });
  return [...new Set(issues)];
}

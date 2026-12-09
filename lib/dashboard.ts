export type DashboardAcademic = {
  academic_year_start: number | null;
  semester: number | null;
  course_enrollment_status: "ongoing" | "closed";
  admission_status: "ongoing" | "closed";
  grade_submission_open: boolean;
  term_id: number | null;
};

export type StudentTodayClass = {
  course_code: string;
  course_name: string;
  session_type: string;
  start_time: string;
  end_time: string;
  room: string;
  instructor_name: string | null;
};

export type StudentDashboardNotification = {
  notification_id: number;
  title: string;
  message: string;
  created_at: string;
  seen_at: string | null;
};

export type StudentDashboardSummary = {
  student_number: string | null;
  year_level: number | null;
  program_code: string | null;
  program_name: string | null;
  enrolled_courses: number;
  enrolled_credits: number;
  passed_courses: number;
  passed_credits: number;
  unresolved_issues: number;
  attendance: {
    total: number;
    present: number;
    late: number;
    absent: number;
    excused: number;
    rate: number | null;
  };
  face_status: "active" | "revoked" | "not_enrolled";
  unread_notifications: number;
  today_day: string;
  today_classes: StudentTodayClass[];
  recent_notifications: StudentDashboardNotification[];
};

export type RegistrarDashboardSummary = {
  pending_applications: number;
  revision_applications: number;
  approved_applications: number;
  pending_edit_requests: number;
  active_students: number;
  unassigned_students: number;
  confirmed_students: number;
  active_sections: number;
  term_enrollments_total: number;
  term_enrollments_graded: number;
  term_enrollments_ungraded: number;
  term_offerings_total: number;
  term_offerings_scheduled: number;
  term_offerings_unscheduled: number;
  term_offerings_no_instructor: number;
  today_attendance: {
    total: number;
    present: number;
    late: number;
    absent: number;
    excused: number;
  };
  recent_applications: {
    request_id: number;
    full_name: string;
    program_code: string;
    created_at: string;
    request_status: string;
  }[];
};

export type AdminDashboardSummary = {
  active_students: number;
  unassigned_students: number;
  confirmed_students: number;
  irregular_students: number;
  programs_count: number;
  courses_count: number;
  active_sections_count: number;
  instructors_count: number;
  rooms_total: number;
  rooms_labs: number;
  rooms_with_kiosk_key: number;
  term_offerings_total: number;
  term_offerings_scheduled: number;
  term_offerings_unscheduled: number;
  term_offerings_no_instructor: number;
  face_enrolled_active: number;
  active_kiosks: number;
  attendance_total: number;
  attendance_present: number;
  attendance_late: number;
  attendance_absent: number;
  attendance_excused: number;
  attendance_rate: number | null;
  pending_applications: number;
  revision_applications: number;
  pending_edit_requests: number;
  program_breakdown: {
    program_id: string;
    program_code: string;
    program_name: string;
    students: number;
    sections: number;
    confirmed: number;
  }[];
  recent_audit: {
    audit_id: number;
    action: string;
    actor_name: string;
    created_at: string;
  }[];
};

export type DashboardPayload = {
  role: "student" | "registrar" | "admin";
  academic: DashboardAcademic;
  student?: StudentDashboardSummary;
  registrar?: RegistrarDashboardSummary;
  admin?: AdminDashboardSummary;
};

export function formatDashboardTime(time: string): string {
  const [hStr, mStr] = time.split(":");
  const h = Number(hStr);
  if (Number.isNaN(h)) return time;
  const period = h >= 12 ? "PM" : "AM";
  const hour12 = h % 12 || 12;
  return `${hour12}:${mStr ?? "00"} ${period}`;
}

export function formatDashboardTimestamp(value: string): string {
  const normalized = value.includes("T") ? value : value.replace(" ", "T") + "+08:00";
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString("en-PH", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Manila",
  });
}

export function formatAuditAction(action: string): string {
  const map: Record<string, string> = {
    academic_settings_changed: "Updated academic configuration",
    section_deleted: "Deleted section & offerings",
    section_student_dropped: "Dropped student from section",
    registrar_prepare: "Prepared section offerings",
    registrar_offering: "Updated course offering",
    registrar_result: "Recorded prior academic result",
    registrar_threshold: "Updated credit threshold policy",
    grade_submitted: "Submitted course grade",
    grade_corrected: "Corrected grade history",
    grade_removed: "Removed historical grade",
    student_confirmed: "Confirmed term enrollment",
    student_conditional_confirmed: "Added conditional course",
  };
  return map[action] ?? action.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}

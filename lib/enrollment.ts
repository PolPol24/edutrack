export type EnrollmentCourse = {
  course_id: number; course_code: string; course_title: string; credits: number;
  is_retake: boolean; offering_id: number | null; teaching_section: string | null;
  instructor_name?: string | null;
  reasons: { code: string; message: string }[];
};
export type EnrollmentPlan = {
  term_id: number; academic_year: string; semester: number; section_id: number; section: string;
  approved: EnrollmentCourse[]; retakes: EnrollmentCourse[]; dropped?: EnrollmentCourse[]; blocked: EnrollmentCourse[];
  completed: EnrollmentCourse[]; advance_options?: EnrollmentCourse[]; advance_course?: EnrollmentCourse | null;
  total_credits: number; plan_hash: string;
};
export type EnrollmentReceipt = { submission_id: number; confirmed_at: string; plan: EnrollmentPlan; active_course_ids: number[]; active_credits: number };
export type ConditionalEnrollmentReview = {
  courses: EnrollmentCourse[]; blocked: EnrollmentCourse[]; completed: EnrollmentCourse[];
  held_ids: number[]; plan_hash: string;
};
export type EnrollmentContext = {
  available: boolean; message: string | null;
  term: { term_id: number; academic_year_start: number; semester: number } | null;
  student: { section_id: number | null; program_code: string; section_year: number; section_letter: string };
  receipt: EnrollmentReceipt | null;
  conditional: ConditionalEnrollmentReview | null;
};
export const semesterLabel = (semester: number) => semester === 1 ? "First semester" : semester === 2 ? "Second semester" : "Midyear";
export async function enrollmentRequest<T>(url: string, body?: object): Promise<T> {
  const response = await fetch(url, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { cache: "no-store" });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new Error(result?.error ?? "Enrollment is temporarily unavailable. Please retry.");
  return result;
}

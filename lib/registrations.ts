import config from "@/config/registration.json";
import type { ApplicationStatus } from "@/lib/session";
export type { ApplicationStatus } from "@/lib/session";

export type Field = {
  key: string;
  label: string;
  type?: string;
  required?: boolean;
  maxLength?: number;
  min?: string;
  autoComplete?: string;
  options?: string[];
};

export type FileField = { key: string; label: string; format: string; maxMb: number; minPhotoPixels?: number };

export const registrationGroups: { title: string; fields: Field[] }[] = config.groups;
export const programChoiceFields: Field[] = config.programChoices;
export const strandLabels: Record<string, string> = config.strandLabels;
export const studentProfileGroups = [
  { title: "Enrollment", fields: [{ key: "program_id", label: "Enrolled program" }] },
  ...registrationGroups,
  { title: "Previous school record", fields: [{ key: "high_school", label: "High school" }, { key: "high_school_year_graduated", label: "Graduation year" }] },
];
export const registrationFiles: FileField[] = config.files;
export const registrationLabels = Object.fromEntries(
  [...registrationGroups.flatMap((group) => group.fields), ...registrationFiles].map(({ key, label }) => [key, label]),
);

export type Program = { program_id: string; program_code: string; program_name: string };
export const applicationStatusLabels: Record<ApplicationStatus, string> = {
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
  revision_required: "Needs revision",
};
export type ApplicationFile = { file_id: number; file_kind: string; original_name: string; mime_type: string };
export type Application = {
  request_id: number;
  first_name: string;
  last_name: string;
  date_of_birth: string;
  email: string;
  phone: string;
  program_id: string;
  program_code: string;
  program_name: string;
  program_choices: Program[];
  year_level: number;
  request_status: ApplicationStatus;
  review_note: string | null;
  revision_reasons: string[];
  revision_number: number;
  created_at: string;
  reviewed_at: string | null;
  student_number: string | null;
  school_email: string | null;
  can_reset_password: boolean;
  application_details: Record<string, string>;
  files: ApplicationFile[];
};
export type IssuedCredentials = { studentNumber: string | null; schoolEmail: string; temporaryPassword: string };
export type StudentApplication = Omit<Application, "review_note" | "revision_reasons" | "can_reset_password">;
export type RevisionApplication = StudentApplication & Pick<Application, "revision_reasons">;

export function registrationValues(application: StudentApplication): Record<string, string> {
  return {
    ...application.application_details,
    first_name: application.first_name,
    last_name: application.last_name,
    date_of_birth: application.date_of_birth,
    email: application.email,
    phone: application.phone,
    program_id: application.program_id,
  };
}

export function registrationDisplayValues(application: StudentApplication): Record<string, string> {
  const values = registrationValues(application);
  return {
    ...values,
    senior_high_school: formatSeniorHighSchool(values.senior_high_school, values.shs_strand, values.shs_strand_other),
    date_of_birth: applicationDate(application.date_of_birth),
    program_id: application.program_code + " · " + application.program_name + " · Year " + application.year_level,
  };
}

export function formatSeniorHighSchool(school?: string, strand?: string, other?: string) {
  const label = strand === "Other" ? other : strand;
  return school && label ? school + " (" + label + ")" : school || "—";
}

export function applicationNumber(id: number) {
  return "REG-" + String(id).padStart(6, "0");
}

export function applicationDate(value: string) {
  return new Date(value.slice(0, 10) + "T00:00:00+08:00").toLocaleDateString("en-PH", {
    year: "numeric", month: "short", day: "numeric", timeZone: "Asia/Taipei",
  });
}

export async function registrationRequest<T>(search = "", init?: RequestInit): Promise<T> {
  const response = await fetch("/api/applications" + search, init);
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload) {
    throw new Error(payload?.error ?? "Applications are temporarily unavailable. Try again.");
  }
  return payload;
}

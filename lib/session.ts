export const roles = ["student", "registrar", "admin"] as const;
export type Role = (typeof roles)[number];
export const applicationStatuses = ["pending", "approved", "rejected", "revision_required"] as const;
export type ApplicationStatus = (typeof applicationStatuses)[number];
export type Viewer = {
  id: number;
  name: string;
  role: Role;
  mustChangePassword: boolean;
  applicationStatus: ApplicationStatus | null;
  enrolledProgram?: string | null;
  enrolledSection?: string | null;
  isIrregular: boolean;
  revisionReasons: string[];
};

export function isRestrictedApplicant(user: Viewer) {
  return user.role === "student" && user.applicationStatus !== null && user.applicationStatus !== "approved";
}

export const roleLabels: Record<Role, string> = {
  student: "Student",
  registrar: "Registrar",
  admin: "Administrator",
};

export function isRole(value: unknown): value is Role {
  return roles.some((role) => role === value);
}

export function dashboardPath(role: Role) {
  return "/" + role + "/dashboard";
}

export function signInDestination(user: Pick<Viewer, "role" | "mustChangePassword">) {
  return user.mustChangePassword ? "/change-password" : dashboardPath(user.role);
}

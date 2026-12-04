export const roles = ["student", "registrar", "admin"] as const;
export type Role = (typeof roles)[number];
export type Viewer = { id: number; name: string; role: Role };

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

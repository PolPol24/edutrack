import { registrationGroups } from "@/lib/registrations";

export const profileEditFields = registrationGroups.flatMap(({ fields }) => fields).filter(({ key }) => key !== "program_id");
export const editStatuses = ["pending", "granted", "rejected"] as const;
export type EditStatus = (typeof editStatuses)[number];
export type ProfileEditRequest = {
  edit_request_id: number;
  full_name: string;
  student_number: string | null;
  created_at: string;
  status: EditStatus;
  rejection_reason?: string | null;
  changes: { field: string; before: string; after: string }[];
};
export type EditRequestsPage = { requests: ProfileEditRequest[]; hasMore: boolean };

export async function profileEditRequest<T>(search = "", init?: RequestInit): Promise<T> {
  const response = await fetch("/api/profile-edit-requests" + search, init);
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new Error(result?.error ?? "Edit requests are temporarily unavailable.");
  return result;
}

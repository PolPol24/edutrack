import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { applicationStatuses, isRestrictedApplicant, isRole, signInDestination, type Role, type Viewer } from "@/lib/session";

const cookieName = "edutrack_rebuild_session";

export function atlasServerFetch(endpoint: string) {
  const session = cookies().get(cookieName)?.value;
  if (!session || !/^[A-Za-z0-9,-]{1,256}$/.test(session)) return null;
  return fetch("http://127.0.0.1:8085/" + endpoint, {
    cache: "no-store",
    headers: { Cookie: cookieName + "=" + session },
    signal: AbortSignal.timeout(5000),
  });
}

export async function getViewer(): Promise<Viewer | null> {
  const response = await atlasServerFetch("session.php");
  if (!response) return null;
  if (response.status === 401) return null;
  if (!response.ok) throw new Error("Sign-in is temporarily unavailable.");

  const { user } = await response.json();
  if (!user || !isRole(user.role) || typeof user.id !== "number" || typeof user.name !== "string" ||
    typeof user.mustChangePassword !== "boolean" || typeof user.isIrregular !== "boolean" ||
    (user.applicationStatus !== null && !applicationStatuses.some((status) => status === user.applicationStatus)) ||
    !Array.isArray(user.revisionReasons) || !user.revisionReasons.every((reason: unknown) => typeof reason === "string")) {
    throw new Error("Invalid session response.");
  }
  return user;
}

export async function requirePortalRole(role: Role, allowApplicant = false): Promise<Viewer> {
  const user = await getViewer();
  if (!user) redirect("/");
  if (user.role !== role || user.mustChangePassword || (!allowApplicant && isRestrictedApplicant(user))) {
    redirect(signInDestination(user));
  }
  return user;
}

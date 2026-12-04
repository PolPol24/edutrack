import { cookies } from "next/headers";
import { isRole, type Viewer } from "@/lib/session";

const cookieName = "edutrack_rebuild_session";

export async function getViewer(): Promise<Viewer | null> {
  const session = cookies().get(cookieName)?.value;
  if (!session || !/^[A-Za-z0-9,-]{1,256}$/.test(session)) {
    return null;
  }

  const response = await fetch("http://127.0.0.1:8085/session.php", {
    cache: "no-store",
    headers: { Cookie: cookieName + "=" + session },
  });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error("Sign-in is temporarily unavailable.");

  const { user } = await response.json();
  if (!user || !isRole(user.role) || typeof user.id !== "number" || typeof user.name !== "string") {
    throw new Error("Invalid session response.");
  }
  return user;
}

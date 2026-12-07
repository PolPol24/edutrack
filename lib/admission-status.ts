import "server-only";
export async function admissionStatus(): Promise<"ongoing" | "closed" | "unavailable"> {
 try {
  const response = await fetch("http://127.0.0.1:8085/academic_settings.php?view=public", { cache: "no-store", signal: AbortSignal.timeout(5000) });
  if (!response.ok) return "unavailable";
  const data = await response.json();
  return data.settings?.admission_status === "ongoing" ? "ongoing" : data.settings?.admission_status === "closed" ? "closed" : "unavailable";
 } catch { return "unavailable"; }
}

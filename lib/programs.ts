export async function programRequest<T>(init?: RequestInit): Promise<T> {
  const response = await fetch("/api/programs", init);
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new Error(result?.error ?? "Programs are temporarily unavailable.");
  return result;
}

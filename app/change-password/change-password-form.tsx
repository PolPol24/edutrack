"use client";

import { useState, type FormEvent } from "react";
import { isRole, signInDestination } from "@/lib/session";

const fields = [
  { name: "current_password", label: "Temporary password", autocomplete: "current-password" },
  { name: "new_password", label: "New password", autocomplete: "new-password" },
  { name: "confirm_password", label: "Confirm new password", autocomplete: "new-password" },
] as const;

export default function ChangePasswordForm() {
  const [busy, setBusy] = useState<"change" | "signout" | null>(null);
  const [error, setError] = useState("");

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const currentPassword = form.get("current_password");
    const newPassword = form.get("new_password");
    if (newPassword !== form.get("confirm_password")) {
      setError("Your new passwords do not match.");
      return;
    }
    setError("");
    setBusy("change");
    try {
      const response = await fetch("/api/session", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
      });
      if (response.status === 401) {
        window.location.assign("/");
        return;
      }
      const result = await response.json().catch(() => null);
      if (!response.ok || !isRole(result?.user?.role)) {
        throw new Error(result?.error ?? "Unable to change your password. Try again.");
      }
      window.location.assign(signInDestination(result.user));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to change your password. Try again.");
      setBusy(null);
    }
  }

  async function signOut() {
    setBusy("signout");
    setError("");
    try {
      const response = await fetch("/api/session", { method: "DELETE" });
      if (!response.ok) throw new Error();
      window.location.assign("/");
    } catch {
      setError("Unable to sign out. Try again.");
      setBusy(null);
    }
  }

  return (
    <form onSubmit={changePassword} onChange={() => setError("")} aria-busy={busy !== null} className="space-y-4">
      {fields.map(({ name, label, autocomplete }) => (
        <div key={name}>
          <label htmlFor={name} className="mb-1.5 block text-sm font-medium text-slate-700">{label}</label>
          <input id={name} name={name} type="password" autoComplete={autocomplete} required
            maxLength={name === "current_password" ? 200 : 72} aria-describedby={name === "new_password" ? "password-rules" : undefined}
            className="w-full rounded-xl border bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10" />
          {name === "new_password" && <p id="password-rules" className="mt-1.5 text-xs text-slate-500">Use at least 8 characters.</p>}
        </div>
      ))}
      {error && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2.5 text-sm text-rose-700">{error}</p>}
      <button type="submit" disabled={busy !== null} className="w-full rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60">
        {busy === "change" ? "Saving…" : "Save password and continue"}
      </button>
      <button type="button" onClick={signOut} disabled={busy !== null} className="block w-full rounded px-3 py-2 text-sm font-semibold text-slate-600 hover:text-blue-700 disabled:opacity-60">
        {busy === "signout" ? "Signing out…" : "Sign out"}
      </button>
    </form>
  );
}

"use client";

import { useState, type FormEvent } from "react";
import { dashboardPath, isRole } from "@/lib/session";

export default function SignInForm() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    const form = new FormData(event.currentTarget);
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: form.get("email"), password: form.get("password") }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !isRole(result?.user?.role)) {
        setError(result?.error ?? "Sign-in is temporarily unavailable.");
        setPending(false);
        return;
      }
      window.location.assign(dashboardPath(result.user.role));
    } catch {
      setError("Sign-in is temporarily unavailable.");
      setPending(false);
    }
  }

  return (
    <form className="sign-in-form" onSubmit={signIn} aria-busy={pending}>
      <label htmlFor="email">Email address</label>
      <input id="email" name="email" type="email" autoComplete="username" maxLength={254} required />
      <label htmlFor="password">Password</label>
      <input id="password" name="password" type="password" autoComplete="current-password" maxLength={200} required />
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="primary-button" type="submit" disabled={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}

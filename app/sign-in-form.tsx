"use client";

import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { isRole, signInDestination } from "@/lib/session";

const inputClass = "w-full rounded-xl border border-slate-200 bg-white py-3 pl-11 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10";
const iconClass = "pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400";

export default function SignInForm() {
  const [showPassword, setShowPassword] = useState(false);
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
      window.location.assign(signInDestination(result.user));
    } catch {
      setError("Sign-in is temporarily unavailable.");
      setPending(false);
    }
  }

  return (
    <form className="space-y-5" onSubmit={signIn} onChange={() => setError("")} aria-busy={pending}>
      <div>
        <label htmlFor="email" className="mb-2 block text-sm font-medium text-slate-700">Email address</label>
        <div className="relative">
          <Mail size={18} aria-hidden="true" className={iconClass} />
          <input id="email" name="email" type="email" autoComplete="username" maxLength={254} placeholder="Enter your email" className={inputClass + " pr-4"} required />
        </div>
      </div>
      <div>
        <label htmlFor="password" className="mb-2 block text-sm font-medium text-slate-700">Password</label>
        <div className="relative">
          <LockKeyhole size={18} aria-hidden="true" className={iconClass} />
          <input id="password" name="password" type={showPassword ? "text" : "password"} autoComplete="current-password" maxLength={200} placeholder="Enter your password" className={inputClass + " pr-12"} required />
          <button
            type="button"
            aria-label={showPassword ? "Hide password" : "Show password"}
            onClick={() => setShowPassword((visible) => !visible)}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg p-2 text-slate-500 hover:text-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
          </button>
        </div>
      </div>
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3.5 py-3 text-sm text-red-700">{error}</p>}
      <button type="submit" disabled={pending} className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-600/25 disabled:cursor-wait disabled:opacity-65">
        {pending ? "Signing in…" : <>Sign in <ArrowRight size={17} aria-hidden="true" /></>}
      </button>
      <div className="text-center">
        <Link href="/forgot-password" className="text-sm font-semibold text-blue-600 hover:text-blue-700 hover:underline">
          Forgot Password?
        </Link>
      </div>
    </form>
  );
}

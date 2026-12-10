"use client";

import { ArrowRight, CheckCircle2, Circle, Eye, EyeOff, LockKeyhole, ShieldCheck, UserRound } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";

const inputClass =
  "w-full rounded-xl border border-slate-200 bg-white py-3 pl-11 pr-4 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10";
const iconClass = "pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400";

const PASSWORD_RULES = [
  { id: "length", label: "At least 12 characters", test: (value: string) => value.length >= 12 },
  { id: "upper", label: "At least one uppercase letter (A–Z)", test: (value: string) => /[A-Z]/.test(value) },
  { id: "lower", label: "At least one lowercase letter (a–z)", test: (value: string) => /[a-z]/.test(value) },
  { id: "digit", label: "At least one number (0–9)", test: (value: string) => /[0-9]/.test(value) },
  { id: "symbol", label: "At least one special character (!@#$%^&*…)", test: (value: string) => /[^A-Za-z0-9]/.test(value) },
];

function passwordByteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}

type Step = "request" | "verify" | "reset" | "done";

export default function ForgotPasswordForm() {
  const [step, setStep] = useState<Step>("request");
  const [identifier, setIdentifier] = useState("");
  const [otp, setOtp] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [resending, setResending] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const passwordResults = PASSWORD_RULES.map((rule) => ({ ...rule, passed: rule.test(newPassword) }));
  const passwordScore = passwordResults.filter((rule) => rule.passed).length;
  const isPasswordStrong = passwordScore === PASSWORD_RULES.length && passwordByteLength(newPassword) <= 72;

  async function postOtp<T>(payload: Record<string, unknown>): Promise<T> {
    const response = await fetch("/api/otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data) {
      throw new Error(data?.error ?? "Unable to process your request. Try again.");
    }
    return data as T;
  }

  async function requestOtp(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (pending || resending) return;
    const trimmed = identifier.trim();
    if (!trimmed) {
      setError("Enter your student number or institutional email.");
      return;
    }
    setError("");
    const isResend = step === "verify";
    if (isResend) {
      setResending(true);
    } else {
      setPending(true);
    }
    try {
      const result = await postOtp<{ message: string }>({
        action: "request_password_reset_otp",
        identifier: trimmed,
      });
      setNotice(result.message);
      setOtp("");
      setStep("verify");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to send verification code.");
    } finally {
      setPending(false);
      setResending(false);
    }
  }

  async function verifyOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const trimmedOtp = otp.trim();
    if (!/^\d{6}$/.test(trimmedOtp)) {
      setError("Enter the 6-digit verification code.");
      return;
    }
    setError("");
    setPending(true);
    try {
      const result = await postOtp<{ reset_token: string; message: string }>({
        action: "verify_password_reset_otp",
        identifier: identifier.trim(),
        otp: trimmedOtp,
      });
      setResetToken(result.reset_token);
      setNotice(result.message);
      setStep("reset");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The verification code is invalid or has expired.");
    } finally {
      setPending(false);
    }
  }

  async function resetPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (!isPasswordStrong) {
      setError(
        "Choose a strong password of at least 12 characters (max 72 bytes) with uppercase, lowercase, a number, and a special character.",
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Your new passwords do not match.");
      return;
    }
    setError("");
    setPending(true);
    try {
      const result = await postOtp<{ message: string }>({
        action: "reset_password",
        reset_token: resetToken,
        new_password: newPassword,
      });
      setNotice(result.message);
      setStep("done");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to reset your password.");
    } finally {
      setPending(false);
    }
  }

  if (step === "done") {
    return (
      <div className="space-y-5">
        <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden="true" />
          <div>
            <p className="font-semibold">Password reset complete</p>
            <p className="mt-1 leading-6">{notice || "Your password has been updated and all existing sessions have been signed out."}</p>
          </div>
        </div>
        <Link
          href="/"
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700"
        >
          Continue to sign in <ArrowRight size={17} aria-hidden="true" />
        </Link>
      </div>
    );
  }

  if (step === "reset") {
    return (
      <form className="space-y-4" onSubmit={resetPassword} onChange={() => setError("")} aria-busy={pending}>
        {notice && (
          <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm text-emerald-800">
            {notice}
          </p>
        )}
        <div>
          <label htmlFor="new_password" className="mb-1.5 block text-sm font-medium text-slate-700">New password</label>
          <div className="relative">
            <LockKeyhole size={18} aria-hidden="true" className={iconClass} />
            <input
              id="new_password"
              name="new_password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              minLength={12}
              maxLength={72}
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              placeholder="At least 12 characters"
              className={inputClass + " pr-12"}
              required
            />
            <button
              type="button"
              aria-label={showPassword ? "Hide password" : "Show password"}
              onClick={() => setShowPassword((visible) => !visible)}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg p-2 text-slate-500 hover:text-slate-700"
            >
              {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
            </button>
          </div>
          <p className="mt-1.5 text-xs text-slate-500">All existing sessions will be signed out after resetting your password.</p>
        </div>

        <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/80 p-4">
          <div className="flex items-center justify-between gap-2 text-xs font-semibold">
            <span className="text-slate-700">Strong password guidelines</span>
            <span
              className={
                newPassword.length === 0
                  ? "text-slate-400"
                  : passwordScore === 5
                    ? "text-emerald-700"
                    : passwordScore >= 3
                      ? "text-amber-700"
                      : "text-rose-700"
              }
            >
              {newPassword.length === 0
                ? "Not entered"
                : passwordScore === 5
                  ? "Strong"
                  : passwordScore === 4
                    ? "Good"
                    : passwordScore >= 2
                      ? "Fair"
                      : "Weak"}
            </span>
          </div>
          <div className="grid grid-cols-5 gap-1.5" aria-hidden="true">
            {PASSWORD_RULES.map((rule, index) => (
              <div
                key={rule.id}
                className={
                  "h-1.5 rounded-full transition-colors " +
                  (index < passwordScore
                    ? passwordScore === 5
                      ? "bg-emerald-500"
                      : passwordScore >= 3
                        ? "bg-amber-500"
                        : "bg-rose-500"
                    : "bg-slate-200")
                }
              />
            ))}
          </div>
          <ul className="space-y-1.5 text-xs">
            {passwordResults.map((rule) => (
              <li
                key={rule.id}
                className={"flex items-center gap-2 " + (rule.passed ? "font-medium text-emerald-700" : "text-slate-600")}
              >
                {rule.passed ? (
                  <CheckCircle2 size={14} aria-hidden="true" className="shrink-0 text-emerald-600" />
                ) : (
                  <Circle size={14} aria-hidden="true" className="shrink-0 text-slate-400" />
                )}
                <span>{rule.label}</span>
              </li>
            ))}
          </ul>
          {passwordByteLength(newPassword) > 72 && (
            <p role="alert" className="text-xs font-medium text-rose-700">
              Password is too long (maximum 72 bytes).
            </p>
          )}
        </div>

        <div>
          <label htmlFor="confirm_password" className="mb-1.5 block text-sm font-medium text-slate-700">Confirm new password</label>
          <div className="relative">
            <LockKeyhole size={18} aria-hidden="true" className={iconClass} />
            <input
              id="confirm_password"
              name="confirm_password"
              type={showConfirmPassword ? "text" : "password"}
              autoComplete="new-password"
              minLength={12}
              maxLength={72}
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              placeholder="Re-enter your new password"
              className={inputClass + " pr-12"}
              required
            />
            <button
              type="button"
              aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
              onClick={() => setShowConfirmPassword((visible) => !visible)}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg p-2 text-slate-500 hover:text-slate-700"
            >
              {showConfirmPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
            </button>
          </div>
          {confirmPassword.length > 0 && (
            <p className={"mt-1.5 text-xs font-medium " + (newPassword === confirmPassword ? "text-emerald-700" : "text-rose-700")}>
              {newPassword === confirmPassword ? "Passwords match." : "Passwords do not match."}
            </p>
          )}
        </div>
        {error && <p role="alert" className="rounded-lg bg-red-50 px-3.5 py-3 text-sm text-red-700">{error}</p>}
        <button
          type="submit"
          disabled={pending}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-wait disabled:opacity-65"
        >
          {pending ? "Resetting password…" : <>Reset password <ArrowRight size={17} aria-hidden="true" /></>}
        </button>
      </form>
    );
  }

  if (step === "verify") {
    return (
      <form className="space-y-4" onSubmit={verifyOtp} onChange={() => setError("")} aria-busy={pending || resending}>
        {notice && (
          <p className="rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-3 text-sm text-blue-900">
            {notice}
          </p>
        )}
        <div>
          <label htmlFor="otp" className="mb-1.5 block text-sm font-medium text-slate-700">6-digit verification code</label>
          <div className="relative">
            <ShieldCheck size={18} aria-hidden="true" className={iconClass} />
            <input
              id="otp"
              name="otp"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              value={otp}
              onChange={(event) => setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="Enter 6-digit code"
              className={inputClass + " tracking-[0.25em] font-mono"}
              required
            />
          </div>
          <p className="mt-1.5 text-xs text-slate-500">Codes expire in 5 minutes and allow up to 3 attempts.</p>
        </div>
        {error && <p role="alert" className="rounded-lg bg-red-50 px-3.5 py-3 text-sm text-red-700">{error}</p>}
        <button
          type="submit"
          disabled={pending || resending}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-wait disabled:opacity-65"
        >
          {pending ? "Verifying…" : <>Verify code <ArrowRight size={17} aria-hidden="true" /></>}
        </button>
        <div className="flex items-center justify-between pt-1 text-xs">
          <button
            type="button"
            disabled={pending || resending}
            onClick={() => void requestOtp()}
            className="font-semibold text-blue-600 hover:underline disabled:opacity-50"
          >
            {resending ? "Sending…" : "Resend verification code"}
          </button>
          <button
            type="button"
            disabled={pending || resending}
            onClick={() => {
              setStep("request");
              setOtp("");
              setError("");
              setNotice("");
            }}
            className="font-medium text-slate-500 hover:text-slate-700 hover:underline"
          >
            Change account
          </button>
        </div>
      </form>
    );
  }

  return (
    <form className="space-y-5" onSubmit={requestOtp} onChange={() => setError("")} aria-busy={pending}>
      <div>
        <label htmlFor="identifier" className="mb-2 block text-sm font-medium text-slate-700">
          Student Number or Institutional Email
        </label>
        <div className="relative">
          <UserRound size={18} aria-hidden="true" className={iconClass} />
          <input
            id="identifier"
            name="identifier"
            type="text"
            autoComplete="username"
            maxLength={254}
            value={identifier}
            onChange={(event) => setIdentifier(event.target.value)}
            placeholder="e.g. 202600001 or jdelacruz@edutrack.edu"
            className={inputClass}
            required
          />
        </div>
        <p className="mt-1.5 text-xs text-slate-500">
          The code is sent to your verified personal contact email on file, not your institutional email.
        </p>
      </div>
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3.5 py-3 text-sm text-red-700">{error}</p>}
      <button
        type="submit"
        disabled={pending}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-wait disabled:opacity-65"
      >
        {pending ? "Sending code…" : <>Send verification code <ArrowRight size={17} aria-hidden="true" /></>}
      </button>
    </form>
  );
}

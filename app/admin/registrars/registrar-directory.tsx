"use client";

import { CheckCircle2, Circle, Eye, EyeOff, PencilLine, Plus, Search, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import SuccessToast, { prepareToastSound } from "@/components/success-toast";

type RegistrarAccount = {
  user_id: number;
  full_name: string;
  email: string;
  account_status: "active" | "suspended";
  created_at: string;
  applications_reviewed: number;
  edits_reviewed: number;
};

type Action =
  | { kind: "add" }
  | { kind: "edit"; registrar: RegistrarAccount }
  | { kind: "delete"; registrar: RegistrarAccount };

const fieldClass =
  "mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100";
const primaryClass =
  "inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50";
const secondaryClass =
  "inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50";
const dangerClass =
  "inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50";
const dangerSolidClass =
  "inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50";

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

function sanitizeName(value: string): string {
  return value.replace(/[^\p{L}\p{M} .'’-]/gu, "").slice(0, 160);
}

function formatDate(timestamp: string): string {
  const parsed = new Date(timestamp.replace(" ", "T"));
  if (Number.isNaN(parsed.getTime())) return timestamp.slice(0, 10);
  return parsed.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

async function registrarRequest<T>(init?: RequestInit): Promise<T> {
  const response = await fetch("/api/registrars", init);
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    throw new Error(data?.error ?? "Registrar accounts are temporarily unavailable.");
  }
  return data as T;
}

export default function RegistrarDirectory() {
  const [registrars, setRegistrars] = useState<RegistrarAccount[] | null>(null);
  const [query, setQuery] = useState("");
  const [loadError, setLoadError] = useState("");
  const [action, setAction] = useState<Action | null>(null);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"active" | "suspended">("active");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const dismissMessage = useCallback(() => setMessage(""), []);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoadError("");
    try {
      const data = await registrarRequest<{ registrars: RegistrarAccount[] }>({
        signal,
        cache: "no-store",
      });
      if (!signal?.aborted) setRegistrars(data.registrars);
    } catch (reason) {
      if (!signal?.aborted) {
        setLoadError(reason instanceof Error ? reason.message : "Unable to load registrar accounts.");
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  useEffect(() => {
    if (action && !dialog.current?.open) {
      dialog.current?.showModal();
    }
  }, [action]);

  function openAction(next: Action) {
    setError("");
    setPassword("");
    setConfirmPassword("");
    setShowPassword(false);
    setShowConfirmPassword(false);
    if (next.kind === "add") {
      setFullName("");
      setEmail("");
      setStatus("active");
    } else {
      setFullName(next.registrar.full_name);
      setEmail(next.registrar.email);
      setStatus(next.registrar.account_status);
    }
    setAction(next);
  }

  const passwordResults = PASSWORD_RULES.map((rule) => ({ ...rule, passed: rule.test(password) }));
  const passwordScore = passwordResults.filter((rule) => rule.passed).length;
  const isPasswordStrong = passwordScore === PASSWORD_RULES.length && passwordByteLength(password) <= 72;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!action || busy) return;
    setError("");

    if (action.kind === "add" || action.kind === "edit") {
      const cleanedName = fullName.trim();
      const cleanedEmail = email.trim().toLowerCase();
      if (!cleanedName) {
        setError("Enter the registrar’s full name.");
        return;
      }
      if (!cleanedEmail || !cleanedEmail.includes("@")) {
        setError("Enter a valid email address.");
        return;
      }
      const needsPassword = action.kind === "add" || password.length > 0 || confirmPassword.length > 0;
      if (needsPassword) {
        if (!isPasswordStrong) {
          setError(
            "Choose a strong password of at least 12 characters (max 72 bytes) with uppercase, lowercase, a number, and a special character.",
          );
          return;
        }
        if (password !== confirmPassword) {
          setError("Passwords do not match.");
          return;
        }
      }
    }

    prepareToastSound();
    setBusy(true);
    setMessage("");
    try {
      if (action.kind === "add") {
        await registrarRequest({
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            full_name: fullName.trim(),
            email: email.trim().toLowerCase(),
            account_status: status,
            password,
          }),
        });
        setMessage("Registrar account created.");
      } else if (action.kind === "edit") {
        await registrarRequest({
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            user_id: action.registrar.user_id,
            full_name: fullName.trim(),
            email: email.trim().toLowerCase(),
            account_status: status,
            password: password || undefined,
          }),
        });
        setMessage("Registrar account updated.");
      } else {
        await registrarRequest({
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ user_id: action.registrar.user_id }),
        });
        setMessage("Registrar account deleted.");
      }
      dialog.current?.close();
      setAction(null);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to save this registrar account.");
    } finally {
      setBusy(false);
    }
  }

  const searchTerms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const visibleRegistrars = (registrars ?? []).filter((item) => {
    if (!searchTerms.length) return true;
    const text = [item.full_name, item.email, item.account_status].join(" ").toLowerCase();
    return searchTerms.every((term) => text.includes(term));
  });

  const showPasswordGuide = action?.kind === "add" || (action?.kind === "edit" && password.length > 0);

  return (
    <>
      <section className="overflow-hidden rounded-2xl border bg-white" aria-label="Registrar accounts">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b p-4 sm:px-5">
          <label className="block w-full max-w-sm text-sm font-medium text-slate-700">
            Search registrars
            <span className="relative mt-1 block">
              <Search
                size={17}
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
              />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Name, email, or status"
                className={fieldClass + " pl-9"}
              />
            </span>
          </label>
          <button
            type="button"
            disabled={!registrars || busy}
            onClick={() => openAction({ kind: "add" })}
            className={primaryClass}
          >
            <Plus size={17} aria-hidden="true" /> Add registrar
          </button>
        </div>

        {loadError && <p role="alert" className="p-5 text-sm text-rose-700">{loadError}</p>}
        {!registrars && !loadError && <p role="status" className="p-5 text-sm text-slate-600">Loading registrar accounts…</p>}
        {registrars?.length === 0 && (
          <p className="p-5 text-sm text-slate-600">No registrar accounts yet. Select Add registrar to create one.</p>
        )}
        {!!registrars?.length && visibleRegistrars.length === 0 && (
          <p role="status" className="p-5 text-sm text-slate-600">No registrar accounts match your search.</p>
        )}

        {visibleRegistrars.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="bg-slate-50 text-slate-700">
                <tr>
                  <th scope="col" className="px-4 py-3">Registrar</th>
                  <th scope="col" className="px-4 py-3">Email</th>
                  <th scope="col" className="px-4 py-3">Status</th>
                  <th scope="col" className="px-4 py-3">Reviews</th>
                  <th scope="col" className="px-4 py-3">Created</th>
                  <th scope="col" className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {visibleRegistrars.map((item) => (
                  <tr key={item.user_id}>
                    <th scope="row" className="px-4 py-3 font-semibold text-slate-900">
                      {item.full_name}
                    </th>
                    <td className="break-all px-4 py-3 text-slate-600">{item.email}</td>
                    <td className="px-4 py-3">
                      <span
                        className={
                          item.account_status === "active"
                            ? "inline-flex rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800"
                            : "inline-flex rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800"
                        }
                      >
                        {item.account_status === "active" ? "Active" : "Suspended"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {item.applications_reviewed} admission{item.applications_reviewed === 1 ? "" : "s"} ·{" "}
                      {item.edits_reviewed} edit{item.edits_reviewed === 1 ? "" : "s"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">{formatDate(item.created_at)}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => openAction({ kind: "edit", registrar: item })}
                          className={secondaryClass}
                        >
                          <PencilLine size={15} aria-hidden="true" /> Edit
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => openAction({ kind: "delete", registrar: item })}
                          className={dangerClass}
                        >
                          <Trash2 size={15} aria-hidden="true" /> Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <SuccessToast message={message} onDismiss={dismissMessage} />

      <dialog
        ref={dialog}
        aria-labelledby="registrar-dialog-title"
        onClose={() => setAction(null)}
        onCancel={(event) => {
          if (busy) event.preventDefault();
        }}
        className="m-auto max-h-[85vh] w-11/12 max-w-lg overflow-y-auto rounded-2xl bg-white p-0 shadow-2xl backdrop:bg-slate-950/40"
      >
        {action && (
          <form onSubmit={submit} className="space-y-4 p-5 sm:p-6">
            <h2 id="registrar-dialog-title" className="text-lg font-semibold text-slate-900">
              {action.kind === "add"
                ? "Add registrar account"
                : action.kind === "edit"
                  ? "Edit registrar account"
                  : `Delete ${action.registrar.full_name}?`}
            </h2>

            {action.kind === "delete" ? (
              <div className="space-y-2 text-sm text-slate-600">
                <p>
                  This permanently deletes the registrar account for{" "}
                  <strong className="font-semibold text-slate-900">{action.registrar.full_name}</strong> (
                  <span className="font-mono text-xs">{action.registrar.email}</span>).
                </p>
                <p className="text-xs text-slate-500">
                  Previously approved student applications, grades, and student notifications will remain intact.
                </p>
              </div>
            ) : (
              <fieldset disabled={busy} className="space-y-4">
                <label className="block text-sm font-medium text-slate-700">
                  Full name
                  <input
                    name="full_name"
                    type="text"
                    required
                    maxLength={160}
                    placeholder="e.g. Maria Clara Santos"
                    value={fullName}
                    onChange={(event) => setFullName(sanitizeName(event.target.value))}
                    className={fieldClass}
                  />
                  <span className="mt-1 block text-xs font-normal text-slate-500">
                    This name appears on student admission and profile approval notifications.
                  </span>
                </label>

                <label className="block text-sm font-medium text-slate-700">
                  Sign-in email
                  <input
                    name="email"
                    type="email"
                    required
                    maxLength={254}
                    placeholder="e.g. mcsantos@edutrack.edu"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className={fieldClass}
                  />
                </label>

                <label className="block text-sm font-medium text-slate-700">
                  Account status
                  <select
                    name="account_status"
                    value={status}
                    onChange={(event) => setStatus(event.target.value as "active" | "suspended")}
                    className={fieldClass}
                  >
                    <option value="active">Active</option>
                    <option value="suspended">Suspended</option>
                  </select>
                </label>

                <div>
                  <label htmlFor="registrar-password" className="block text-sm font-medium text-slate-700">
                    {action.kind === "add" ? "Password" : "New password (optional)"}
                  </label>
                  <div className="relative">
                    <input
                      id="registrar-password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      required={action.kind === "add"}
                      minLength={action.kind === "add" || password.length > 0 ? 12 : undefined}
                      maxLength={72}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      placeholder={action.kind === "add" ? "At least 12 characters" : "Leave blank to keep current password"}
                      className={fieldClass + " pr-10"}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((visible) => !visible)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-500 hover:text-slate-800"
                    >
                      {showPassword ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
                    </button>
                  </div>
                </div>

                {(action.kind === "add" || password.length > 0 || confirmPassword.length > 0) && (
                  <div>
                    <label htmlFor="registrar-confirm-password" className="block text-sm font-medium text-slate-700">
                      Confirm password
                    </label>
                    <div className="relative">
                      <input
                        id="registrar-confirm-password"
                        name="confirm_password"
                        type={showConfirmPassword ? "text" : "password"}
                        autoComplete="new-password"
                        required
                        minLength={12}
                        maxLength={72}
                        value={confirmPassword}
                        onChange={(event) => setConfirmPassword(event.target.value)}
                        placeholder="Re-enter password"
                        className={fieldClass + " pr-10"}
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((visible) => !visible)}
                        aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-500 hover:text-slate-800"
                      >
                        {showConfirmPassword ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
                      </button>
                    </div>
                    {confirmPassword.length > 0 && (
                      <p
                        className={
                          "mt-1.5 text-xs font-medium " +
                          (password === confirmPassword ? "text-emerald-700" : "text-rose-700")
                        }
                      >
                        {password === confirmPassword ? "Passwords match." : "Passwords do not match."}
                      </p>
                    )}
                  </div>
                )}

                {showPasswordGuide && (
                  <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/80 p-4">
                    <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                      <span className="text-slate-700">Strong password guidelines</span>
                      <span
                        className={
                          password.length === 0
                            ? "text-slate-400"
                            : passwordScore === 5
                              ? "text-emerald-700"
                              : passwordScore >= 3
                                ? "text-amber-700"
                                : "text-rose-700"
                        }
                      >
                        {password.length === 0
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
                          className={
                            "flex items-center gap-2 " +
                            (rule.passed ? "font-medium text-emerald-700" : "text-slate-600")
                          }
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
                    {passwordByteLength(password) > 72 && (
                      <p role="alert" className="text-xs font-medium text-rose-700">
                        Password is too long (maximum 72 bytes).
                      </p>
                    )}
                  </div>
                )}
              </fieldset>
            )}

            {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}

            <div className="flex justify-end gap-2">
              <button type="button" disabled={busy} onClick={() => dialog.current?.close()} className={secondaryClass}>
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className={action.kind === "delete" ? dangerSolidClass : primaryClass}
              >
                {busy
                  ? "Saving…"
                  : action.kind === "add"
                    ? "Create registrar"
                    : action.kind === "edit"
                      ? "Save changes"
                      : "Delete registrar"}
              </button>
            </div>
          </form>
        )}
      </dialog>
    </>
  );
}

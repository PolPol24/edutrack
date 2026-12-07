"use client";

import { ArrowRight, FileUp, ImagePlus, Mail, Phone, UserRound } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import ApplicationRevisionNotice from "@/components/application-revision-notice";
import {
  applicationNumber, registrationFiles, registrationGroups, registrationRequest, registrationValues,
  programChoiceFields, strandLabels, type Field, type FileField, type Program, type RevisionApplication,
} from "@/lib/registrations";

const inputClass = "mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10";
const labelClass = "block text-sm font-medium text-slate-700";
const sectionTitleClass = "bg-slate-950 px-3 py-2 text-sm font-bold uppercase tracking-wide text-white";
const uploadClass = "block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-50 file:px-3 file:py-2 file:font-medium file:text-blue-700 hover:file:bg-blue-100";
const personalRows = [
  { columns: "sm:grid-cols-2 lg:grid-cols-4", keys: ["first_name", "middle_name", "last_name", "name_suffix"] },
  { columns: "sm:grid-cols-2", keys: ["sex", "permanent_address"] },
  { columns: "sm:grid-cols-2", keys: ["phone", "email"] },
  { columns: "sm:grid-cols-2", keys: ["date_of_birth", "place_of_birth"] },
  { columns: "sm:grid-cols-3", keys: ["civil_status", "citizenship", "religion"] },
  { columns: "sm:grid-cols-3", keys: ["height_cm", "weight_kg"] },
  { columns: "sm:grid-cols-2", keys: ["father_name", "father_occupation", "mother_name", "mother_occupation"] },
  { columns: "", keys: ["language_dialect"] },
  { columns: "sm:grid-cols-2", keys: ["emergency_contact_person", "emergency_contact_no"] },
  { columns: "", keys: ["emergency_contact_address"] },
];
const fields = new Map([...registrationGroups.flatMap((group) => group.fields), ...programChoiceFields].map((field) => [field.key, field]));
const photoField = registrationFiles.find((file) => file.key === "application_photo")!;
const receiptField = registrationFiles.find((file) => file.key === "processing_fee_receipt")!;

function RequiredMark() {
  return <span className="ml-1 text-red-600" aria-hidden="true">*</span>;
}

type RegistrationFormProps = { application?: RevisionApplication };

export default function RegistrationForm({ application }: RegistrationFormProps) {
  const [programs, setPrograms] = useState<Program[]>([]);
  const [strand, setStrand] = useState(application?.application_details.shs_strand ?? "");
  const [programLoading, setProgramLoading] = useState(true);
  const [programError, setProgramError] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState("");
  const [receipt, setReceipt] = useState<{ request_id: number; school_email?: string } | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const submission = useRef<HTMLHeadingElement>(null);
  const errorNotice = useRef<HTMLParagraphElement>(null);
  const existingFiles = new Map(application?.files.map((file) => [file.file_kind, file]));
  const existingPhoto = existingFiles.get(photoField.key);
  const preview = photoPreview || (existingPhoto ? "/api/applications?view=revision&file_id=" + existingPhoto.file_id : "");
  const initialValues = application ? registrationValues(application) : {};
  const maximumDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Taipei" }).format(new Date());

  useEffect(() => {
    const controller = new AbortController();
    void registrationRequest<{ programs: Program[] }>("?view=programs", { signal: controller.signal })
      .then(({ programs: available }) => {
        setPrograms(available);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setProgramError(cause instanceof Error ? cause.message : "Unable to load programs.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setProgramLoading(false);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!photo || !["image/jpeg", "image/png"].includes(photo.type)) {
      setPhotoPreview("");
      return;
    }
    const url = URL.createObjectURL(photo);
    setPhotoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  useEffect(() => {
    if (receipt) submission.current?.focus();
  }, [receipt]);

  useEffect(() => {
    if (error) errorNotice.current?.focus();
  }, [error]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setError("");
    const form = new FormData(event.currentTarget);
    const body = new FormData();
    const details = Object.fromEntries([...fields.keys()].map((key) => [key, form.get(key) ?? ""]));
    const choices = programChoiceFields.map(({ key }) => details[key]).filter(Boolean);
    if (details.third_program_id && !details.second_program_id) {
      setError("Select a second choice before choosing a third program.");
      return;
    }
    if (new Set(choices).size !== choices.length) {
      setError("Choose a different program for each preference.");
      return;
    }
    body.append("registration_data", JSON.stringify(details));
    if (application) {
      body.append("revision_number", String(application.revision_number));
    } else {
      const password = String(form.get("password") ?? "");
      if (password !== form.get("confirm_password")) {
        setError("Your passwords do not match.");
        return;
      }
      body.append("password", password);
    }

    for (const field of registrationFiles) {
      const file = form.get(field.key);
      if (!(file instanceof File) || !file.name) {
        if (existingFiles.has(field.key)) continue;
        setError("Upload " + field.label + ".");
        return;
      }
      if (!file.size || file.size > field.maxMb * 1024 * 1024) {
        setError("Upload " + field.label + " up to " + field.maxMb + " MB.");
        return;
      }
      body.append(field.key, file);
    }

    setPending(true);
    try {
      const result = await registrationRequest<{ request_id: number; school_email?: string }>(application ? "?view=revision" : "", { method: "POST", body });
      setReceipt(result);
      if (application) setPhoto(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to submit your application.");
    } finally {
      setPending(false);
    }
  }

  function renderField(key: string, label?: string) {
    const field: Field = fields.get(key)!;
    const required = key === "shs_strand_other" || field.required !== false;
    const common = { id: key, name: key, required, className: inputClass };
    const Icon = key === "phone" ? Phone : key === "email" ? Mail : null;
    return (
      <label key={key} htmlFor={key} className={labelClass}>
        <span>{label ?? field.label}{required && <RequiredMark />}</span>
        {field.type === "program" ? (
          <select key={programLoading ? "loading" : "ready"} {...common} defaultValue={initialValues[key] ?? ""} disabled={!programs.length}>
            <option value="">{programLoading ? "Loading programs…" : "Select a program"}</option>
            {programs.map((program) => <option key={program.program_id} value={program.program_id}>{program.program_code} · {program.program_name}</option>)}
          </select>
        ) : field.options ? (
          <select {...common} defaultValue={initialValues[key] ?? ""} onChange={key === "shs_strand" ? (event) => setStrand(event.target.value) : undefined}>
            <option value="">Select</option>
            {field.options.map((option) => <option key={option} value={option}>{strandLabels[option] ?? option}</option>)}
          </select>
        ) : field.type === "textarea" ? (
          <textarea {...common} defaultValue={initialValues[key] ?? ""} rows={4} maxLength={field.maxLength ?? 300} />
        ) : (
          <div className={Icon ? "relative" : undefined}>
            {Icon && <Icon size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />}
            <input {...common}
              className={inputClass + (Icon ? " pl-9" : "")}
              type={["email", "tel", "date"].includes(field.type ?? "") ? field.type : "text"}
              defaultValue={initialValues[key] ?? ""}
              inputMode={field.type === "year" ? "numeric" : field.type === "decimal" ? "decimal" : undefined}
              pattern={field.type === "year" ? "[0-9]{4}" : undefined}
              placeholder={field.type === "year" ? "YYYY" : key === "name_suffix" ? "Jr., III, IV" : undefined}
              min={field.min}
              max={field.type === "date" ? maximumDate : undefined}
              maxLength={field.type === "year" ? 4 : field.maxLength ?? 300}
              autoComplete={field.autoComplete}
            />
          </div>
        )}
      </label>
    );
  }

  function renderUpload(file: FileField, label = file.label) {
    const current = existingFiles.get(file.key);
    return (
      <>
        <label htmlFor={file.key} className="mb-2 block text-sm font-medium text-slate-700">
          {label}{!current && <RequiredMark />}
        </label>
        <p id={file.key + "-help"} className="mb-3 flex items-center gap-2 text-xs text-slate-500">
          <FileUp size={15} aria-hidden="true" /> {file.format === "pdf" ? "PDF file" : "JPG or PNG image"}, up to {file.maxMb} MB
        </p>
        <input id={file.key} name={file.key} type="file" required={!current}
          aria-describedby={file.key + "-help" + (current ? " " + file.key + "-existing" : "")} className={uploadClass}
          accept={file.format === "pdf" ? ".pdf,application/pdf" : "image/jpeg,image/png,.jpg,.jpeg,.png"}
          onChange={file.key === photoField.key ? (event) => setPhoto(event.target.files?.[0] ?? null) : undefined}
        />
        {current && (
          <p id={file.key + "-existing"} className="mt-2 break-words text-xs text-slate-600">
            Current file <a href={"/api/applications?view=revision&file_id=" + current.file_id + "&download=1"} className="font-medium text-blue-700 underline">{current.original_name}</a>. Choose a new file to replace it.
          </p>
        )}
      </>
    );
  }

  if (receipt) {
    return (
      <div className="p-8 sm:p-10">
        <div className="mb-4 grid h-12 w-12 place-items-center rounded-full bg-emerald-50 text-emerald-700"><UserRound size={22} aria-hidden="true" /></div>
        <h2 ref={submission} tabIndex={-1} className="text-xl font-semibold">{application ? "Application resubmitted" : "Application submitted"}</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">Your application <strong>{applicationNumber(receipt.request_id)}</strong> is waiting for registrar review.</p>
        {receipt.school_email && (
          <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-slate-700">
            <p className="font-medium">Your EduTrack login email</p>
            <p className="mt-1 break-all text-base font-semibold text-slate-900">{receipt.school_email}</p>
            <p className="mt-2">Use this address and the password you just set to check your application status.</p>
          </div>
        )}
        <a href={application ? "/student/dashboard" : "/"} className="mt-6 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700">
          {application ? "Return to dashboard" : "Continue to sign in"} <ArrowRight size={16} aria-hidden="true" />
        </a>
      </div>
    );
  }

  return (
    <form onSubmit={submit} aria-busy={pending} className="space-y-7 p-5 sm:p-8">
      {application && <ApplicationRevisionNotice reasons={application.revision_reasons} />}

      <section className="space-y-4">
        <h2 className={sectionTitleClass}>Personal Data</h2>
        {personalRows.map(({ columns, keys }) => (
          <div key={keys[0]} className={"grid gap-4 " + columns}>
            {keys.map((key) => renderField(key))}
          </div>
        ))}
        {application && <p className="text-sm text-slate-500">You can update your contact email. Continue to sign in with {application.school_email}.</p>}
      </section>

      <section className="space-y-4">
        <h2 className={sectionTitleClass}>Educational Background</h2>
        {[
          ["Elementary", "elementary_school", "elementary_year_graduated"],
          ["Junior High School", "junior_high_school", "junior_high_school_year_graduated"],
          ["Senior High School", "senior_high_school", "senior_high_school_year_graduated"],
          ["Vocational", "vocational", "vocational_year_graduated"],
        ].map(([label, school, year]) => (
          <div key={school} className="grid gap-3 rounded-xl border border-slate-200 p-3 sm:grid-cols-[minmax(0,1fr)_220px]">
            {renderField(school, label)}{renderField(year)}
            {school === "senior_high_school" && renderField("shs_strand")}
            {school === "senior_high_school" && strand === "Other" && renderField("shs_strand_other")}
          </div>
        ))}
      </section>

      <section className="space-y-4">
        <h2 className={sectionTitleClass}>Program Choices</h2>
        <p className="text-sm text-slate-600">Rank up to three different programs. Your first choice is required.</p>
        <div className="grid gap-3 sm:grid-cols-3">
          {programChoiceFields.map(({ key }) => renderField(key))}
        </div>
      </section>

      <section className="space-y-4">
        <h2 className={sectionTitleClass}>Awards and Recognition</h2>
        <div className="space-y-2">
          {[1, 2, 3, 4, 5].map((number) => (
            <label key={number} className="flex items-center gap-3 text-sm text-slate-700">
              <span className="w-5 text-slate-500" aria-hidden="true">{number}</span>
              <input name={"award_" + number} aria-label={"Award or recognition " + number} maxLength={300}
                defaultValue={initialValues["award_" + number] ?? ""}
                className="w-full rounded-md border border-slate-300 px-3 py-2 outline-none focus:border-blue-500" />
            </label>
          ))}
        </div>
        {renderField("special_skills")}
      </section>

      <section className="space-y-4">
        <h2 className={sectionTitleClass}>Character References</h2>
        {[1, 2, 3].map((number) => (
          <div key={number} className="grid gap-3 rounded-xl border border-slate-200 p-3 sm:grid-cols-2">
            {renderField("reference_" + number + "_name")}
            {renderField("reference_" + number + "_contact")}
          </div>
        ))}
      </section>

      <section className="space-y-4 rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
        <div>
          <h2 className="font-semibold text-slate-800">Required freshman documents</h2>
          <p className="mt-1 text-sm leading-5 text-slate-600">Upload one PDF for each required document and your 2×2 applicant photo. The registrar will review them with your application.</p>
        </div>
        {registrationFiles.filter((file) => file.format === "pdf").map((file) => (
          <div key={file.key} className="rounded-xl border border-dashed border-slate-300 bg-white p-4">{renderUpload(file)}</div>
        ))}
        <section className="space-y-3 rounded-xl border border-dashed border-slate-300 bg-white p-4">
          <div>
            <h3 className="font-semibold text-slate-900">2×2 applicant photo<RequiredMark /></h3>
            <p className="mt-1 text-sm leading-5 text-slate-600">Upload a JPG or PNG photo, at least 300×300 pixels and up to 5 MB. The printable application crops the photo to a square.</p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            {preview ? (
              <Image src={preview} alt="Applicant photo preview" width={128} height={128} unoptimized className="h-32 w-32 rounded-lg border border-slate-200 object-cover" />
            ) : (
              <div className="grid h-32 w-32 place-items-center rounded-lg border border-dashed border-slate-300 bg-slate-50 text-slate-400"><ImagePlus size={26} aria-hidden="true" /></div>
            )}
            <div className="min-w-0 flex-1 basis-[220px] rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4">{renderUpload(photoField, "Choose photo")}</div>
          </div>
        </section>
      </section>

      <section className="space-y-4 rounded-2xl border border-amber-300 bg-amber-50 p-4">
        <div>
          <h2 className="font-semibold text-slate-900">Processing fee receipt<RequiredMark /></h2>
          <p className="mt-1 text-sm leading-5 text-slate-700">Upload a sample JPG or PNG screenshot for the ₱75 demo processing fee.</p>
        </div>
        <div className="rounded-xl border border-amber-300 bg-white p-4 text-sm text-slate-700">
          <p><strong>Demo amount</strong> ₱75.00</p>
          <p className="mt-1"><strong>Demo account name</strong> Campus Payment Demo 4827</p>
          <p className="mt-1"><strong>Demo account number</strong> DEMO-0000-0000-0075</p>
          <p className="mt-3 font-semibold text-rose-700">Use a sample screenshot. Do not send money.</p>
        </div>
        <div className="rounded-xl border border-dashed border-amber-400 bg-white p-4">{renderUpload(receiptField, "Screenshot of Processing Fee Receipt")}</div>
      </section>

      {!application && (
        <section className="space-y-4">
          <h2 className={sectionTitleClass}>Sign-in details</h2>
          <p className="text-sm text-slate-600">Choose a password of at least 8 characters. Atlas will show your EduTrack login email after you submit.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <label htmlFor="password" className={labelClass}>Password<RequiredMark />
              <input id="password" name="password" type="password" autoComplete="new-password" minLength={8} maxLength={72} className={inputClass} required />
            </label>
            <label htmlFor="confirm_password" className={labelClass}>Confirm password<RequiredMark />
              <input id="confirm_password" name="confirm_password" type="password" autoComplete="new-password" minLength={8} maxLength={72} className={inputClass} required />
            </label>
          </div>
        </section>
      )}

      {(error || programError) && (
        <p ref={errorNotice} tabIndex={-1} role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error || programError}
        </p>
      )}
      <button disabled={pending || !programs.length} type="submit"
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60">
        {pending ? "Submitting…" : <>{application ? "Resubmit application" : "Submit freshman application"} <ArrowRight size={17} aria-hidden="true" /></>}
      </button>
      {application && <Link className="block text-center text-sm font-medium text-blue-700 hover:underline" href="/student/dashboard">Cancel and return to dashboard</Link>}
    </form>
  );
}


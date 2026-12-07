"use client";

import { Download, PencilLine, Printer } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  applicationDate, applicationNumber, registrationDisplayValues, studentProfileGroups, registrationLabels, registrationRequest, type StudentApplication,
} from "@/lib/registrations";

function studentFileUrl(id: number) {
  return "/api/applications?view=student&file_id=" + id;
}

export default function StudentApplicationForm() {
  const [result, setResult] = useState<{ application: StudentApplication | null } | null>(null);
  const [error, setError] = useState("");
  const sheet = useRef<HTMLElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    void registrationRequest<{ application: StudentApplication | null }>("?view=student", { signal: controller.signal })
      .then(setResult)
      .catch((cause) => {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Unable to load your application.");
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    function preparePrint() {
      const page = sheet.current;
      if (!page) return;
      page.dataset.printLayout = "";
      page.style.removeProperty("--profile-print-scale");
      // A4 height minus the print margins and room for browser rounding.
      const availableHeight = (297 - 20 - 4) * 96 / 25.4;
      if (page.getBoundingClientRect().height <= availableHeight) return;

      let fits = 0;
      let overflows = 1;
      for (let pass = 0; pass < 10; pass++) {
        const scale = (fits + overflows) / 2;
        page.style.setProperty("--profile-print-scale", String(scale));
        if (page.getBoundingClientRect().height <= availableHeight) {
          fits = scale;
        } else {
          overflows = scale;
        }
      }
      if (fits > 0) page.style.setProperty("--profile-print-scale", String(fits));
    }

    function resetPrint() {
      if (!sheet.current) return;
      delete sheet.current.dataset.printLayout;
      sheet.current.style.removeProperty("--profile-print-scale");
    }

    window.addEventListener("beforeprint", preparePrint);
    window.addEventListener("afterprint", resetPrint);
    return () => {
      window.removeEventListener("beforeprint", preparePrint);
      window.removeEventListener("afterprint", resetPrint);
    };
  }, []);

  if (error) return <p role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{error}</p>;
  if (!result) return <p role="status" className="p-4 text-sm text-slate-600">Loading your application…</p>;
  const { application } = result;
  if (!application) return <p className="rounded-xl border bg-white p-5 text-sm text-slate-700">No approved application is linked to this account.</p>;

  const photo = application.files.find((file) => file.file_kind === "application_photo");
  const fields = registrationDisplayValues(application);

  return (
    <>
      <div className="mb-4 flex flex-wrap justify-end gap-2 print:hidden">
        <Link href="/student/profile/edit" className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100">
          <PencilLine size={17} aria-hidden="true" /> Request edit
        </Link>
        <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700">
          <Printer size={17} aria-hidden="true" /> Print or save as PDF
        </button>
      </div>
      <article ref={sheet} className="student-profile-sheet rounded-2xl border bg-white p-5 sm:p-8">
        <header className="mb-6 flex flex-wrap items-start justify-between gap-4 border-b pb-5 print:break-inside-avoid" aria-labelledby="student-application-title">
          <div>
            <p className="text-sm font-semibold text-blue-700">EduTrack University · Student copy</p>
            <h2 id="student-application-title" className="mt-2 text-xl font-semibold">Student information form</h2>
            <p className="mt-2 text-sm text-slate-700">{applicationNumber(application.request_id)} · Submitted {applicationDate(application.created_at)}</p>
            <p className="mt-1 break-words text-sm text-slate-700">Student number {application.student_number} · Sign-in email {application.school_email}</p>
          </div>
          {photo && <Image src={studentFileUrl(photo.file_id)} alt="2×2 applicant photograph" width={104} height={104}
            unoptimized loading="eager" className="h-[104px] w-[104px] rounded-lg border object-cover" />}
        </header>
        {studentProfileGroups.filter((group) => group.fields.some(({ key }) => fields[key])).map((group) => (
          <section key={group.title} className="student-profile-group mb-6">
            <h3 className="rounded bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-950">{group.title}</h3>
            <dl className="mt-3 grid gap-3 sm:grid-cols-2">
              {group.fields.filter(({ key }) => !["shs_strand", "shs_strand_other"].includes(key) && (key !== "name_suffix" || fields[key])).map(({ key, label }) => (
                <div key={key} data-profile-field={key} className="min-w-0 rounded-lg border px-3 py-2">
                  <dt className="text-xs font-medium text-slate-600">{label}</dt>
                  <dd className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-900">{fields[key] ?? "—"}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
        <section className="student-profile-files print:hidden">
          <h3 className="font-semibold text-slate-900">Submitted files</h3>
          <ul className="mt-3 space-y-2">
            {application.files.map((file) => (
              <li key={file.file_id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-sm">
                <div className="min-w-0">
                  <p className="font-medium">{registrationLabels[file.file_kind] ?? file.file_kind}</p>
                  <p className="break-words text-xs text-slate-600">{file.original_name}</p>
                </div>
                <a href={studentFileUrl(file.file_id) + "&download=1"}
                  aria-label={"Download " + (registrationLabels[file.file_kind] ?? file.original_name)}
                  className="inline-flex items-center gap-1.5 font-semibold text-blue-700 hover:underline">
                  <Download size={15} aria-hidden="true" /> Download
                </a>
              </li>
            ))}
          </ul>
        </section>
      </article>
    </>
  );
}

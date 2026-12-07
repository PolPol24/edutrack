import { ArrowRight } from "lucide-react";
import { registrationLabels } from "@/lib/registrations";
import type { ProfileEditRequest } from "@/lib/profile-edits";

export default function ProfileEditChanges({ changes }: Pick<ProfileEditRequest, "changes">) {
  return (
    <dl className="mt-3 divide-y rounded-lg border border-slate-200 bg-slate-50">
      {changes.map(({ field, before, after }) => (
        <div key={field} className="grid gap-1 px-3 py-2.5 text-sm sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] sm:gap-3">
          <dt className="font-medium text-slate-700">{registrationLabels[field] ?? field}</dt>
          <dd className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-2">
            <span className="whitespace-pre-wrap break-words text-slate-600"><span className="sr-only">Current value </span>{before || "—"}</span>
            <ArrowRight size={16} className="mt-0.5 text-slate-500" aria-hidden="true" />
            <span className="whitespace-pre-wrap break-words font-medium text-slate-950"><span className="sr-only">Proposed value </span>{after || "—"}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

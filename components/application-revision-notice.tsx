import type { ReactNode } from "react";

export default function ApplicationRevisionNotice({ reasons, children }: { reasons: string[]; children?: ReactNode }) {
  return (
    <section className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-amber-950" aria-labelledby="revision-notice-title">
      <h2 id="revision-notice-title" className="font-semibold">Your application needs to be revised for the following reasons:</h2>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
        {reasons.map((reason, index) => <li key={index} className="whitespace-pre-wrap break-words">{reason}</li>)}
      </ul>
      {children}
    </section>
  );
}

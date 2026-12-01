import dynamic from "next/dynamic";

const DatabaseReports = dynamic(() => import("@/components/DatabaseReports"), {
  loading: () => <main className="min-h-screen bg-[#f8fafc] p-8 text-sm text-slate-500" aria-live="polite">Loading reports…</main>,
});

export default function Page() {
  return <DatabaseReports role="registrar" />;
}

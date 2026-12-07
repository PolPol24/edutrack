import Link from "next/link";
import { notFound } from "next/navigation";
import PortalPage from "@/components/portal-page";
import { atlasServerFetch, requirePortalRole } from "@/lib/server-session";
import StudentEditor, { type StudentRecord } from "./student-editor";

export default async function EditStudentPage({ params }: { params: { id: string } }) {
  await requirePortalRole("admin");
  if (!/^[1-9]\d*$/.test(params.id)) notFound();
  const response = await atlasServerFetch("students.php?id=" + params.id);
  if (response?.status === 404) notFound();
  const record: StudentRecord | null = response?.ok ? await response.json() : null;

  return (
    <PortalPage role="admin" title="Edit student record" note={record ? "Student number " + record.studentNumber : "Student records"}>
      <Link href="/admin/students" className="mb-4 inline-block text-sm font-semibold text-blue-700 hover:underline">← Back to students</Link>
      {record ? <StudentEditor id={params.id} record={record} /> :
        <p role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-800">Unable to load this student record.</p>}
    </PortalPage>
  );
}

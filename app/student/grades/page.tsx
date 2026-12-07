import PortalPage from "@/components/portal-page";
import { semesterLabel } from "@/lib/enrollment";
import { atlasServerFetch, requirePortalRole } from "@/lib/server-session";

type Result = {
  result_id: number; course_code: string; course_name: string; final_grade: string | null;
  result_status: string; academic_year_start: number; semester: number; instructor_name: string | null;
  year_level: number | null;
};

function GradeTable({ results }: { results: Result[] }) {
  return <div className="overflow-x-auto"><table className="w-full min-w-[520px] text-left text-sm">
    <caption className="sr-only">Course grades and remarks</caption>
    <thead className="border-b bg-slate-50 text-slate-600"><tr><th scope="col" className="p-4">Course code</th><th scope="col" className="p-4">Course name</th><th scope="col" className="p-4">Instructor</th><th scope="col" className="p-4">Grade</th><th scope="col" className="p-4">Remark</th></tr></thead>
    <tbody className="divide-y">{results.map(result => <tr key={result.result_id}>
      <th scope="row" className="p-4 font-semibold">{result.course_code}</th>
      <td className="p-4">{result.course_name}</td>
      <td className="p-4">{result.instructor_name ?? "—"}</td>
      <td className="p-4">{result.final_grade ?? <span className="text-slate-500">Not recorded</span>}</td>
      <td className="p-4 font-medium">{result.result_status.toUpperCase()}</td>
    </tr>)}</tbody>
  </table></div>;
}

function GroupedGrades({ results }: { results: Result[] }) {
  const years = new Map<number, Map<string, Result[]>>();
  for (const result of results) {
    const year = Number(result.year_level);
    const termKey = `${result.academic_year_start}:${result.semester}`;
    const terms = years.get(year) ?? new Map<string, Result[]>();
    const rows = terms.get(termKey) ?? [];
    rows.push(result);
    terms.set(termKey, rows);
    years.set(year, terms);
  }
  const orderedYears = Array.from(years).sort(([a], [b]) => (a || 5) - (b || 5));
  return <div className="max-w-5xl space-y-4">
    {orderedYears.map(([year, terms], index) => <details key={year} open={index === 0} className="overflow-hidden rounded-2xl border bg-white">
      <summary className="cursor-pointer px-5 py-4 text-lg font-semibold">{year ? `Year ${year}` : "Year level unavailable"}</summary>
      <div className="space-y-3 border-t p-4">
        {Array.from(terms, ([key, rows], termIndex) => {
          const { academic_year_start: start, semester } = rows[0];
          return <details key={key} open={termIndex === 0} className="overflow-hidden rounded-xl border">
            <summary className="cursor-pointer px-4 py-3 font-medium">{semesterLabel(Number(semester))} <span className="ml-2 text-sm font-normal text-slate-500">{start}–{Number(start) + 1}</span></summary>
            <div className="border-t"><GradeTable results={rows} /></div>
          </details>;
        })}
      </div>
    </details>)}
  </div>;
}

export default async function StudentGradesPage() {
  await requirePortalRole("student");
  const response = await atlasServerFetch("grades.php?view=student")?.catch(() => null);
  const data: { results: Result[] } | null = response?.ok ? await response.json() : null;
  return <PortalPage role="student" title="Grades" note="View your course results and remarks">
    {!data ? <p role="alert" className="max-w-5xl rounded-2xl border bg-white p-5 text-rose-700">Grades are temporarily unavailable. Please refresh and try again.</p>
      : data.results.length === 0 ? <p className="max-w-5xl rounded-2xl border bg-white p-5 text-slate-600">No course results have been recorded yet.</p>
      : <GroupedGrades results={data.results} />}
  </PortalPage>;
}

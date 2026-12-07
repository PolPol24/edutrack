"""Read only curriculum contact hours and resolve one shared set per Atlas course."""
import hashlib
import json
import sys
from collections import defaultdict
from pathlib import Path

import openpyxl


def hours(value, cell):
    if value is None or value == -1:  # Source uses -1 as an orientation placeholder.
        return 0
    if isinstance(value, bool) or not isinstance(value, (int, float)) or value < 0:
        raise ValueError(f"Unexpected contact hours at {cell}: {value!r}")
    return value


def extract(source, root):
    checklists = json.loads((root / "config/checklists.json").read_text(encoding="utf-8"))
    grouped = defaultdict(list)
    sources = []
    for checklist in checklists:
        path = source / checklist["source_file"]
        digest = hashlib.sha256(path.read_bytes()).hexdigest()
        if digest != checklist["sha256"]:
            raise ValueError(f"Review changed checklist before importing hours: {path.name}")
        workbook = openpyxl.load_workbook(path, read_only=True, data_only=True)
        sheet = workbook["Sheet1"]
        sources.append({"file": path.name, "sha256": digest})
        for course in checklist["courses"]:
            row = course["source_row"]
            if str(sheet.cell(row, 1).value).strip() != course["display_code"]:
                raise ValueError(f"Course moved at {path.name}!A{row}")
            lecture, lab = sheet.cell(row, 4).value, sheet.cell(row, 5).value
            grouped[course["code"]].append({
                "file": path.name, "sheet": "Sheet1", "row": row,
                "source_lecture_hours": lecture, "source_laboratory_hours": lab,
                "lecture_hours": hours(lecture, f"{path.name}!D{row}"),
                "laboratory_hours": hours(lab, f"{path.name}!E{row}"),
            })
        workbook.close()
    courses = []
    for code, rows in sorted(grouped.items()):
        chosen = max(rows, key=lambda r: (r["laboratory_hours"], r["lecture_hours"]))
        pairs = {(r["lecture_hours"], r["laboratory_hours"]) for r in rows}
        courses.append({
            "course_code": code, "lecture_hours": chosen["lecture_hours"],
            "laboratory_hours": chosen["laboratory_hours"],
            "hours_differ": len(pairs) > 1,
            "hours_unspecified": all(r["source_lecture_hours"] is None and r["source_laboratory_hours"] is None for r in rows),
            "sources": rows,
        })
    return {"resolution": "Use the source row with the greatest laboratory hours; break ties with greatest lecture hours. Blank and -1 placeholders become zero. Hours are shared across programs; credits remain independent.",
            "sources": sources, "courses": courses}


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[1]
    result = extract(Path(sys.argv[1]), root)
    target = root / "config/course_contact_hours.json"
    target.write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    labs = sum(course["laboratory_hours"] > 0 for course in result["courses"])
    print(f"Extracted {len(result['courses'])} shared courses: {labs} lecture + lab; {len(result['courses']) - labs} pure lecture.")
    print("Different source hours:", ", ".join(c["course_code"] for c in result["courses"] if c["hours_differ"]))
    print("Both hour columns unspecified:", ", ".join(c["course_code"] for c in result["courses"] if c["hours_unspecified"]))

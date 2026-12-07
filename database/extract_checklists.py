"""Extract curriculum rows only; never import a checklist's student/grade cells."""
import hashlib
import json
import sys
from pathlib import Path

import openpyxl

source = Path(sys.argv[1])
target = Path(__file__).resolve().parents[1] / "config" / "checklists.json"
blocks = {
    "BSCS": [(1, 1, 23, 31), (1, 2, 38, 45), (2, 1, 53, 60), (2, 2, 67, 74),
             (3, 1, 82, 88), (3, 2, 95, 101), (3, 3, 108, 108), (4, 1, 116, 120), (4, 2, 127, 130)],
    "BSIT": [(1, 1, 21, 29), (1, 2, 33, 40), (2, 1, 45, 51), (2, 2, 55, 62),
             (2, 3, 66, 67), (3, 1, 72, 77), (3, 2, 81, 88), (4, 1, 93, 97), (4, 2, 101, 102)],
}
result = []
for program, terms in blocks.items():
    path = source / f"{program}-CHECKLIST.xlsx"
    sheet = openpyxl.load_workbook(path, read_only=True, data_only=True)["Sheet1"]
    courses = []
    for year, semester, start, end in terms:
        for row in range(start, end + 1):
            code, title = sheet.cell(row, 1).value, sheet.cell(row, 2).value
            if not code:
                continue
            canonical = code.strip().upper().replace("FITT ", "PATHFIT ").replace("GED ", "GNED ")
            if program == "BSIT":
                canonical = {"GNED 10": "GNED 11", "GNED 11": "GNED 12", "GNED 12": "GNED 10"}.get(canonical, canonical)
            if program == "BSIT" and code == "ITEC 60":
                title = "Integrated Programming and Technologies 1"
            prerequisite = str(sheet.cell(row, 6).value or "")
            following = sheet.cell(row + 1, 6).value
            if not sheet.cell(row + 1, 1).value and following:
                prerequisite += " " + str(following)
            courses.append(dict(code=canonical, display_code=code.strip(), title=title, year=year,
                                semester=semester, source_row=row, source_credits=sheet.cell(row, 3).value,
                                source_prerequisite=prerequisite))
    result.append(dict(program=program, source_file=path.name,
                       sha256=hashlib.sha256(path.read_bytes()).hexdigest(), courses=courses))
target.write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
print(f"Extracted {sum(len(p['courses']) for p in result)} curriculum rows to {target}")

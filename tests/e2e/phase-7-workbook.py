"""Independent OOXML reader for the single-sheet, literal report contract."""
import json
import re
import sys
from xml.etree import ElementTree
from zipfile import ZipFile

with ZipFile(sys.argv[1]) as book:
    sheets = ElementTree.fromstring(book.read("xl/workbook.xml")).findall(".//{*}sheet")
    if len(sheets) != 1 or sheets[0].get("state", "visible") != "visible":
        raise ValueError("Expected one visible worksheet")
    sheet = ElementTree.fromstring(book.read("xl/worksheets/sheet1.xml"))
    if sheet.findall(".//{*}f") or sheet.findall(".//{*}hyperlink"):
        raise ValueError("Expected literal cells")
    def col_index(letters: str) -> int:
        idx = 0
        for ch in letters:
            idx = idx * 26 + (ord(ch) - 64)
        return idx

    rows = []
    for row in sheet.findall(".//{*}row"):
        cells = []
        last_col = 0
        expected_row = len(rows) + 1
        for cell in row.findall("{*}c"):
            value = cell.findtext("{*}v")
            if value is None:
                continue
            ref = cell.get("r", "")
            match = re.fullmatch(r"([A-Z]+)(\d+)", ref)
            if not match or int(match.group(2)) != expected_row:
                raise ValueError("Unexpected position " + ref)
            col = col_index(match.group(1))
            if col <= last_col:
                raise ValueError("Non-increasing column at " + ref)
            if col > 16384:
                raise ValueError("Column outside worksheet at " + ref)
            cells.extend([None] * (col - last_col - 1))
            last_col = col
            kind = cell.get("t", "n")
            if kind == "n" and re.fullmatch(r"-?\d+", value):
                cells.append(int(value))
            elif kind == "str":
                cells.append(value)
            else:
                raise ValueError("Unexpected cell type at " + ref)
        rows.append(cells)
    print(json.dumps({"name": sheets[0].get("name"), "rows": rows}))

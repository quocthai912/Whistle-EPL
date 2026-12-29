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
    rows = []
    for row in sheet.findall(".//{*}row"):
        cells = []
        for cell in row.findall("{*}c"):
            value = cell.findtext("{*}v")
            if value is None:
                continue
            address = chr(65 + len(cells)) + str(len(rows) + 1)
            if cell.get("r") != address:
                raise ValueError("Unexpected position " + address)
            kind = cell.get("t", "n")
            if kind == "n" and re.fullmatch(r"-?\d+", value):
                cells.append(int(value))
            elif kind == "str":
                cells.append(value)
            else:
                raise ValueError("Unexpected cell type at " + address)
        rows.append(cells)
    print(json.dumps({"name": sheets[0].get("name"), "rows": rows}))

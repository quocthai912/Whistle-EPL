"""Check a browser download or the three binary bodies from k6 --console-output."""
import base64
from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
import re
import subprocess
import sys
import tempfile


def verify(form, path):
    reader = Path(__file__).with_name("phase-7-workbook.py")
    book = json.loads(subprocess.check_output([sys.executable, reader, path]))
    rows = book["rows"]
    if book["name"] != form or rows[1] != ["Mùa giải", "P7_0"]:
        raise ValueError("Wrong report or season")
    today = datetime.now(timezone(timedelta(hours=7))).strftime("%d/%m/%Y")
    titles = {"BM5.1": "Bảng xếp hạng", "BM5.2": "Danh sách cầu thủ ghi bàn",
              "BM5.3": "Tổng kết mùa giải"}
    headers = {
        "BM5.1": [["Hạng", "Đội", "Trận", "Thắng", "Hòa", "Thua", "BT", "BB", "HS", "Điểm"]],
        "BM5.2": [["STT", "Tên cầu thủ", "Tên đội", "Loại đăng ký", "Tổng số bàn thắng"]],
        "BM5.3": [["Danh hiệu đội bóng"], ["Hạng mục", "Số lượng", "Câu lạc bộ", "Ghi chú"]],
    }
    date_label = "Ngày lập báo cáo" if form == "BM5.3" else "Ngày"
    prefix = [[titles[form]], ["Mùa giải", "P7_0"], [date_label, today], *headers[form]]
    if rows[:len(prefix)] != prefix:
        raise ValueError(f"Wrong {form} metadata or headers {rows[:len(prefix)]}")
    # Every host wins. Team i adds 19-i goals at home and concedes i extra away.
    clubs = [f"Club R0{i}" for i in range(20)]
    if form == "BM5.1":
        expected = [[i+1, club, 38, 19, 0, 19, 38-i, 19+i, 19-2*i, 57]
                    for i, club in enumerate(clubs)]
        actual = rows[4:]
    elif form == "BM5.2":
        expected = [[i+1, f"P{10002+30*i}", club, "Không thuộc U21", 38-i]
                    for i, club in enumerate(clubs)]
        actual = rows[4:]
    elif form == "BM5.3":
        expected = [["Vô địch", 1, clubs[0], ""], ["Á quân", 1, clubs[1], ""],
                    ["Hạng ba", 1, clubs[2], ""], ["Đội xuống hạng"],
                    ["STT", "Thứ hạng", "Tên đội"],
                    *[[i+1, i+18, clubs[i+17]] for i in range(3)],
                    ["Vua phá lưới"], ["STT", "Số bàn thắng", "Tên cầu thủ", "Câu lạc bộ"],
                    [1, 38, "P10002", clubs[0]], ["Găng tay vàng"],
                    ["STT", "Số trận giữ sạch lưới", "Tên cầu thủ", "Câu lạc bộ"],
                    *[[i+1, 19, f"P{10001+30*i}", club] for i, club in enumerate(clubs)],
                    ["Tổng số bàn thắng toàn giải", 570]]
        actual = rows[5:]
        # Equal clean sheets are ordered by random player UUID. Verify serials and all pairs.
        keepers = actual[13:-1]
        if [r[0] for r in keepers] != list(range(1, 21)):
            raise ValueError(f"Unexpected goalkeeper rows {keepers}")
        actual[13:-1] = [[i+1, *r] for i, r in enumerate(sorted(r[1:] for r in keepers))]
    else:
        raise ValueError("Unknown form")
    if actual != expected:
        raise ValueError(f"{form}: unexpected rows {actual}")
    print(form, len(rows), "rows reopened and reconciled")


if len(sys.argv) == 3:
    verify(sys.argv[1], sys.argv[2])
else:
    files = re.findall(r"HQ04_XLSX (BM5\.[123]) ([A-Za-z0-9+/=]+)",
                       Path(sys.argv[1]).read_text(encoding="utf-8"))
    if sorted(f for f, _ in files) != ["BM5.1", "BM5.2", "BM5.3"]:
        raise ValueError("Expected one complete body per form")
    with tempfile.TemporaryDirectory() as directory:
        for form, body in files:
            target = Path(directory) / (form + ".xlsx")
            target.write_bytes(base64.b64decode(body, validate=True))
            verify(form, target)

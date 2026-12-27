"""Verify PHASE 7 delivery and reconstruct the reviewed bytes without a checkout."""

import hashlib
import json
from pathlib import Path
import re
import subprocess

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
PACKAGE = "specs/007-phase-7-season-reports"
DELIVERY = "539f8106679097b0ac6a5f40387d8465d6634564"


def verify_digest(name, data, expected):
    if hashlib.sha256(data).hexdigest() != expected.lower():
        raise ValueError(f"SHA-256 mismatch for {name}")


def main():
    record = (ROOT / PACKAGE / "approval.md").read_text(encoding="utf-8")
    historical = dict(re.findall(r"^\| ([\w/.-]+\.md) \| ([A-F0-9]{64}) \|$", record, re.M))
    delivered = dict(re.findall(r"^\| ([\w/.-]+\.md) \| `([a-f0-9]{64})` \|", record, re.M))
    if len(historical) != 10 or historical.keys() != delivered.keys():
        raise ValueError("Expected the same ten paths in both approval tables")

    # One-based line numbers after removing the Issue backlinks.
    originals = json.loads((HERE / "reviewed-lines.json").read_text(encoding="utf-8"))
    for name, digest in delivered.items():
        data = subprocess.check_output(
            ["git", "cat-file", "blob", f"{DELIVERY}:{PACKAGE}/{name}"], cwd=ROOT
        )
        verify_digest(f"delivery {name}", data, digest)
        if name == "tasks.md":
            data, count = re.subn(rb"^  \*\*Issue:\*\* [^\n]+\n", b"", data, flags=re.M)
            if count != 57:
                raise ValueError("Expected 57 Issue backlinks")
        if b"\r" in data or not data.endswith(b"\n"):
            raise ValueError(f"Unexpected delivery line endings in {name}")
        lines = data[:-1].decode("utf-8").split("\n")
        for number, text in originals.get(name, {}).items():
            lines[int(number) - 1] = text
        reviewed = "\n".join(lines).encode("utf-8") + b"\r\n"
        verify_digest(f"review {name}", reviewed, historical[name])
        print(f"PASS  {name}  (delivery and review)")


if __name__ == "__main__":
    main()

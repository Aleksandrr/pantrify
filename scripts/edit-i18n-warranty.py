#!/usr/bin/env python3
"""Iteration #19: drop the four warranty i18n keys from ru.ts and en.ts."""
import re
import sys
from pathlib import Path

FILES = [
    Path("/home/z/my-project/src/i18n/messages/ru.ts"),
    Path("/home/z/my-project/src/i18n/messages/en.ts"),
]

PATTERNS = [
    r'\n    calendarColorWarranties: "[^"]*",',
    r'\n    warrantySoon: "[^"]*",',
    r'\n    warrantyExpired: "[^"]*",',
    r'\n    sourceWarranty: "[^"]*",',
]

for path in FILES:
    text = path.read_text(encoding="utf-8")
    for pattern in PATTERNS:
        text, n = re.subn(pattern, "", text, count=1)
        if n != 1:
            print(f"FAIL: {path.name}: {pattern}")
            sys.exit(1)
    if re.search(r"warranty", text, re.IGNORECASE):
        leftovers = [line for line in text.splitlines() if "warranty" in line.lower()]
        print(f"FAIL: {path.name} leftovers: {leftovers}")
        sys.exit(1)
    path.write_text(text, encoding="utf-8")
    print(f"ok: {path.name}")

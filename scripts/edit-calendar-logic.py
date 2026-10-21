#!/usr/bin/env python3
"""Iteration #19: remove the warranty calendar source from calendar-logic.ts
(line-surgical replacements — the doc comment contains typographic characters
that are fragile with exact-match edits)."""
import re
import sys
from pathlib import Path

TARGET = Path("/home/z/my-project/src/modules/calendar/calendar-logic.ts")
text = TARGET.read_text(encoding="utf-8")
original = text


def sub_once(pattern: str, repl: str, label: str) -> None:
    global text
    new, n = re.subn(pattern, repl, text, count=1, flags=re.DOTALL)
    if n != 1:
        print(f"FAIL: {label}")
        sys.exit(1)
    text = new
    print(f"ok: {label}")


# 1) Doc comment: drop the warranty row + the stale "warranty dates stay" note.
sub_once(
    r" \* month view, plus one source of our own\.\n",
    " * month view.\n",
    "doc: header line",
)
sub_once(
    r" \*  warranty   \| date-typed userfields by convention.*?iCal export does not include it\n \*\n",
    "",
    "doc: warranty table row",
)
sub_once(
    r" \* The all-dates \"asset\" source of iteration #17 was removed in 0\.18\.0 by the\n \* person's decision \(\"лишнее\"\) — warranty dates stay; other date fields of\n \* custom sections are NOT calendar events\.\n",
    " * History: the client-only «warranty» source (iteration #15) and the\n"
    " * all-dates «asset» source (iteration #17) were both removed by the person's\n"
    " * explicit call — custom-asset dates are NOT calendar events.\n",
    "doc: history note",
)

# 2) Sources list: five Grocy sources only.
sub_once(
    r'export const CALENDAR_SOURCES = \["product", "task", "chore", "battery", "mealplan", "warranty"\] as const;',
    'export const CALENDAR_SOURCES = ["product", "task", "chore", "battery", "mealplan"] as const;',
    "CALENDAR_SOURCES",
)

# 3) Event targets: drop asset/equipment variants (warranty-only deep-links).
sub_once(
    r'  \| \{ kind: "mealplan" \}\n  \| \{ kind: "asset"; entityName: string; recordId: number \}\n  \| \{ kind: "equipment"; equipmentId: number \};',
    '  | { kind: "mealplan" };',
    "CalendarEventTarget",
)

# 4) Input types: drop WarrantyRowInput / WarrantySectionInput and their fields.
sub_once(
    r"/\*\* One warranty-bearing row of an asset section.*?\n\}\n\n/\*\* Asset sections with a warranty date field.*?\n\}\n\n",
    "",
    "Warranty input interfaces",
)
sub_once(
    r"  recipes: Recipe\[\];\n  /\*\* Asset sections with a warranty date field \(iteration #15\)\. \*/\n  warrantySections: readonly WarrantySectionInput\[\];\n  /\*\* Equipment rows with a warranty date userfield value\. \*/\n  warrantyEquipment: readonly WarrantyRowInput\[\];\n\}",
    "  recipes: Recipe[];\n}",
    "CalendarInput fields",
)

# 5) Source #6 block: the two warranty loops.
sub_once(
    r"\n  // 6\) Warranties — our client-only source \(iteration #15\): asset sections and\n(?:.*?\n)*?  \}\n\n  return events;",
    "\n  return events;",
    "warranty event loops",
)

# 6) Counts record.
sub_once(
    r"const counts: Record<CalendarSource, number> = \{ product: 0, task: 0, chore: 0, battery: 0, mealplan: 0, warranty: 0 \};",
    "const counts: Record<CalendarSource, number> = { product: 0, task: 0, chore: 0, battery: 0, mealplan: 0 };",
    "counts record",
)

leftovers = [
    line
    for line in text.splitlines()
    if "warranty" in line.lower() and not line.lstrip().startswith(("*", "//", "/*"))
]
if leftovers:
    print("FAIL: warranty leftovers:")
    print("\n".join(leftovers))
    sys.exit(1)

if text != original:
    TARGET.write_text(text, encoding="utf-8")
    print(f"written: {TARGET}")

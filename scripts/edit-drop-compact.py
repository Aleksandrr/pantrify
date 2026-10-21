#!/usr/bin/env python3
"""Iteration #19: drop the now-unused `compact` prop (its only effect was the
smaller icon size — uniform 44px buttons made it meaningless)."""
import sys
from pathlib import Path

ROOT = Path("/home/z/my-project/src")

EDITS = {
    "modules/household/chores-tab.tsx": [
        ("            canEdit={canEdit}\n            compact\n          />", "            canEdit={canEdit}\n          />"),
        ("                    canEdit={canEdit}\n                    compact\n                  />", "                    canEdit={canEdit}\n                  />"),
        ("  canTrack,\n  canEdit,\n  compact = false,\n}: {", "  canTrack,\n  canEdit,\n}: {"),
        ("  canTrack: boolean;\n  canEdit: boolean;\n  compact?: boolean;\n})", "  canTrack: boolean;\n  canEdit: boolean;\n})"),
    ],
    "modules/household/batteries-tab.tsx": [
        ("                    canEdit={canEdit}\n                    compact\n                  />", "                    canEdit={canEdit}\n                  />"),
        ("                  canEdit={canEdit}\n                  compact\n                />", "                  canEdit={canEdit}\n                />"),
        ("  canCharge,\n  canEdit,\n  compact = false,\n}: {", "  canCharge,\n  canEdit,\n}: {"),
        ("  canCharge: boolean;\n  canEdit: boolean;\n  compact?: boolean;\n})", "  canCharge: boolean;\n  canEdit: boolean;\n})"),
    ],
    "modules/household/equipment-tab.tsx": [
        ("canEdit={canEdit} compact />", "canEdit={canEdit} />", 2),  # both call sites
        ("  onDelete,\n  canEdit,\n  compact = false,\n}: {", "  onDelete,\n  canEdit,\n}: {", 1),
        ("  onDelete: () => void;\n  canEdit: boolean;\n  compact?: boolean;\n})", "  onDelete: () => void;\n  canEdit: boolean;\n})", 1),
    ],
}

for path, pairs in EDITS.items():
    file = ROOT / path
    text = file.read_text(encoding="utf-8")
    for pair in pairs:
        old, new = pair[0], pair[1]
        expected = pair[2] if len(pair) > 2 else 1
        count = text.count(old)
        if count == 0 and new in text:
            print(f"skip {path}: already applied")
            continue
        if count != expected:
            print(f"FAIL {path}: {old[:50]!r} found {count}x, expected {expected}")
            sys.exit(1)
        text = text.replace(old, new)
    file.write_text(text, encoding="utf-8")
    print(f"ok {path}")

print("done")

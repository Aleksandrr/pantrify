#!/usr/bin/env python3
"""Iteration #19 (plans/016 phase 3, D1/D3): ≥44px finger targets for row
action icon buttons, 36px for tight steppers, 44px pagination arrows.
List rows → size-11 (44px); steppers −/+ → size-9; dialogs → size-9."""
import sys
from pathlib import Path

ROOT = Path("/home/z/my-project/src")


def apply(path: str, pairs: list[tuple[str, str]], expect: list[int]) -> None:
    file = ROOT / path
    text = file.read_text(encoding="utf-8")
    for old, new in pairs:
        count = text.count(old)
        if count == 0 and new in text:
            print(f"skip {path}: already applied {old[:50]!r}")
            continue
        if count not in expect:
            print(f"FAIL {path}: {old!r} found {count}x, expected {expect}")
            sys.exit(1)
        text = text.replace(old, new)
        print(f"ok {path}: {old[:60]!r} x{count}")
    file.write_text(text, encoding="utf-8")


# 1) Row action icon buttons with the compact ternary → uniform 44px.
TERNARY = 'compact ? "size-7 rounded-md" : "size-8 rounded-lg",'
for path in [
    "modules/household/chores-tab.tsx",
    "modules/household/batteries-tab.tsx",
    "modules/household/equipment-tab.tsx",
    "modules/assets/asset-view.tsx",
]:
    apply(path, [(TERNARY, '"size-11 rounded-lg",')], [2])

# 2) tasks-tab: three row variants.
apply(
    "modules/household/tasks-tab.tsx",
    [
        # completed-row undo/delete (size-8)
        ('"size-8 rounded-lg text-muted-foreground hover:text-foreground md:opacity-0',
         '"size-11 rounded-lg text-muted-foreground hover:text-foreground md:opacity-0'),
        ('"size-8 rounded-lg text-muted-foreground hover:text-destructive md:opacity-0',
         '"size-11 rounded-lg text-muted-foreground hover:text-destructive md:opacity-0'),
        # table cells (size-7)
        ('"size-7 rounded-md text-muted-foreground hover:text-foreground md:opacity-0',
         '"size-11 rounded-lg text-muted-foreground hover:text-foreground md:opacity-0'),
        ('"size-7 rounded-md text-muted-foreground hover:text-destructive md:opacity-0',
         '"size-11 rounded-lg text-muted-foreground hover:text-destructive md:opacity-0'),
        # card/list variant ternary
        ('variant === "card" ? "size-8 rounded-lg" : "size-7 rounded-md",',
         '"size-11 rounded-lg",'),
    ],
    [1, 1, 1, 1, 2],
)

# 3) shopping: steppers 36px, actions 44px.
apply(
    "modules/shopping/shopping-view.tsx",
    [
        ('"size-7 rounded-md text-muted-foreground hover:text-foreground"',
         '"size-9 rounded-md text-muted-foreground hover:text-foreground"'),
        ('"size-8 rounded-lg text-primary"', '"size-11 rounded-lg text-primary"'),
        ('"size-8 rounded-lg text-muted-foreground hover:text-destructive"',
         '"size-11 rounded-lg text-muted-foreground hover:text-destructive"'),
        ('"size-8 rounded-lg text-muted-foreground hover:text-foreground"',
         '"size-11 rounded-lg text-muted-foreground hover:text-foreground"'),
    ],
    [2, 1, 2, 1],
)

# 4) stock rows: quick −/+ steppers → 36px.
apply(
    "modules/stock/stock-rows.tsx",
    [('"size-7 rounded-md text-muted-foreground hover:text-foreground"',
      '"size-9 rounded-md text-muted-foreground hover:text-foreground"')],
    [2],
)

# 5) master-data list rows → 44px.
apply("modules/master-data/master-data-view.tsx", [('"size-8 rounded-lg",', '"size-11 rounded-lg",')], [1])

# 6) detail dialogs → 36px (focused context).
for path in [
    "modules/household/battery-detail-dialog.tsx",
    "modules/household/chore-detail-dialog.tsx",
]:
    apply(
        path,
        [('"size-8 rounded-lg text-muted-foreground hover:text-foreground"',
          '"size-9 rounded-lg text-muted-foreground hover:text-foreground"')],
        [1],
    )

# 7) pagination prev/next → 44px.
apply(
    "components/list/list-prefs.tsx",
    [('className="size-8"', 'className="size-11"')],
    [2],
)

print("all applied")

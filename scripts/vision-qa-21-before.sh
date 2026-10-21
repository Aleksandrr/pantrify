#!/bin/bash
# Vision QA tour (iteration #21) — BEFORE pass: reproduce the user's reports
# and hunt the remaining regressions (extra scroll, missing calendar icon,
# element overlaps) across every view at 390x844 dark.
set -u
DIR="docs/project/vision-qa-21"
BASE="http://localhost:3000"

shot() { agent-browser screenshot "$DIR/$1.png" >/dev/null 2>&1; }
go() { agent-browser open "$BASE/$1" >/dev/null 2>&1; agent-browser wait --load networkidle >/dev/null 2>&1; sleep 2.2; }

go "?view=household&tab=chores";   shot "before-chores"
go "?view=household&tab=batteries"; shot "before-batteries"
go "?view=household&tab=equipment"; shot "before-equipment"
go "?view=calendar";               shot "before-calendar"
go "?view=stock";                  shot "before-stock"
go "?view=shopping";               shot "before-shopping"
go "?view=recipes";                shot "before-recipes"
go "?view=master";                 shot "before-master"
go "?view=scanner";                shot "before-scanner"
go "?view=assets&entity=home-inventory"; shot "before-assets-list"

# Record detail (first record of home-inventory)
agent-browser find role button click --name "Набор ножей — Кухня, верхний ящик" >/dev/null 2>&1
sleep 1.8; shot "before-record-detail"

echo "TOUR DONE"

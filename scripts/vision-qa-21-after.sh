#!/bin/bash
# Vision QA tour (iteration #21) — AFTER pass: every touched surface plus a
# full-app regression sweep at 390x844 dark.
set -u
DIR="docs/project/vision-qa-21"
BASE="http://localhost:3000"

shot() { agent-browser screenshot "$DIR/$1.png" >/dev/null 2>&1; }
go() { agent-browser open "$BASE/$1" >/dev/null 2>&1; agent-browser wait --load networkidle >/dev/null 2>&1; sleep 2.2; }

go "?view=dashboard"; shot "after-dashboard"
go "?view=household&tab=chores"; shot "after-chores"
go "?view=household&tab=batteries"; shot "after-batteries"
go "?view=calendar"; shot "after-calendar"
go "?view=stock"; shot "after-stock"
go "?view=shopping"; shot "after-shopping"
go "?view=recipes"; shot "after-recipes"
go "?view=master"; shot "after-master"
go "?view=scanner"; shot "after-scanner"
go "?view=settings&tab=navigation"; shot "after-settings-nav"

# The settings navigation dropdown with the pinned section (the user's bug).
agent-browser find role tab click --name "Навигация" >/dev/null 2>&1
sleep 1.2
agent-browser find role combobox click --name "Пункт 3" >/dev/null 2>&1
sleep 1.5
shot "after-nav-select-open"
agent-browser press Escape >/dev/null 2>&1

# The new-field form on an empty section (the user's screenshot).
go "?view=assets&entity=huhnya"; shot "after-huhnya"
agent-browser find role button click --name "Действия с разделом" >/dev/null 2>&1
sleep 1
agent-browser find role menuitem click --name "Новое поле" >/dev/null 2>&1
sleep 1.5
shot "after-new-field-form"
agent-browser press Escape >/dev/null 2>&1

# Task edit dialog (the user's screenshot).
go "?view=household&tab=tasks"
agent-browser find role button click --name "Изменить — Купить фильтр для воды" >/dev/null 2>&1
sleep 1.8
shot "after-task-dialog"
agent-browser press Escape >/dev/null 2>&1

# More sheet (the bottom sheet the user drags).
go "?view=dashboard"
agent-browser find role button click --name "Ещё" >/dev/null 2>&1
sleep 1.5
shot "after-more-sheet"
agent-browser press Escape >/dev/null 2>&1

echo "AFTER TOUR DONE"

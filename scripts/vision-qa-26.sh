#!/usr/bin/env bash
# Iteration #26 QA tour (light, refactor-only): code-motion decomposition of
# the 7 worst files (household dialogs, app-shell, calendar, assets, settings,
# stock dialogs, userfield controls). No behavior change expected — the tour
# re-captures the affected surfaces to prove the shell/navigation and views
# still render correctly after the split.
set -u
BASE="http://localhost:3000"
OUT="docs/project/vision-qa-26"
mkdir -p "$OUT"
AB="agent-browser"
export AGENT_BROWSER_SESSION="iter26-qa"

ready=""
for i in $(seq 1 20); do
  code=$(curl -s -o /dev/null -w "%{http_code}" "$BASE" 2>/dev/null)
  [ "$code" = "200" ] && ready=1 && break
  sleep 2
done
[ -z "$ready" ] && { echo "SERVER FAILED"; exit 1; }
echo "server up"

# ══ DESKTOP 1280×900 ═══════════════════════════════════════════════════════
$AB set viewport 1280 900 >/dev/null

# 1. Dashboard (shell + lazy views + sidebar).
$AB open "$BASE/" >/dev/null; sleep 8
$AB screenshot "$OUT/01-desktop-dashboard.png" >/dev/null
$AB snapshot -i 2>/dev/null | rg -q "Обзор" && echo "dashboard: sidebar nav ok" || echo "dashboard: NAV MISSING"

# 2. Household chores tab (chore dialogs module + tabs).
$AB open "$BASE/?view=household" >/dev/null; sleep 6
$AB screenshot "$OUT/02-desktop-household.png" >/dev/null

# 3. Calendar month (decomposed view renderers).
$AB open "$BASE/?view=calendar" >/dev/null; sleep 6
$AB screenshot "$OUT/03-desktop-calendar.png" >/dev/null
$AB snapshot -i 2>/dev/null | rg -q "пн|Пн" && echo "calendar: grid ok" || echo "calendar: GRID MISSING"

# 4. Master data products (userfield controls via product form later).
$AB open "$BASE/?view=master" >/dev/null; sleep 6
$AB screenshot "$OUT/04-desktop-master.png" >/dev/null

# 5. Settings tabs (decomposed sections: accent/profile/tabbar).
$AB open "$BASE/?view=settings" >/dev/null; sleep 6
$AB screenshot "$OUT/05-desktop-settings.png" >/dev/null
$AB snapshot -i 2>/dev/null | rg -q "Профиль" && echo "settings: profile tab ok" || echo "settings: PROFILE TAB MISSING"

# 6. Chore form dialog (decomposed household dialogs + assignment section).
$AB open "$BASE/?view=household" >/dev/null; sleep 6
ref=$($AB snapshot -i 2>/dev/null | rg "Новое дело|Добавить дело" | head -1 | rg -o 'e[0-9]+' | head -1)
if [ -n "$ref" ]; then
  $AB click "$ref" >/dev/null; sleep 3
  $AB screenshot "$OUT/06-chore-dialog.png" >/dev/null
  $AB snapshot -i 2>/dev/null | rg -q "Назначение|Исполнител" && echo "chore dialog: assignment section ok" || echo "chore dialog: ASSIGNMENT MISSING"
else
  echo "chore dialog: add button not found"
fi

# ══ MOBILE 390×844 ═════════════════════════════════════════════════════════
$AB set viewport 390 844 >/dev/null

# 7. Mobile dashboard + bottom nav (decomposed bottom-nav/more-sheet).
$AB open "$BASE/" >/dev/null; sleep 8
$AB screenshot "$OUT/07-mobile-dashboard.png" >/dev/null
$AB snapshot -i 2>/dev/null | rg -q "Ещё" && echo "mobile: bottom nav ok" || echo "mobile: BOTTOM NAV MISSING"

# 8. Mobile calendar (dot grid).
$AB open "$BASE/?view=calendar" >/dev/null; sleep 6
$AB screenshot "$OUT/08-mobile-calendar.png" >/dev/null

echo "tour done"

#!/usr/bin/env bash
# Iteration #29 QA tour (deps majors): lucide-react 0.525→1.61 touches every
# icon in the app; resolvers 6 / TS 6.0.3 / eslint 10 are type/tooling-level.
# The tour captures icon-heavy surfaces (sidebar, tabs, dialogs, bottom nav)
# to prove icons still render correctly after the major bump.
set -u
BASE="http://localhost:3000"
OUT="docs/project/vision-qa-29"
mkdir -p "$OUT"
AB="agent-browser"
export AGENT_BROWSER_SESSION="iter29-qa"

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

# 1. Dashboard: sidebar icons (nav rail), widget icons.
$AB open "$BASE/" >/dev/null; sleep 8
$AB screenshot "$OUT/01-desktop-dashboard.png" >/dev/null
$AB snapshot -i 2>/dev/null | rg -q "Обзор" && echo "dashboard: sidebar ok" || echo "dashboard: NAV MISSING"

# 2. Stock table: row action icons (hover-revealed), filter icons.
$AB open "$BASE/?view=stock" >/dev/null; sleep 6
$AB screenshot "$OUT/02-desktop-stock.png" >/dev/null
$AB snapshot -i 2>/dev/null | rg -q "Срок|Место" && echo "stock: table cols ok" || echo "stock: COLS MISSING"

# 3. Shopping: chips with icons + row stepper/delete icons.
$AB open "$BASE/?view=shopping" >/dev/null; sleep 6
$AB screenshot "$OUT/03-desktop-shopping.png" >/dev/null

# 4. Household chores tab: chore action icons + "mark done" buttons.
$AB open "$BASE/?view=household" >/dev/null; sleep 6
$AB screenshot "$OUT/04-desktop-chores.png" >/dev/null
$AB snapshot -i 2>/dev/null | rg -q "Отметить|Выполнить" && echo "chores: actions ok" || echo "chores: ACTIONS MISSING"

# 5. Calendar: event pills + toolbar icons.
$AB open "$BASE/?view=calendar" >/dev/null; sleep 6
$AB screenshot "$OUT/05-desktop-calendar.png" >/dev/null
$AB snapshot -i 2>/dev/null | rg -q "календар|Календар|Пн|Вт" && echo "calendar: grid ok" || echo "calendar: GRID MISSING"

# 6. Settings: tab bar + control icons.
$AB open "$BASE/?view=settings" >/dev/null; sleep 6
$AB screenshot "$OUT/06-desktop-settings.png" >/dev/null

# 7. Chore dialog: form icons inside dialog (edit flow, icon-rich form).
$AB open "$BASE/?view=household" >/dev/null; sleep 6
dlg=$($AB snapshot -i 2>/dev/null | rg 'Изменить дело|button.*Изменить' | head -1 | rg -o 'e[0-9]+' | head -1)
if [ -n "$dlg" ]; then
  $AB click "$dlg" >/dev/null; sleep 3
  $AB screenshot "$OUT/07-desktop-chore-dialog.png" >/dev/null
  $AB snapshot -i 2>/dev/null | rg -q "Кому назначается|Периодичность|Сохранить" && echo "chore dialog: form ok" || echo "chore dialog: FORM MISSING"
else
  echo "chore dialog: edit trigger not found"
fi

# ══ MOBILE 390×844 ═════════════════════════════════════════════════════════
$AB set viewport 390 844 >/dev/null

# 8. Mobile dashboard: bottom nav icons (5 tabs) + header icons.
$AB open "$BASE/" >/dev/null; sleep 8
$AB screenshot "$OUT/08-mobile-dashboard.png" >/dev/null
$AB snapshot -i 2>/dev/null | rg -q "Склад|Покупк" && echo "mobile bottom nav: ok" || echo "mobile bottom nav: MISSING"

echo "tour done"

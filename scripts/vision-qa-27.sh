#!/usr/bin/env bash
# Iteration #27 QA tour (light, refactor-only): finishing the file-debt
# decomposition — shopping view/dialogs, dashboard grid, tasks/chores tabs,
# master-data tabs+dialogs, use-household hooks, stock table. No behavior
# change expected; the tour re-captures the affected surfaces to prove they
# still render correctly after the split.
set -u
BASE="http://localhost:3000"
OUT="docs/project/vision-qa-27"
mkdir -p "$OUT"
AB="agent-browser"
export AGENT_BROWSER_SESSION="iter27-qa"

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

# 1. Dashboard (decomposed grid + cards).
$AB open "$BASE/" >/dev/null; sleep 8
$AB screenshot "$OUT/01-desktop-dashboard.png" >/dev/null
$AB snapshot -i 2>/dev/null | rg -q "Обзор" && echo "dashboard: sidebar ok" || echo "dashboard: NAV MISSING"

# 2. Stock overview table (decomposed stock-table section + filter row).
$AB open "$BASE/?view=stock" >/dev/null; sleep 6
$AB screenshot "$OUT/02-desktop-stock.png" >/dev/null
$AB snapshot -i 2>/dev/null | rg -q "Срок|Место" && echo "stock: table cols ok" || echo "stock: COLS MISSING"

# 3. Shopping (decomposed rows/chips + dialogs barrel).
$AB open "$BASE/?view=shopping" >/dev/null; sleep 6
$AB screenshot "$OUT/03-desktop-shopping.png" >/dev/null
$AB snapshot -i 2>/dev/null | rg -q "Новая покупка|покупк" && echo "shopping: chips ok" || echo "shopping: CHIPS MISSING"

# 4. Household tasks tab (decomposed task-columns).
$AB open "$BASE/?view=household&tab=tasks" >/dev/null; sleep 6
$AB screenshot "$OUT/04-desktop-tasks.png" >/dev/null
$AB snapshot -i 2>/dev/null | rg -q "Задач|задач" && echo "tasks: tab ok" || echo "tasks: TAB MISSING"

# 5. Household chores tab (decomposed chore-actions).
$AB open "$BASE/?view=household" >/dev/null; sleep 6
$AB screenshot "$OUT/05-desktop-chores.png" >/dev/null
$AB snapshot -i 2>/dev/null | rg -q "Отметить|Выполнить|дел" && echo "chores: actions ok" || echo "chores: ACTIONS MISSING"

# 6. Master data — products tab (decomposed shell + list).
$AB open "$BASE/?view=master" >/dev/null; sleep 6
$AB screenshot "$OUT/06-desktop-master-products.png" >/dev/null

# 7. Master data — locations tab (decomposed SimpleEntityTabs).
ref=$($AB snapshot -i 2>/dev/null | rg 'tab "Места' | head -1 | rg -o 'e[0-9]+' | head -1)
if [ -n "$ref" ]; then
  $AB click "$ref" >/dev/null; sleep 3
  $AB screenshot "$OUT/07-desktop-master-locations.png" >/dev/null
  $AB snapshot -i 2>/dev/null | rg -q "Изменить — " && echo "master: locations tab ok" || echo "master: LOCATIONS ROW ACTIONS MISSING"
else
  echo "master: locations tab trigger not found"
fi

# ══ MOBILE 390×844 ═════════════════════════════════════════════════════════
$AB set viewport 390 844 >/dev/null

# 8. Mobile shopping (decomposed rows wrap onto second line).
$AB open "$BASE/?view=shopping" >/dev/null; sleep 6
$AB screenshot "$OUT/08-mobile-shopping.png" >/dev/null
$AB snapshot -i 2>/dev/null | rg -q "покупк|Покупк" && echo "mobile shopping: ok" || echo "mobile shopping: MISSING"

echo "tour done"

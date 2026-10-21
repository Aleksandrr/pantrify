#!/usr/bin/env bash
# Iteration #23 QA tour: agent-browser session screenshots (desktop + mobile)
# of every surface the 12 feedback items touch.
set -u
BASE="http://localhost:3000"
OUT="docs/project/vision-qa-23"
mkdir -p "$OUT"
AB="agent-browser"

ready=""
for i in $(seq 1 20); do
  code=$(curl -s -o /dev/null -w "%{http_code}" "$BASE" 2>/dev/null)
  [ "$code" = "200" ] && ready=1 && break
  sleep 2
done
[ -z "$ready" ] && { echo "SERVER FAILED"; exit 1; }
echo "server up"

snap() {
  $AB screenshot "$OUT/$1" >/dev/null 2>&1
  sleep "${2:-1}"
}

# ══ DESKTOP 1280×900 ════════════════════════════════════════════════════
$AB set viewport 1280 900 >/dev/null 2>&1

$AB open "$BASE/" >/dev/null; $AB wait --load networkidle >/dev/null 2>&1 || true; sleep 6
snap 01-dashboard.png 2

$AB open "$BASE/?view=stock" >/dev/null; sleep 6
snap 02-stock-table.png 2

$AB open "$BASE/?view=history" >/dev/null; sleep 6
snap 03-journal.png 2

$AB open "$BASE/?view=household&tab=tasks" >/dev/null; sleep 6
snap 04-tasks-table.png 2

$AB open "$BASE/?view=household" >/dev/null; sleep 6
snap 05-chores-table.png 2

$AB open "$BASE/?view=assets&entity=home-inventory" >/dev/null; sleep 7
snap 06-assets.png 2

# Настройки → Общие: свотчи акцентов (7 разных цветов)
$AB open "$BASE/?view=settings" >/dev/null; sleep 6
snap 07-settings-accent.png 2

# Меню аккаунта: пункт «Отчёты…»
$AB find role button click --name "Аккаунт" >/dev/null 2>&1 || true
sleep 2
snap 08-account-menu-reports.png
$AB press Escape >/dev/null 2>&1 || true; sleep 1

# Справочники → Товары: кнопка «Импорт XLSX»
$AB open "$BASE/?view=master" >/dev/null; sleep 6
snap 09-master-products-import.png 2

# ══ MOBILE 390×844 ══════════════════════════════════════════════════════
$AB set viewport 390 844 >/dev/null 2>&1

$AB open "$BASE/" >/dev/null; sleep 6
snap 10-mobile-dashboard.png 2

$AB open "$BASE/?view=stock" >/dev/null; sleep 6
snap 11-mobile-stock.png 2

$AB open "$BASE/?view=household&tab=tasks" >/dev/null; sleep 6
snap 12-mobile-tasks.png 2

$AB open "$BASE/?view=settings" >/dev/null; sleep 6
snap 13-mobile-settings-nav.png 2

echo "DONE: $(ls "$OUT" | wc -l) shots"

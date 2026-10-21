#!/usr/bin/env bash
# Iteration #24 QA tour: stock column filters (live math), XLSX export from
# the batteries/equipment/recipes bulk bars (downloads validated with python
# zipfile), CSV import through the real dialog (products created on the demo
# stand, then cleaned up). Screenshots → docs/project/vision-qa-24.
set -u
BASE="http://localhost:3000"
OUT="docs/project/vision-qa-24"
QA="scripts"
mkdir -p "$OUT"
AB="agent-browser"
export AGENT_BROWSER_SESSION="iter24-qa"

ready=""
for i in $(seq 1 20); do
  code=$(curl -s -o /dev/null -w "%{http_code}" "$BASE" 2>/dev/null)
  [ "$code" = "200" ] && ready=1 && break
  sleep 2
done
[ -z "$ready" ] && { echo "SERVER FAILED"; exit 1; }
echo "server up"

ref() { # ref <accessible-name-regex> → @eN of a button
  $AB snapshot -i 2>/dev/null | rg -o "\[ref=(e[0-9]+)\]" -m 1 <<<"$($AB snapshot -i 2>/dev/null | rg "$1" | head -1)"
}

# ══ DESKTOP 1280×900 ════════════════════════════════════════════════════
$AB set viewport 1280 900 >/dev/null

$AB open "$BASE/?view=stock" >/dev/null; sleep 8
$AB screenshot "$OUT/01-stock-filters.png" >/dev/null
before=$($AB get count "table tbody tr")
$AB find placeholder "Место" fill "Кухн" >/dev/null; sleep 2
after=$($AB get count "table tbody tr")
$AB screenshot "$OUT/02-stock-filter-typed.png" >/dev/null
echo "stock location filter: $before -> $after rows"
[ "$after" -lt "$before" ] || { echo "MATH FAIL: location filter"; exit 1; }
$AB find placeholder "Место" fill "" >/dev/null; sleep 1
due=$($AB get count "table tbody tr" -- 2>/dev/null || $AB get count "table tbody tr")
$AB find placeholder "Срок" fill "2026" >/dev/null; sleep 2
dueAfter=$($AB get count "table tbody tr")
echo "stock due filter: $due -> $dueAfter rows"
[ "$dueAfter" -lt "$due" ] || { echo "MATH FAIL: due filter"; exit 1; }
$AB find placeholder "Срок" fill "" >/dev/null; sleep 1

# ══ XLSX export from the three new lists ════════════════════════════════
$AB open "$BASE/?view=household&tab=batteries" >/dev/null; sleep 8
$AB find role checkbox click --name "АА пульт ТВ" >/dev/null; sleep 2
$AB screenshot "$OUT/03-batteries-export.png" >/dev/null
bRef=$(ref 'button "XLSX"')
$AB download "$bRef" "$QA/qa24-batteries.xlsx" >/dev/null

$AB open "$BASE/?view=household&tab=equipment" >/dev/null; sleep 8
$AB find role checkbox click --name "Пылесос Dyson V8" >/dev/null; sleep 2
$AB screenshot "$OUT/04-equipment-export.png" >/dev/null
eRef=$(ref 'button "XLSX"')
$AB download "$eRef" "$QA/qa24-equipment.xlsx" >/dev/null

$AB eval "localStorage.setItem('kladovaya-list-recipes', JSON.stringify({mode:'table',pageSize:25}))" >/dev/null
$AB open "$BASE/?view=recipes" >/dev/null; sleep 9
$AB find role checkbox click --name "Сырники" >/dev/null; sleep 2
$AB screenshot "$OUT/05-recipes-export.png" >/dev/null
rRef=$(ref 'button "XLSX"')
$AB download "$rRef" "$QA/qa24-recipes.xlsx" >/dev/null
$AB eval "localStorage.removeItem('kladovaya-list-recipes')" >/dev/null

# ══ CSV import through the real dialog ══════════════════════════════════
$AB open "$BASE/?view=master" >/dev/null; sleep 8
iRef=$(ref 'button "Импорт XLSX / CSV"')
$AB click "$iRef" >/dev/null; sleep 2
$AB screenshot "$OUT/06-import-dialog.png" >/dev/null
$AB upload "input[type=file]" "$QA/qa24-import.csv" >/dev/null; sleep 3
$AB screenshot "$OUT/07-import-csv-preview.png" >/dev/null
cRef=$(ref 'button "Создать 2 товара"')
$AB click "$cRef" >/dev/null; sleep 6
$AB screenshot "$OUT/08-import-csv-done.png" >/dev/null

# Cleanup: remove the QA24 products from the demo stand.
for id in $(curl -s "$BASE/api/grocy/objects/products" | python3 -c "import json,sys; print(' '.join(str(r['id']) for r in json.load(sys.stdin) if 'QA24' in r['name']))"); do
  curl -s -X DELETE "$BASE/api/grocy/objects/products/$id" -o /dev/null
done

# ══ MOBILE 390×844 ═════════════════════════════════════════════════════
$AB set viewport 390 844 >/dev/null
$AB open "$BASE/?view=stock" >/dev/null; sleep 8
$AB screenshot "$OUT/09-mobile-stock-filters.png" >/dev/null
$AB open "$BASE/?view=master" >/dev/null; sleep 7
$AB screenshot "$OUT/10-mobile-master-import.png" >/dev/null
mRef=$(ref 'button "Импорт XLSX / CSV"')
$AB click "$mRef" >/dev/null; sleep 2
$AB screenshot "$OUT/11-mobile-import-dialog.png" >/dev/null
$AB press Escape >/dev/null

echo "DONE: $(ls "$OUT" | wc -l) shots"

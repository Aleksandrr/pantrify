#!/usr/bin/env bash
# Iteration #25 QA tour (live on demo.grocy.info through the BFF):
#  1) price history section on the product page (seeded purchases);
#  2) journal selection → XLSX + CSV export (downloads validated: python
#     zipfile for the workbook, csv module for the RFC 4180 file);
#  3) product copy (server POST → edit form opens pre-filled) and merge
#     (dialog → paired POST → the absorbed product disappears).
# Test data is created first and removed at the end.
set -u
BASE="http://localhost:3000"
OUT="docs/project/vision-qa-25"
QA="scripts"
mkdir -p "$OUT"
AB="agent-browser"
export AGENT_BROWSER_SESSION="iter25-qa"

ready=""
for i in $(seq 1 20); do
  code=$(curl -s -o /dev/null -w "%{http_code}" "$BASE" 2>/dev/null)
  [ "$code" = "200" ] && ready=1 && break
  sleep 2
done
[ -z "$ready" ] && { echo "SERVER FAILED"; exit 1; }
echo "server up"

ref() { # ref <accessible-name-regex> → bare eN of the first matching element
  $AB snapshot -i 2>/dev/null | rg "$1" | head -1 | rg -o 'e[0-9]+' | head -1
}

# ══ Seed: two QA products + two priced purchases ═══════════════════════
# location_id is required (demo 4.7.1 schema: NOT NULL).
P1=$(curl -s -X POST "$BASE/api/grocy/objects/products" -H 'Content-Type: application/json' \
  -d '{"name":"QA25 Хлеб","qu_id_purchase":2,"qu_id_stock":2,"location_id":3}' | python3 -c "import json,sys; print(json.load(sys.stdin)['created_object_id'])")
P2=$(curl -s -X POST "$BASE/api/grocy/objects/products" -H 'Content-Type: application/json' \
  -d '{"name":"QA25 Батон","qu_id_purchase":2,"qu_id_stock":2,"location_id":3}' | python3 -c "import json,sys; print(json.load(sys.stdin)['created_object_id'])")
curl -s -X POST "$BASE/api/grocy/stock/products/$P1/add" -H 'Content-Type: application/json' \
  -d '{"amount":1,"price":12.5}' -o /dev/null
curl -s -X POST "$BASE/api/grocy/stock/products/$P1/add" -H 'Content-Type: application/json' \
  -d '{"amount":2,"price":14.0,"best_before_date":"2026-12-01"}' -o /dev/null
echo "seed: P1=$P1 P2=$P2 (2 priced purchases on P1)"

# ══ DESKTOP 1280×900 ═══════════════════════════════════════════════════
$AB set viewport 1280 900 >/dev/null

# 1. Product page: the price history section (newest first, store column).
$AB open "$BASE/?view=product&id=$P1" >/dev/null; sleep 8
$AB screenshot "$OUT/01-product-price-history.png" >/dev/null
$AB snapshot -i 2>/dev/null | rg -q "История цен" || { echo "FAIL: no price history section"; exit 1; }
echo "price history section present"

# 2. Journal: table mode, select the fresh purchase, export XLSX + CSV.
$AB eval "localStorage.setItem('kladovaya-list-journal', JSON.stringify({mode:'table',pageSize:25}))" >/dev/null
$AB open "$BASE/?view=history" >/dev/null; sleep 8
$AB find role checkbox click --name "QA25 Хлеб" >/dev/null; sleep 2
# The bulk bar proves the selection (plain <p> text is not in a11y snapshots).
$AB snapshot -i 2>/dev/null | rg -q 'button "XLSX"' || { echo "FAIL: journal selection"; exit 1; }
$AB snapshot -i 2>/dev/null | rg -q 'button "CSV"' || { echo "FAIL: no CSV button"; exit 1; }
$AB screenshot "$OUT/02-journal-selection.png" >/dev/null
xRef=$(ref 'button "XLSX"')
$AB download "$xRef" "$QA/qa25-journal.xlsx" >/dev/null
[ -s "$QA/qa25-journal.xlsx" ] || { echo "FAIL: xlsx download"; exit 1; }
# Re-select (the export cleared it), then take the CSV file.
$AB find role checkbox click --name "QA25 Хлеб" >/dev/null; sleep 2
cRef=$(ref 'button "CSV"')
$AB download "$cRef" "$QA/qa25-journal.csv" >/dev/null
[ -s "$QA/qa25-journal.csv" ] || { echo "FAIL: csv download"; exit 1; }
echo "journal downloads taken"

# 3. Master data: copy opens the prefilled edit form (cancel — no rename).
$AB open "$BASE/?view=master" >/dev/null; sleep 10
$AB find role button click --name "Копировать — QA25 Хлеб" >/dev/null; sleep 3
$AB screenshot "$OUT/03-copy-form.png" >/dev/null
$AB snapshot -i 2>/dev/null | rg -q "Изменить · Товары" || { echo "FAIL: copy form did not open"; exit 1; }
$AB press Escape >/dev/null; sleep 1
echo "copy flow ok"

# 4. Merge QA25 Хлеб into QA25 Батон.
$AB find role button click --name "Объединить — QA25 Хлеб" >/dev/null; sleep 2
$AB screenshot "$OUT/04-merge-dialog.png" >/dev/null
$AB find role radio click --name "QA25 Батон" >/dev/null; sleep 1
$AB find role button click --name "Объединить" >/dev/null; sleep 6
$AB screenshot "$OUT/05-merge-done.png" >/dev/null
# Exact-name check: the step-3 copy («Copy of QA25 Хлеб») legitimately
# contains the merged name as a substring.
MergedGone=$(curl -s "$BASE/api/grocy/objects/products" | python3 -c "import json,sys; print(all(r['name'] != 'QA25 Хлеб' for r in json.load(sys.stdin)))")
[ "$MergedGone" = "True" ] || { echo "FAIL: merged product still present"; exit 1; }
StockMoved=$(curl -s "$BASE/api/grocy/stock" | python3 -c "import json,sys; print(next((r['amount'] for r in json.load(sys.stdin) if r['product']['name']=='QA25 Батон'), 0))")
echo "merge ok: QA25 Хлеб absorbed, QA25 Батон stock=$StockMoved"

# ══ MOBILE 390×844 ═════════════════════════════════════════════════════
$AB set viewport 390 844 >/dev/null
$AB open "$BASE/?view=product&id=$P2" >/dev/null; sleep 7
$AB screenshot "$OUT/06-mobile-product.png" >/dev/null
$AB eval "localStorage.removeItem('kladovaya-list-journal')" >/dev/null
$AB open "$BASE/?view=history" >/dev/null; sleep 7
$AB find role checkbox click --name "QA25 Батон" >/dev/null; sleep 2
$AB screenshot "$OUT/07-mobile-journal-selection.png" >/dev/null

# ══ Validate the downloads ═════════════════════════════════════════════
python3 - "$QA/qa25-journal.xlsx" <<'PY'
import sys, zipfile
z = zipfile.ZipFile(sys.argv[1])
assert z.testzip() is None
sheet = z.read("xl/worksheets/sheet1.xml").decode("utf-8")
assert "QA25 Хлеб" in sheet, "product name missing"
assert "Покупка" in sheet, "type label missing"
assert "2026-10-21" in sheet, "timestamp missing"
print("xlsx OK:", len(z.namelist()), "parts, row data present")
PY
python3 - "$QA/qa25-journal.csv" <<'PY'
import sys, csv, io
raw = open(sys.argv[1], "rb").read()
assert raw[:3] == b"\xef\xbb\xbf", "BOM missing"
text = raw.decode("utf-8-sig")
assert "\r\n" in text, "CRLF missing"
rows = list(csv.reader(io.StringIO(text)))
assert rows[0] == ["Продукт", "Кол-во", "Тип", "Время"], rows[0]
assert any(r[0] == "QA25 Хлеб" and r[2] == "Покупка" for r in rows[1:]), rows[1:]
print("csv OK:", len(rows) - 1, "data rows")
PY

# ══ Cleanup: remove every leftover QA25 product ════════════════════════
for id in $(curl -s "$BASE/api/grocy/objects/products" | python3 -c "import json,sys; print(' '.join(str(r['id']) for r in json.load(sys.stdin) if 'QA25' in r['name']))"); do
  curl -s -X DELETE "$BASE/api/grocy/objects/products/$id" -o /dev/null
done
Left=$(curl -s "$BASE/api/grocy/objects/products" | python3 -c "import json,sys; print(sum('QA25' in r['name'] for r in json.load(sys.stdin)))")
[ "$Left" = "0" ] || { echo "FAIL: cleanup left $Left products"; exit 1; }
echo "cleanup ok"
echo "DONE: $(ls "$OUT" | wc -l) shots"

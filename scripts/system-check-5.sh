#!/usr/bin/env bash
# Live golden-path check (iteration #5): add-missing → shopping list,
# cook → stock consumption, verified against the live demo API.
set -u
cd /home/z/my-project

bun run dev > /tmp/kladovaya-dev.log 2>&1 &
SERVER_PID=$!
for i in $(seq 1 60); do
  code=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/ --max-time 5 || true)
  [ "$code" = "200" ] && break
  sleep 2
done
sleep 10
for v in "recipes" "recipe&id=11" "shopping"; do
  curl -s -o /dev/null "http://localhost:3000/?view=$v" --max-time 90 || true
done
sleep 3

AB="agent-browser"
$AB set viewport 1920 1080

api() { curl -s --max-time 15 "https://demo.grocy.info/api/$1"; }

echo "=== BEFORE: творог stock + list items ==="
api "stock" | python3 -c "
import json,sys
rows=json.load(sys.stdin)
for r in rows:
    if r['product_id'] in (4,): print('stock p4 (Творог):', r['amount'])
    if r['product_id'] in (7,): print('stock p7 (Яйца):', r['amount'])
"
api "objects/shopping_list" | python3 -c "
import json,sys
rows=json.load(sys.stdin)
print('list rows for Творог:', [ (r['amount'], r['shopping_list_id']) for r in rows if r['product_id']==4 ])
"

# --- 1) Add missing to shopping list via UI ---
$AB open "http://localhost:3000/?view=recipe&id=11" >/dev/null
sleep 5
$AB find role button click --name "Недостающее — в покупки" >/dev/null 2>&1 || true
sleep 2
$AB screenshot docs/project/vision-qa-5/system-1-add-missing.png >/dev/null 2>&1 || true
$AB find role button click --name "Добавить в покупки" >/dev/null 2>&1 || true
sleep 3

echo "=== AFTER add-missing: list rows for Творог ==="
api "objects/shopping_list" | python3 -c "
import json,sys
rows=json.load(sys.stdin)
print('list rows for Творог:', [ (r['amount'], r['shopping_list_id']) for r in rows if r['product_id']==4 ])
"

# --- 2) Cook via UI ---
$AB open "http://localhost:3000/?view=recipe&id=11" >/dev/null
sleep 5
$AB find role button click --name "Приготовить" >/dev/null 2>&1 || true
sleep 2
$AB screenshot docs/project/vision-qa-5/system-2-cook.png >/dev/null 2>&1 || true
$AB find role button click --name "Списать и приготовить" >/dev/null 2>&1 || true
sleep 4

echo "=== AFTER cook: stock ==="
api "stock" | python3 -c "
import json,sys
rows=json.load(sys.stdin)
for r in rows:
    if r['product_id'] in (4,7): print('stock:', r['product_id'], r['amount'])
"

# --- 3) Meal plan screenshot after -1 fix (mobile) ---
$AB set viewport 390 844 >/dev/null 2>&1 || true
sleep 1
$AB open "http://localhost:3000/?view=recipes" >/dev/null
sleep 4
$AB find role tab click --name "План питания" >/dev/null 2>&1 || true
sleep 3
$AB screenshot docs/project/vision-qa-5/11-meal-plan-mobile.png

$AB close >/dev/null 2>&1 || true
kill $SERVER_PID 2>/dev/null
echo "DONE"

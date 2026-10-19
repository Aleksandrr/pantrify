#!/usr/bin/env bash
# Live golden-path check (iteration #6): household module against demo.grocy.info.
# 1) execute chore via UI → chores_log row + schedule shift
# 2) charge battery via UI → battery_charge_cycles row
# 3) complete task via UI checkbox → done + done_timestamp
# 4) equipment manual through the app BFF → 200 application/pdf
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
curl -s -o /dev/null "http://localhost:3000/?view=household" --max-time 90 || true
sleep 3

AB="agent-browser"
$AB set viewport 1920 1080

api() { curl -s --max-time 15 "https://demo.grocy.info/api/$1"; }

# Click with retries — React re-renders (invalidation refetch) can race the click.
click_retry() {
  local role="$1" name="$2"
  for i in 1 2 3 4 5; do
    if $AB find role "$role" click --name "$name" >/dev/null 2>&1; then
      echo "click ok: $name"
      return 0
    fi
    sleep 2
  done
  echo "click FAILED: $name"
  return 1
}

echo "=== BEFORE: Вынести мусор / АА пульт ТВ / Купить фильтр ==="
api "chores" | python3 -c "
import json,sys
for r in json.load(sys.stdin):
    if r['chore_name'] == 'Вынести мусор':
        print('chore next:', r['next_estimated_execution_time'], '| last:', r['last_tracked_time'])
"
api "batteries" | python3 -c "
import json,sys
for r in json.load(sys.stdin):
    if r['battery']['name'] == 'АА пульт ТВ':
        print('battery next:', r['next_estimated_charge_time'], '| last:', r['last_tracked_time'])
"
api "objects/tasks" | python3 -c "
import json,sys
for r in json.load(sys.stdin):
    if r['name'] == 'Купить фильтр для воды':
        print('task done:', r['done'], '| done_timestamp:', r['done_timestamp'])
"

# --- 1) Execute the chore via UI ---
$AB open "http://localhost:3000/?view=household" >/dev/null
$AB wait --load networkidle >/dev/null 2>&1 || true
sleep 5
$AB screenshot docs/project/vision-qa-6/system-1-chores.png >/dev/null 2>&1 || true
click_retry button "Отметить — Вынести мусор"
sleep 4

echo "=== AFTER execute: chore log + next ==="
api "chores" | python3 -c "
import json,sys
for r in json.load(sys.stdin):
    if r['chore_name'] == 'Вынести мусор':
        print('chore next:', r['next_estimated_execution_time'], '| last:', r['last_tracked_time'])
"

# --- 2) Charge the battery via UI (Batteries tab) ---
click_retry tab "Батарейки"
sleep 5
$AB screenshot docs/project/vision-qa-6/system-2-batteries.png >/dev/null 2>&1 || true
click_retry button "Зарядить — АА пульт ТВ"
sleep 4

echo "=== AFTER charge: battery log + next ==="
api "batteries" | python3 -c "
import json,sys
for r in json.load(sys.stdin):
    if r['battery']['name'] == 'АА пульт ТВ':
        print('battery next:', r['next_estimated_charge_time'], '| last:', r['last_tracked_time'])
"

# --- 3) Complete the task via UI (Tasks tab checkbox) ---
click_retry tab "Задачи"
sleep 5
$AB screenshot docs/project/vision-qa-6/system-3-tasks.png >/dev/null 2>&1 || true
click_retry checkbox "Отметить — Купить фильтр для воды"
sleep 4

echo "=== AFTER complete: task state ==="
api "objects/tasks" | python3 -c "
import json,sys
for r in json.load(sys.stdin):
    if r['name'] == 'Купить фильтр для воды':
        print('task done:', r['done'], '| done_timestamp:', r['done_timestamp'])
"

# --- 4) Equipment manual through the app BFF ---
B64=$(printf 'dyson-v8-manual.pdf' | base64)
echo "=== BFF manual fetch ==="
curl -s -o /tmp/manual-via-bff.pdf -w "manual via BFF: %{http_code}, %{size_download} bytes, %{content_type}\n" \
  "http://localhost:3000/api/grocy/files/equipmentmanuals/$B64"
head -c 8 /tmp/manual-vff.pdf 2>/dev/null || head -c 8 /tmp/manual-via-bff.pdf; echo ""

kill $SERVER_PID 2>/dev/null
echo "system-check-6 done"

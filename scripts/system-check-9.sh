#!/usr/bin/env bash
# Live golden-path check (iteration #9): chore assignments, reschedule and
# merge against demo.grocy.info. Works on disposable chores created via the
# API and cleaned up at the end (public instance, plans/009 risks).
# 1) disposable chore + executions → form: assignment type + user chip → save
#    → API: assignment_type/config set, next_execution_assigned_to_user_id recalculated
# 2) detail → «Перенести…» → date → save → API: rescheduled_date, view row shifted
# 3) detail → «сбросить» → API: rescheduled_date null again
# 4) second disposable chore + execution → detail → «Объединить…» → API: journal moved,
#    absorbed chore gone
set -u
cd /home/z/my-project

GROCY_BASE_URL=https://demo.grocy.info bun run dev > /tmp/kladovaya-dev.log 2>&1 &
SERVER_PID=$!
for i in $(seq 1 60); do
  code=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/ --max-time 5 || true)
  [ "$code" = "200" ] && break
  sleep 2
done
sleep 8

AB="agent-browser"
$AB set viewport 1920 1080

api() { curl -s --max-time 15 "https://demo.grocy.info/api/$1"; }
api_put() { curl -s -X PUT --max-time 15 "https://demo.grocy.info/api/$1" -H "Content-Type: application/json" --data-binary "$2" -o /dev/null -w "%{http_code}"; }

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

mkdir -p docs/project/vision-qa-9

# ── disposable data ─────────────────────────────────────────────────────────
MARK="СИС9"
CHORE1=$(curl -s -X POST "https://demo.grocy.info/api/objects/chores" -H "Content-Type: application/json" --data-binary "$(python3 -c "
import json, datetime
start = (datetime.date.today() - datetime.timedelta(days=10)).isoformat()
print(json.dumps({
    'name': '${MARK}-Дело',
    'description': None,
    'period_type': 'weekly',
    'period_config': 'monday,friday',
    'period_interval': 1,
    'track_date_only': 1,
    'rollover': 0,
    'active': 1,
    'start_date': start,
}))
")" | python3 -c "import json,sys; print(json.load(sys.stdin)['created_object_id'])")
CHORE2=$(curl -s -X POST "https://demo.grocy.info/api/objects/chores" -H "Content-Type: application/json" --data-binary "$(python3 -c "
import json
print(json.dumps({'name': '${MARK}-Поглощение', 'period_type': 'manually', 'period_interval': 1, 'track_date_only': 1, 'active': 1}))
")" | python3 -c "import json,sys; print(json.load(sys.stdin)['created_object_id'])")
echo "disposable chores: keep=$CHORE1 remove=$CHORE2"
# journal entries so rotation/merge have something to work with
curl -s -X POST "https://demo.grocy.info/api/chores/$CHORE1/execute" -H "Content-Type: application/json" -d '{}' -o /dev/null
curl -s -X POST "https://demo.grocy.info/api/chores/$CHORE2/execute" -H "Content-Type: application/json" -d '{}' -o /dev/null
USER1=$(api "users" | python3 -c "import json,sys; print(json.load(sys.stdin)[0]['id'])")
USER1_NAME=$(api "users" | python3 -c "import json,sys; print(json.load(sys.stdin)[0]['display_name'])")
echo "users: first=$USER1 ($USER1_NAME)"

cleanup() {
  curl -s -X DELETE "https://demo.grocy.info/api/objects/chores/$CHORE1" -o /dev/null
  curl -s -X DELETE "https://demo.grocy.info/api/objects/chores/$CHORE2" -o /dev/null || true
  echo "cleanup done"
}
trap cleanup EXIT

echo "=== 1) Chore form: assignment rotation + recalc ==="
$AB open "http://localhost:3000/?view=household" >/dev/null
sleep 6
$AB find placeholder "Найти дело…" fill "${MARK}" >/dev/null 2>&1 || true
sleep 3
EDIT_BTN=$($AB snapshot 2>/dev/null | rg -o "button \"Изменить — ${MARK}[^\"*]*\"" | head -1 | rg -o '"[^"]+"' | tr -d '"')
echo "edit button: $EDIT_BTN"
click_retry button "$EDIT_BTN"
sleep 4
# assignment type: «кто выполнял реже всех»
$AB find role combobox click --name "Кому назначается" >/dev/null 2>&1 || true
sleep 2
click_retry option "Кто выполнял реже всех"
sleep 2
# pick the first user chip
click_retry button "$USER1_NAME"
sleep 1
$AB screenshot docs/project/vision-qa-9/system-1-assignment-form.png >/dev/null 2>&1 || true
click_retry button "Сохранить"
sleep 6
api "objects/chores" | python3 -c "
import json,sys
rows = [r for r in json.load(sys.stdin) if r['id'] == $CHORE1]
r = rows[0]
print('assignment_type:', r['assignment_type'])
print('assignment_config:', r['assignment_config'])
print('next_assigned:', r['next_execution_assigned_to_user_id'])
"
api "chores" | python3 -c "
import json,sys
rows = [r for r in json.load(sys.stdin) if r['chore_id'] == $CHORE1]
print('view next_assigned_user:', rows[0]['next_execution_assigned_user']['username'] if rows and rows[0]['next_execution_assigned_user'] else None)
"

echo "=== 2) Reschedule the next execution ==="
click_retry button "${MARK}-Дело"
sleep 4
click_retry button "Перенести…"
sleep 3
NEWDATE=$(python3 -c "import datetime; print((datetime.date.today()+datetime.timedelta(days=20)).isoformat())")
if $AB find label "Новая дата и время" fill "$NEWDATE" >/dev/null 2>&1; then
  sleep 1
else
  $AB find role textbox fill "$NEWDATE" >/dev/null 2>&1 || true
  sleep 1
fi
$AB screenshot docs/project/vision-qa-9/system-2-reschedule-dialog.png >/dev/null 2>&1 || true
click_retry button "Сохранить"
sleep 6
api "objects/chores" | python3 -c "
import json,sys
rows = [r for r in json.load(sys.stdin) if r['id'] == $CHORE1]
print('rescheduled_date:', rows[0]['rescheduled_date'])
"
api "chores" | python3 -c "
import json,sys
rows = [r for r in json.load(sys.stdin) if r['chore_id'] == $CHORE1]
print('view next_execution:', rows[0]['next_estimated_execution_time'], 'is_rescheduled:', rows[0]['is_rescheduled'])
"

echo "=== 3) Clear the reschedule ==="
click_retry button "${MARK}-Дело"
sleep 4
click_retry button "сбросить"
sleep 6
api "objects/chores" | python3 -c "
import json,sys
rows = [r for r in json.load(sys.stdin) if r['id'] == $CHORE1]
print('rescheduled_date after reset:', rows[0]['rescheduled_date'])
"

echo "=== 4) Merge the disposable chore into this one ==="
click_retry button "${MARK}-Дело"
sleep 4
click_retry button "Объединить…"
sleep 3
$AB find role combobox click --name "Поглотить (будет удалено)" >/dev/null 2>&1 || true
sleep 2
click_retry option "${MARK}-Поглощение"
sleep 2
$AB screenshot docs/project/vision-qa-9/system-3-merge-dialog.png >/dev/null 2>&1 || true
click_retry button "Объединить"
sleep 6
echo "absorbed chore GET status: $(curl -s -o /dev/null -w "%{http_code}" --max-time 10 "https://demo.grocy.info/api/objects/chores/$CHORE2")"
api "objects/chores_log" | python3 -c "
import json,sys
rows = [r for r in json.load(sys.stdin) if r['chore_id'] == $CHORE1]
print('journal entries on kept chore:', len(rows))
"

echo "=== done ==="
kill $SERVER_PID 2>/dev/null || true
pkill -f "next dev" 2>/dev/null || true
exit 0

#!/usr/bin/env bash
# Vision QA capture (iteration #9 «Назначения / перенос / объединение дел»):
# dev-server → warm → screenshots → kill. Viewport per design.md §0: 1920×1080.
# All dialogs are opened and CANCELLED — demo data stays untouched (the
# rescheduled badge uses a temporary API-set date which is reset afterwards).
set -u
cd /home/z/my-project

OUT=docs/project/vision-qa-9
mkdir -p "$OUT"

node scripts/seed-demo.mjs > /tmp/kladovaya-seed.log 2>&1 || true

GROCY_BASE_URL=https://demo.grocy.info bun run dev > /tmp/kladovaya-dev.log 2>&1 &
SERVER_PID=$!

ready=""
for i in $(seq 1 60); do
  code=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/ --max-time 5 || true)
  if [ "$code" = "200" ]; then ready=yes; break; fi
  sleep 2
done
if [ -z "$ready" ]; then
  echo "SERVER FAILED TO START"; tail -40 /tmp/kladovaya-dev.log; kill $SERVER_PID 2>/dev/null; exit 1
fi
echo "server up, warming…"
sleep 12
curl -s -o /dev/null "http://localhost:3000/?view=household" --max-time 90 || true
sleep 3

AB="agent-browser"
$AB set viewport 1920 1080

api() { curl -s --max-time 15 "https://demo.grocy.info/api/$1"; }

snap() {
  $AB screenshot "$OUT/$1" >/dev/null 2>&1
  sleep "${2:-1}"
}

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

close_dialog() {
  click_retry button "Закрыть" || { $AB press Escape >/dev/null 2>&1; sleep 1; }
}

# 01 обзор дел с бейджем «перенесено» (временная дата через API, потом сброс)
CHORE_ID=$(api "objects/chores" | python3 -c "
import json,sys
for r in json.load(sys.stdin):
    if r['name'] == 'Вынести мусор': print(r['id'])
")
NEXTD=$(python3 -c "import datetime; print((datetime.date.today()+datetime.timedelta(days=9)).isoformat())")
curl -s -X PUT "https://demo.grocy.info/api/objects/chores/$CHORE_ID" -H "Content-Type: application/json" --data-binary "{\"rescheduled_date\":\"$NEXTD\"}" -o /dev/null
$AB open "http://localhost:3000/?view=household" >/dev/null
$AB wait --load networkidle >/dev/null 2>&1 || true
sleep 5
snap 01-chores-rescheduled-badge.png
# сброс переноса сразу после снимка
curl -s -X PUT "https://demo.grocy.info/api/objects/chores/$CHORE_ID" -H "Content-Type: application/json" --data-binary '{"rescheduled_date":null,"rescheduled_next_execution_assigned_to_user_id":null}' -o /dev/null
echo "reschedule badge state reset"

# 02 форма дела: секция «Кому назначается» — тип + чипы участников
click_retry button "Изменить — Вынести мусор"
sleep 4
$AB find role combobox click --name "Кому назначается" >/dev/null 2>&1 || true
sleep 2
click_retry option "По очереди (по алфавиту)"
sleep 2
click_retry button "Demo User"
click_retry button "Demo User 2"
sleep 1
snap 02-chore-form-assignment.png
click_retry button "Отмена"
sleep 1

# 03 карточка дела: факт «Перенесено…» + действия в подвале
$AB find role button click --name "Вынести мусор" >/dev/null 2>&1 || click_retry button "Вынести мусор"
sleep 4
snap 03-chore-detail-actions.png

# 04 диалог переноса
click_retry button "Перенести…"
sleep 3
snap 04-reschedule-dialog.png
close_dialog
sleep 1
close_dialog
sleep 1

# 05 диалог объединения
click_retry button "Вынести мусор"
sleep 4
click_retry button "Объединить…"
sleep 3
$AB find role combobox click --name "Поглотить (будет удалено)" >/dev/null 2>&1 || true
sleep 2
OTHER=$(api "objects/chores" | python3 -c "
import json,sys
rows = [r for r in json.load(sys.stdin) if r['name'] != 'Вынести мусор' and 'Copy' not in r['name']]
print(rows[0]['name'] if rows else '')
")
if [ -n "$OTHER" ]; then
  click_retry option "$OTHER"
  sleep 1
fi
snap 05-merge-dialog.png
click_retry button "Отмена"
sleep 1
close_dialog
sleep 1

# 06 форма дела с назначением в тёмной теме
$AB eval "document.documentElement.classList.add('dark')" >/dev/null 2>&1 || true
sleep 1
click_retry button "Изменить — Вынести мусор"
sleep 4
$AB find role combobox click --name "Кому назначается" >/dev/null 2>&1 || true
sleep 2
click_retry option "Случайный участник"
sleep 2
snap 06-chore-form-assignment-dark.png
click_retry button "Отмена"
sleep 1
$AB eval "document.documentElement.classList.remove('dark')" >/dev/null 2>&1 || true
sleep 1

# 07 мобильная карточка дела с действиями
$AB set viewport 390 844
$AB open "http://localhost:3000/?view=household" >/dev/null
sleep 5
click_retry button "Вынести мусор"
sleep 4
snap 07-chore-detail-mobile.png

kill $SERVER_PID 2>/dev/null
echo "vision-qa-9 capture done: $OUT"

#!/usr/bin/env bash
# Vision QA capture (iteration #6 «Бытовой блок»): dev-server → warm →
# screenshots → kill, all in one invocation (the platform reaps background
# processes between commands). Viewport per design.md §0: 1920×1080.
set -u
cd /home/z/my-project

OUT=docs/project/vision-qa-6
mkdir -p "$OUT"

# restore the canonical demo state
node scripts/seed-demo.mjs > /tmp/kladovaya-seed.log 2>&1 || true

# 1) dev server
bun run dev > /tmp/kladovaya-dev.log 2>&1 &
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

snap() { # snap <file> <post-sleep>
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

# 01 household / chores desktop (urgency badges, stat cards)
$AB open "http://localhost:3000/?view=household" >/dev/null
$AB wait --load networkidle >/dev/null 2>&1 || true
sleep 5
snap 01-household-chores.png

# 02 chore detail dialog (journal, facts, action block)
click_retry button "Помыть пол"
sleep 3
snap 02-chore-detail.png
close_dialog

# 03 tasks tab (quick add, checkboxes, done section)
click_retry tab "Задачи"
sleep 4
snap 03-household-tasks.png

# 04 batteries tab (schedule badges, charge buttons)
click_retry tab "Батарейки"
sleep 4
snap 04-household-batteries.png

# 05 equipment tab + detail with manual link
click_retry tab "Оборудование"
sleep 4
snap 05-household-equipment.png
click_retry button "Пылесос Dyson V8"
sleep 3
snap 06-equipment-detail.png
close_dialog

# 07 chore form (schedule constructor)
click_retry tab "Дела"
sleep 3
click_retry button "Новое дело"
sleep 3
snap 07-chore-form.png
close_dialog

# 08 dark mode chores
$AB eval "document.documentElement.classList.add('dark')" >/dev/null 2>&1 || true
sleep 1
snap 08-household-dark.png
$AB eval "document.documentElement.classList.remove('dark')" >/dev/null 2>&1 || true
sleep 1

# 09 mobile viewport chores
$AB set viewport 390 844
$AB open "http://localhost:3000/?view=household" >/dev/null
sleep 5
snap 09-household-mobile.png 2

# 10 mobile tasks tab (7-column bottom nav visible)
click_retry tab "Задачи"
sleep 4
snap 10-tasks-mobile.png

kill $SERVER_PID 2>/dev/null
echo "vision-qa-6 capture done: $OUT"

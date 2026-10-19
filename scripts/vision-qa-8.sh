#!/usr/bin/env bash
# Vision QA capture (iteration #8 «Календарь + свои поля в быту + картинки»):
# dev-server → warm → screenshots → kill. Viewport per design.md §0: 1920×1080.
set -u
cd /home/z/my-project

OUT=docs/project/vision-qa-8
mkdir -p "$OUT"

# restore the canonical demo state (pictures + household userfield values)
node scripts/seed-demo.mjs > /tmp/kladovaya-seed.log 2>&1 || true

# 1) dev server (demo через env — свежий профиль браузера без cookie)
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

# 01 household: пять вкладок, включая «Календарь»
$AB open "http://localhost:3000/?view=household" >/dev/null
$AB wait --load networkidle >/dev/null 2>&1 || true
sleep 5
snap 01-household-tabs.png

# 02 календарь: месяц, чипы источников, события
click_retry tab "Календарь"
sleep 5
snap 02-calendar-month.png

# 03 календарь: день-диалог со всеми событиями
if $AB find role button click --name "Показать все события дня" >/dev/null 2>&1; then
  sleep 3
  snap 03-calendar-day-dialog.png
  close_dialog
  sleep 1
fi

# 04 календарь в тёмной теме
$AB eval "document.documentElement.classList.add('dark')" >/dev/null 2>&1 || true
sleep 1
snap 04-calendar-dark.png
$AB eval "document.documentElement.classList.remove('dark')" >/dev/null 2>&1 || true
sleep 1

# 05 карточка дела из календаря: поле «Зона»
click_retry tab "Календарь" 2>/dev/null || true
sleep 2
CHORE_BTN=$($AB snapshot 2>/dev/null | rg -o 'button "Дела: [^"]+"' | head -1 | rg -o '"[^"]+"' | tr -d '"')
if [ -n "$CHORE_BTN" ]; then
  click_retry button "$CHORE_BTN"
  sleep 4
  snap 05-chore-dialog-userfield.png
  close_dialog
  sleep 1
fi

# 06 форма дела: секция «Свои поля» с «Зона»
$AB open "http://localhost:3000/?view=household" >/dev/null
sleep 5
click_retry tab "Дела"
sleep 3
CHORE_EDIT=$($AB snapshot 2>/dev/null | rg -o 'button "Изменить — [^"]+"' | head -1 | rg -o '"[^"]+"' | tr -d '"')
click_retry button "$CHORE_EDIT"
sleep 4
snap 06-chore-form-userfields.png
close_dialog
sleep 1

# 07 форма товара: картинка (превью сид-картинки + «Заменить»/«Убрать»)
$AB open "http://localhost:3000/?view=master" >/dev/null
sleep 6
click_retry button "Изменить — Молоко 2,5% 1 л"
sleep 4
snap 07-product-form-picture.png
close_dialog
sleep 1

# 08 карточка рецепта: картинка «Сырники»
RID=$(curl -s --max-time 15 "https://demo.grocy.info/api/objects/recipes" | python3 -c "
import json,sys
for r in json.load(sys.stdin):
    if r['name'] == 'Сырники': print(r['id'])
")
$AB open "http://localhost:3000/?view=recipe&id=$RID" >/dev/null
sleep 5
snap 08-recipe-detail-picture.png

# 09 мобильный календарь: агенда месяца
$AB set viewport 390 844
$AB open "http://localhost:3000/?view=household" >/dev/null
sleep 5
click_retry tab "Календарь"
sleep 4
snap 09-calendar-mobile.png

kill $SERVER_PID 2>/dev/null
echo "vision-qa-8 capture done: $OUT"

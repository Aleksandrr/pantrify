#!/usr/bin/env bash
# Vision QA capture (iteration #7 «Свои списки на лету»): dev-server → warm →
# screenshots → kill, all in one invocation (the platform reaps background
# processes between commands). Viewport per design.md §0: 1920×1080.
set -u
cd /home/z/my-project

OUT=docs/project/vision-qa-7
mkdir -p "$OUT"

# restore the canonical demo state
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
curl -s -o /dev/null "http://localhost:3000/?view=master" --max-time 90 || true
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

fill_inline() {
  local text="$1"
  for i in 1 2 3; do
    if $AB find placeholder "Новое значение" fill "$text" >/dev/null 2>&1; then
      echo "fill ok: $text"
      return 0
    fi
    sleep 2
  done
  echo "fill FAILED: $text"
  return 1
}

close_dialog() {
  click_retry button "Закрыть" || { $AB press Escape >/dev/null 2>&1; sleep 1; }
}

# 01 custom data tab: entity list + records (title-buttons, values rendering)
$AB open "http://localhost:3000/?view=master" >/dev/null
$AB wait --load networkidle >/dev/null 2>&1 || true
sleep 5
click_retry tab "Своё"
sleep 5
snap 01-custom-records.png

# 02 record dialog: preset-list select + checklist chips
click_retry button "Изменить — Набор ножей — Кухня, верхний ящик"
sleep 4
snap 02-record-dialog.png

# 03 inline add row open (preset-list) — визуальная проверка строки ввода
$AB find role combobox click --name "Состояние" >/dev/null 2>&1 || true
sleep 2
click_retry option "Добавить значение…"
sleep 2
snap 03-inline-add-row.png

# 04 value committed: селект показывает новое значение, чип «На гарантию» активен
fill_inline "В идеале"
$AB press Enter >/dev/null 2>&1 || true
sleep 5
snap 04-inline-added-selected.png
close_dialog

# 05 checklist chips: тогглы + чип добавления в тёмной теме
click_retry button "Изменить — Набор ножей — Кухня, верхний ящик"
sleep 4
$AB eval "document.documentElement.classList.add('dark')" >/dev/null 2>&1 || true
sleep 1
snap 05-record-dialog-dark.png
close_dialog
$AB eval "document.documentElement.classList.remove('dark')" >/dev/null 2>&1 || true
sleep 1

# 06 userfield editor: полный список нативных типов
click_retry button "Новое поле"
sleep 3
$AB find role combobox click --name "Тип поля" >/dev/null 2>&1 || true
sleep 2
snap 06-userfield-types.png
$AB press Escape >/dev/null 2>&1 || true
close_dialog

# 07 product dialog: chips «Где купить» (preset-checklist на товаре)
click_retry tab "Товары"
sleep 4
click_retry button "Изменить — Молоко 2,5% 1 л"
sleep 4
snap 07-product-dialog-chips.png
close_dialog

# 08 mobile viewport: запись с чипами
$AB set viewport 390 844
$AB open "http://localhost:3000/?view=master" >/dev/null
sleep 5
click_retry tab "Своё"
sleep 4
click_retry button "Изменить — Набор ножей — Кухня, верхний ящик"
sleep 4
snap 08-record-mobile.png

kill $SERVER_PID 2>/dev/null
echo "vision-qa-7 capture done: $OUT"

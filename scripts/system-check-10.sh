#!/usr/bin/env bash
# Live golden-path check (iteration #10): shell 2.0 — account menu with avatar,
# calendar as its own view with the day card, custom assets in the sidebar.
# Works against demo.grocy.info; disposable data (task, avatar) cleaned up.
set -u
cd /home/z/my-project

OUT=docs/project/vision-qa-10
mkdir -p "$OUT"

node scripts/seed-demo.mjs > /tmp/kladovaya-seed.log 2>&1 || true

GROCY_BASE_URL=https://demo.grocy.info bun run dev > /tmp/kladovaya-dev.log 2>&1 &
SERVER_PID=$!
for i in $(seq 1 60); do
  code=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/ --max-time 5 || true)
  [ "$code" = "200" ] && break
  sleep 2
done
sleep 12

AB="agent-browser"
$AB set viewport 1920 1080

api() { curl -s --max-time 15 "https://demo.grocy.info/api/$1"; }
api_del() { curl -s -X DELETE --max-time 15 "https://demo.grocy.info/api/$1" -o /dev/null -w "%{http_code}"; }

PASS=0; FAIL=0
check() { if [ "$1" = "0" ]; then PASS=$((PASS+1)); echo "PASS: $2"; else FAIL=$((FAIL+1)); echo "FAIL: $2"; fi }

click_retry() {
  local role="$1" name="$2"
  for i in 1 2 3 4 5 6; do
    if $AB find role "$role" click --name "$name" >/dev/null 2>&1; then
      echo "click ok: $name"
      return 0
    fi
    sleep 2
  done
  echo "click FAILED: $name"
  return 1
}

text_has() {
  # CSS text-transform:uppercase меняет innerText — сравниваем без регистра.
  $AB eval "document.body.innerText.toLowerCase().includes('${1,,}')" 2>/dev/null | tail -1 | grep -q "true"
}

echo "── 1) сайдбар: блок аккаунта, календарь и свои активы; настройки убраны"
$AB open "http://localhost:3000/" >/dev/null
$AB wait --load networkidle >/dev/null 2>&1 || true
sleep 5
$AB screenshot "$OUT/system-1-sidebar.png" >/dev/null 2>&1 || true

$AB find role button click --name "Календарь" >/dev/null 2>&1; check $? "сайдбар: пункт «Календарь»"
$AB find role button click --name "Домашний инвентарь" >/dev/null 2>&1; check $? "сайдбар: свой актив «Домашний инвентарь»"
sleep 3
text_has "Demo User"; check $? "сайдбар: имя пользователя (блок аккаунта)"
$AB find role button click --name "Настройки" >/dev/null 2>&1; [ $? -ne 0 ]; check $? "сайдбар: пункта «Настройки» больше нет"

echo "── 2) меню аккаунта: тема + настройки"
click_retry button "Аккаунт"
sleep 2
$AB screenshot "$OUT/system-2-account-menu.png" >/dev/null 2>&1 || true
$AB find role menuitemradio click --name "Тёмная" >/dev/null 2>&1
sleep 2
DARK=$($AB eval "document.documentElement.className.includes('dark')" 2>/dev/null | tail -1)
[ "$DARK" = "true" ]; check $? "тема: html.dark после выбора «Тёмная»"
$AB press Escape >/dev/null 2>&1 || true
sleep 1
click_retry button "Аккаунт"
$AB find role menuitem click --name "Настройки" >/dev/null 2>&1; check $? "меню: пункт «Настройки»"
sleep 4
text_has "Профиль"; check $? "настройки: секция «Профиль»"
$AB screenshot "$OUT/system-3-settings-profile.png" >/dev/null 2>&1 || true

echo "── 3) аватар: загрузка через UI и возврат к инициалам"
python3 -c "
import zlib, struct
def chunk(t, d):
    return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
w = h = 64
raw = b''.join(b'\x00' + b'\x4a\x8b\xd6' * w for _ in range(h))
png = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw)) + chunk(b'IEND', b'')
open('/tmp/it10-avatar.png', 'wb').write(png)
print('avatar png ready')
"
# sr-only файловый инпут виден в a11y-дереве как кнопка — берём его ref.
REF=$($AB snapshot -i 2>/dev/null | grep "Файл фото профиля" | grep -o 'ref=e[0-9]*' | head -1 | cut -d= -f2)
if [ -n "$REF" ]; then
  if $AB upload "@$REF" /tmp/it10-avatar.png >/dev/null 2>&1; then
    sleep 5
    PICTURE=$(api "user" | python3 -c "import json,sys; print(json.load(sys.stdin)[0].get('picture_file_name'))")
    [ -n "$PICTURE" ] && [ "$PICTURE" != "None" ]; check $? "аватар: picture_file_name установлен через UI ($PICTURE)"
    IMG_COUNT=$($AB eval "document.querySelectorAll('img[src*=userpictures]').length" 2>/dev/null | tail -1)
    [ "$IMG_COUNT" -ge "1" ]; check $? "аватар: img в интерфейсе ($IMG_COUNT)"
    $AB screenshot "$OUT/system-4-avatar-uploaded.png" >/dev/null 2>&1 || true
    click_retry button "Убрать фото"
    sleep 4
    PICTURE2=$(api "user" | python3 -c "import json,sys; print(json.load(sys.stdin)[0].get('picture_file_name'))")
    [ -z "$PICTURE2" ] || [ "$PICTURE2" = "None" ]; check $? "аватар: «Убрать фото» очистил запись пользователя"
    # орфанный файл подчищаем сами (строка уже не ссылается)
    if [ -n "$PICTURE" ] && [ "$PICTURE" != "None" ]; then
      B64=$(printf '%s' "$PICTURE" | base64 -w0)
      api_del "files/userpictures/$B64" >/dev/null
    fi
  else
    check 1 "аватар: upload через UI не сработал"
  fi
else
  echo "SKIP: файловый инпут не найден в a11y-дереве"
fi

echo "── 4) календарь: карточка дня и создание задачи"
$AB open "http://localhost:3000/?view=calendar" >/dev/null
$AB wait --load networkidle >/dev/null 2>&1 || true
sleep 6
$AB screenshot "$OUT/system-5-calendar.png" >/dev/null 2>&1 || true
TODAY_RU=$($AB eval "new Date().toLocaleDateString('ru', { weekday: 'long', day: 'numeric', month: 'long' })" 2>/dev/null | tail -1 | tr -d '"')
click_retry button "Открыть день: $TODAY_RU"
sleep 2
text_has "Расписание"; check $? "карточка дня: заголовок «Расписание»"
text_has "Задача на этот день"; check $? "карточка дня: блок быстрого создания"
$AB screenshot "$OUT/system-6-day-card.png" >/dev/null 2>&1 || true

$AB find label "Что нужно сделать?" fill "СИС10-Задача дня" >/dev/null 2>&1 || \
  $AB find role textbox fill "СИС10-Задача дня" --name "Что нужно сделать?" >/dev/null 2>&1
click_retry button "Создать"
sleep 5
TASK=$(api "objects/tasks" | python3 -c "
import json, sys
rows = json.load(sys.stdin)
row = next((r for r in rows if r['name'] == 'СИС10-Задача дня'), None)
print(f\"{row['id']} {row['due_date']}\" if row else 'NONE')
")
if [ "$TASK" != "NONE" ]; then
  TODAY_ISO=$(python3 -c "import datetime; print(datetime.date.today().isoformat())")
  TASK_ID=$(echo "$TASK" | cut -d' ' -f1)
  TASK_DUE=$(echo "$TASK" | cut -d' ' -f2)
  [ "$TASK_DUE" = "$TODAY_ISO" ]; check $? "задача создана с due_date=$TASK_DUE"
  api_del "objects/tasks/$TASK_ID" >/dev/null
  echo "уборка: задача $TASK_ID удалена"
else
  check 1 "задача дня не создалась через карточку"
fi
click_retry button "Закрыть"
sleep 1

echo "── 5) активы: список → запись → детали; меню раздела"
click_retry button "Домашний инвентарь"
sleep 5
text_has "Где лежит"; check $? "активы: шапка раздела с полями"
$AB screenshot "$OUT/system-7-asset-list.png" >/dev/null 2>&1 || true
click_retry button "Набор ножей — Кухня, верхний ящик"
sleep 4
text_has "Данные записи"; check $? "активы: страница записи с данными"
$AB screenshot "$OUT/system-8-asset-detail.png" >/dev/null 2>&1 || true
click_retry button "Все записи · Домашний инвентарь"
sleep 2

click_retry button "Действия с разделом"
sleep 2
$AB find role menuitem click --name "Изменить раздел" >/dev/null 2>&1; check $? "активы: меню раздела → «Изменить раздел»"
sleep 2
$AB screenshot "$OUT/system-9-entity-dialog.png" >/dev/null 2>&1 || true
$AB press Escape >/dev/null 2>&1 || true
sleep 1

echo "── 6) бытовой блок: 4 вкладки, deep-link"
$AB open "http://localhost:3000/?view=household" >/dev/null
$AB wait --load networkidle >/dev/null 2>&1 || true
sleep 5
$AB find role tab click --name "Календарь" >/dev/null 2>&1; [ $? -ne 0 ]; check $? "быт: вкладки «Календарь» нет"
$AB find role tab click --name "Оборудование" >/dev/null 2>&1; check $? "быт: вкладка «Оборудование» на месте"
$AB open "http://localhost:3000/?view=household&tab=tasks" >/dev/null
$AB wait --load networkidle >/dev/null 2>&1 || true
sleep 5
TASKS_SELECTED=$($AB eval "document.querySelector('[role=tab][aria-selected=true]')?.textContent" 2>/dev/null | tail -1 | tr -d '"')
[ "$TASKS_SELECTED" = "Задачи" ]; check $? "быт: deep-link ?tab=tasks открывает «Задачи» ($TASKS_SELECTED)"

echo "── 7) мобильный «Ещё»"
$AB set viewport 390 844
$AB open "http://localhost:3000/" >/dev/null
$AB wait --load networkidle >/dev/null 2>&1 || true
sleep 6
click_retry button "Ещё"
sleep 2
text_has "Журнал"; check $? "мобайл: шторка «Ещё» с журналом"
$AB screenshot "$OUT/system-10-mobile-more.png" >/dev/null 2>&1 || true
$AB find role button click --name "Домашний инвентарь" >/dev/null 2>&1; check $? "мобайл: свои активы в «Ещё»"
sleep 4
$AB screenshot "$OUT/system-11-mobile-asset.png" >/dev/null 2>&1 || true
$AB set viewport 1920 1080

kill $SERVER_PID 2>/dev/null
echo "════ ИТОГ: PASS=$PASS FAIL=$FAIL"
[ "$FAIL" = "0" ]

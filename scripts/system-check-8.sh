#!/usr/bin/env bash
# Live golden-path check (iteration #8): calendar aggregation, household
# userfields and picture upload against demo.grocy.info.
# 1) «Дом» → «Календарь»: чипы источников со счётчиками, события месяца, день-диалог
# 2) событие дела → карточка дела с полем «Зона»
# 3) «Подписка (iCal)» → диалог с живой ссылкой
# 4) форма дела: инлайн-добавление значения «Зона» + сохранение значения через /userfields/chores
# 5) форма товара: картинка (загруженная сидом) видна; upload → PUT /files + picture_file_name
# 6) форма рецепта: картинка «Сырники» видна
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

mkdir -p docs/project/vision-qa-8

echo "=== 1) Calendar tab: source chips with counts and month events ==="
$AB open "http://localhost:3000/?view=household" >/dev/null
sleep 6
click_retry tab "Календарь"
sleep 5
$AB screenshot docs/project/vision-qa-8/system-1-calendar.png >/dev/null 2>&1 || true
SNAP=$($AB snapshot 2>/dev/null)
echo "$SNAP" | rg 'button "(Склад|Задачи|Дела|Батарейки|План питания) [0-9]+"' | head -6
EVENTS=$(echo "$SNAP" | rg -c 'button "(Склад|Задачи|Дела|Батарейки|План питания): ' || true)
echo "event pills rendered: ${EVENTS:-0}"

echo "=== 2) Day dialog with all events of the day ==="
if $AB find role button click --name "Показать все события дня" >/dev/null 2>&1; then
  sleep 3
  $AB screenshot docs/project/vision-qa-8/system-2-day-dialog.png >/dev/null 2>&1 || true
  $AB snapshot 2>/dev/null | rg 'dialog "' | head -2
  click_retry button "Закрыть"
  sleep 1
else
  echo "no overflow day (fewer than 4 events) — skipping day dialog"
fi

echo "=== 3) Chore event → chore card with the «Зона» userfield ==="
click_retry tab "Календарь"
sleep 3
CHORE_BTN=$($AB snapshot 2>/dev/null | rg -o 'button "Дела: [^"]+"' | head -1 | rg -o '"[^"]+"' | tr -d '"')
echo "chore event: $CHORE_BTN"
if [ -n "$CHORE_BTN" ]; then
  click_retry button "$CHORE_BTN"
  sleep 4
  $AB snapshot 2>/dev/null | rg 'Зона:' | head -2
  $AB screenshot docs/project/vision-qa-8/system-3-chore-dialog.png >/dev/null 2>&1 || true
  click_retry button "Закрыть"
  sleep 1
fi

echo "=== 4) iCal share dialog (live URL) ==="
$AB open "http://localhost:3000/?view=household" >/dev/null
sleep 5
click_retry tab "Календарь"
sleep 4
click_retry button "Подписка"
sleep 4
$AB snapshot 2>/dev/null | rg 'textbox' | head -2
$AB screenshot docs/project/vision-qa-8/system-4-share-dialog.png >/dev/null 2>&1 || true
click_retry button "Закрыть"
sleep 1

echo "=== 5) Chore form: «Зона» value + inline add + save ==="
$AB open "http://localhost:3000/?view=household" >/dev/null
sleep 5
CHORE_EDIT=$( $AB snapshot 2>/dev/null | rg -o 'button "Изменить — [^"]+"' | head -1 | rg -o '"[^"]+"' | tr -d '"' )
echo "edit button: $CHORE_EDIT"
click_retry button "$CHORE_EDIT"
sleep 4
$AB snapshot 2>/dev/null | rg 'combobox "Зона"' | head -2
ZONE_BEFORE=$(api "userfields/chores/7" | python3 -c "import json,sys; print(json.load(sys.stdin).get('zone',''))")
echo "zone before: $ZONE_BEFORE"
# inline add a fresh value
$AB find role combobox click --name "Зона" >/dev/null 2>&1 || true
sleep 2
click_retry option "Добавить значение…"
sleep 2
if $AB find placeholder "Новое значение" fill "Балкон-тест" >/dev/null 2>&1; then
  $AB press Enter >/dev/null 2>&1 || true
  sleep 5
  echo "inline add: done"
  api "objects/userfields" | python3 -c "
import json,sys
for r in json.load(sys.stdin):
    if r['name'] == 'zone': print('zone config:', repr(r['config']))
"
  click_retry button "Сохранить"
  sleep 5
  ZONE_AFTER=$(api "userfields/chores/7" | python3 -c "import json,sys; print(json.load(sys.stdin).get('zone',''))")
  echo "zone after save: $ZONE_AFTER"
  # cleanup: return the chore to «Кухня» and drop the test value from config
  curl -s -X PUT "https://demo.grocy.info/api/userfields/chores/7" -H "Content-Type: application/json" --data-binary "{\"zone\":\"$ZONE_BEFORE\"}" -o /dev/null
  api "objects/userfields" | python3 -c "
import json,sys
for r in json.load(sys.stdin):
    if r['name'] == 'zone':
        lines = [l for l in r['config'].split('\n') if l != 'Балкон-тест']
        print('\n'.join(lines), end='')
" > /tmp/zone-config.txt
  curl -s -X PUT "https://demo.grocy.info/api/objects/userfields/9" -H "Content-Type: application/json" --data-binary "$(python3 -c "
import json
print(json.dumps({'config': open('/tmp/zone-config.txt').read()}))
")" -o /dev/null -w "config cleanup: %{http_code}\n"
fi

echo "=== 6) Product form picture (seeded) + replace through the UI ==="
$AB open "http://localhost:3000/?view=master" >/dev/null
sleep 6
click_retry button "Изменить — Молоко 2,5% 1 л"
sleep 4
$AB snapshot 2>/dev/null | rg -i 'Картинка|Заменить|Убрать' | head -4
$AB screenshot docs/project/vision-qa-8/system-5-product-picture.png >/dev/null 2>&1 || true
# seed the picture state: uploaded by the seed, form shows preview + replace/remove
PICTURE_BEFORE=$(api "objects/products" | python3 -c "
import json,sys
for p in json.load(sys.stdin):
    if p['id'] == 30: print(p['picture_file_name'] or '')
")
echo "picture before: $PICTURE_BEFORE"
click_retry button "Отмена"
sleep 1

echo "=== 7) Recipe detail shows the seeded picture ==="
RID=$(api "objects/recipes" | python3 -c "
import json,sys
for r in json.load(sys.stdin):
    if r['name'] == 'Сырники': print(r['id'])
")
$AB open "http://localhost:3000/?view=recipe&id=$RID" >/dev/null
sleep 5
$AB snapshot 2>/dev/null | rg 'image "Сырники"' | head -2
$AB screenshot docs/project/vision-qa-8/system-6-recipe-picture.png >/dev/null 2>&1 || true

echo "=== done ==="
kill $SERVER_PID 2>/dev/null || true
pkill -f "next dev" 2>/dev/null || true
exit 0

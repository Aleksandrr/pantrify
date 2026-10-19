#!/usr/bin/env bash
# Live golden-path check (iteration #7): userfield list inline add against demo.grocy.info.
# 1) «Своё» → «Домашний инвентарь» → запись: чипы preset-checklist рендерятся, тоггл работает
# 2) инлайн-добавление в preset-list «Состояние» → config определения дописан, значение выбрано и сохранено
# 3) инлайн-добавление в preset-checklist «Метки» → значение в выборке (через запятую) и в config
# 4) очистка тестовых значений через API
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
apiput() { curl -s --max-time 15 -X PUT "https://demo.grocy.info/api/$1" -H "Content-Type: application/json" --data-binary "$2" -o /dev/null -w "%{http_code}"; }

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

CONFIG_BEFORE=$(api "objects/userfields" | python3 -c "
import json,sys
for r in json.load(sys.stdin):
    if r['name'] == 'state': print(r['config'])
")

echo "=== 1) Custom data tab: record dialog with checklist chips ==="
$AB open "http://localhost:3000/?view=master" >/dev/null
$AB wait --load networkidle >/dev/null 2>&1 || true
sleep 6
click_retry tab "Своё"
sleep 4
click_retry button "Домашний инвентарь"
sleep 4
mkdir -p docs/project/vision-qa-7
$AB screenshot docs/project/vision-qa-7/system-1-custom-records.png >/dev/null 2>&1 || true
# открыть запись «Набор ножей…» (кнопка-заголовок)
click_retry button "Изменить — Набор ножей — Кухня, верхний ящик"
sleep 4
$AB screenshot docs/project/vision-qa-7/system-2-record-dialog.png >/dev/null 2>&1 || true

echo "=== 2) Inline add in preset-list «Состояние» ==="
# открыть селект «Состояние» и выбрать «Добавить значение…»
$AB find role combobox click --name "Состояние" >/dev/null 2>&1 || true
sleep 2
click_retry option "Добавить значение…"
sleep 2
fill_inline "Тест-состояние"
$AB press Enter >/dev/null 2>&1 || true
sleep 5
$AB screenshot docs/project/vision-qa-7/system-3-inline-added.png >/dev/null 2>&1 || true
click_retry button "Сохранить"
sleep 5

echo "=== config/value after inline add (preset-list) ==="
api "objects/userfields" | python3 -c "
import json,sys
for r in json.load(sys.stdin):
    if r['name'] == 'state':
        print('state config:', repr(r['config']))
"
for id in $(api "objects/userobjects" | python3 -c "import json,sys; print(' '.join(str(r['id']) for r in json.load(sys.stdin) if r['userentity_id']==2))"); do
  api "userfields/userentity-home-inventory/$id" | python3 -c "
import json,sys
v=json.load(sys.stdin)
if v.get('place','').startswith('Набор ножей'):
    print('record values: state=', repr(v.get('state')), '| tags=', repr(v.get('tags')))
"
done

echo "=== 3) Inline add in preset-checklist «Метки» (chips) ==="
click_retry button "Изменить — Набор ножей — Кухня, верхний ящик"
sleep 4
click_retry button "Добавить значение…"
sleep 2
fill_inline "Тест-метка"
$AB press Enter >/dev/null 2>&1 || true
sleep 5
$AB screenshot docs/project/vision-qa-7/system-4-checklist-added.png >/dev/null 2>&1 || true
click_retry button "Сохранить"
sleep 5

api "objects/userfields" | python3 -c "
import json,sys
for r in json.load(sys.stdin):
    if r['name'] == 'tags':
        print('tags config:', repr(r['config']))
"
for id in $(api "objects/userobjects" | python3 -c "import json,sys; print(' '.join(str(r['id']) for r in json.load(sys.stdin) if r['userentity_id']==2))"); do
  api "userfields/userentity-home-inventory/$id" | python3 -c "
import json,sys
v=json.load(sys.stdin)
if v.get('place','').startswith('Набор ножей'):
    print('record tags after checklist add:', repr(v.get('tags')))
"
done

echo "=== 4) Cleanup test values via API ==="
apiput "objects/userfields/6" '{"config":"Отлично\nНорма\nЗаменить"}'
echo ""
TAGS_CLEAN='{"config":"Подарок\nЗастраховано\nНа гарантию\nПередать по наследству"}'
TAGS_ID=$(api "objects/userfields" | python3 -c "
import json,sys
for r in json.load(sys.stdin):
    if r['name'] == 'tags': print(r['id'])
")
[ -n "$TAGS_ID" ] && apiput "objects/userfields/$TAGS_ID" "$TAGS_CLEAN"
echo ""
api "objects/userfields" | python3 -c "
import json,sys
rows=json.load(sys.stdin)
state=[r for r in rows if r['name']=='state'][0]
tags=[r for r in rows if r['name']=='tags'][0]
print('after cleanup: state=', repr(state['config']), '| tags=', repr(tags['config']))
"
for id in $(api "objects/userobjects" | python3 -c "import json,sys; print(' '.join(str(r['id']) for r in json.load(sys.stdin) if r['userentity_id']==2))"); do
  api "userfields/userentity-home-inventory/$id" | python3 -c "
import json,sys
v=json.load(sys.stdin)
if v.get('place','').startswith('Набор ножей'):
    print('record after cleanup: state=', repr(v.get('state')), '| tags=', repr(v.get('tags')))
"
done
# восстановить исходные значения записи (Набор ножей: state=Норма, tags=На гарантию)
KNIVES_ID=$(for id in $(api "objects/userobjects" | python3 -c "import json,sys; print(' '.join(str(r['id']) for r in json.load(sys.stdin) if r['userentity_id']==2))"); do
  api "userfields/userentity-home-inventory/$id" | python3 -c "
import json,sys
v=json.load(sys.stdin)
if v.get('place','').startswith('Набор ножей'): print('$id')
"
done | head -1)
[ -n "$KNIVES_ID" ] && apiput "userfields/userentity-home-inventory/$KNIVES_ID" '{"state":"Норма","tags":"На гарантию"}'
echo " (record values restored: id=$KNIVES_ID)"

kill $SERVER_PID 2>/dev/null
echo "system-check-7 done"

#!/usr/bin/env bash
# Vision QA capture (iteration #10 «Оболочка 2.0»): dev-server → warm →
# screenshots → kill. Disposable data (day task, avatar) cleaned up after.
set -u
cd /home/z/my-project

OUT=docs/project/vision-qa-10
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

AB="agent-browser"
$AB set viewport 1920 1080

api() { curl -s --max-time 15 "https://demo.grocy.info/api/$1"; }
api_del() { curl -s -X DELETE --max-time 15 "https://demo.grocy.info/api/$1" -o /dev/null -w "%{http_code}"; }

snap() {
  $AB screenshot "$OUT/$1" >/dev/null 2>&1
  sleep "${2:-1}"
}

# Временные данные: задача на сегодня (для карточки дня) + аватар (для сайдбара).
TODAY_ISO=$(python3 -c "import datetime; print(datetime.date.today().isoformat())")
TASK_ID=$(curl -s -X POST --max-time 15 "https://demo.grocy.info/api/objects/tasks" -H "Content-Type: application/json" \
  --data-binary "{\"name\":\"СИС10-Скриншот: полить цветы\",\"due_date\":\"$TODAY_ISO\"}" \
  | python3 -c "import json,sys; print(json.load(sys.stdin)['created_object_id'])")
python3 -c "
import zlib, struct
def chunk(t, d):
    return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
w = h = 64
raw = b''.join(b'\x00' + b'\xb4\x6a\xc8' * w for _ in range(h))
png = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw)) + chunk(b'IEND', b'')
open('/tmp/it10-avatar.png', 'wb').write(png)
"
AVNAME="it10shot$(date +%s).png"
AVB64=$(printf '%s' "$AVNAME" | base64 -w0)
curl -s -X PUT --max-time 15 "https://demo.grocy.info/api/files/userpictures/$AVB64" \
  -H "Content-Type: application/octet-stream" --data-binary @/tmp/it10-avatar.png -o /dev/null
curl -s -X PUT --max-time 15 "https://demo.grocy.info/api/users/1" -H "Content-Type: application/json" \
  --data-binary "{\"username\":\"Demo User\",\"first_name\":null,\"last_name\":null,\"picture_file_name\":\"$AVNAME\"}" -o /dev/null

# ── 1. Сайдбар с блоком аккаунта и аватаром ──────────────────────────────
$AB open "http://localhost:3000/" >/dev/null
$AB wait --load networkidle >/dev/null 2>&1 || true
sleep 6
snap 01-sidebar-account.png 2

# ── 2. Меню аккаунта ─────────────────────────────────────────────────────
$AB find role button click --name "Аккаунт" >/dev/null 2>&1 || true
sleep 2
snap 02-account-menu.png

# ── 3. Календарь: сетка месяца ───────────────────────────────────────────
$AB press Escape >/dev/null 2>&1 || true
$AB open "http://localhost:3000/?view=calendar" >/dev/null
$AB wait --load networkidle >/dev/null 2>&1 || true
sleep 6
snap 03-calendar-view.png 2

# ── 4. Карточка дня ──────────────────────────────────────────────────────
TODAY_RU=$($AB eval "new Date().toLocaleDateString('ru', { weekday: 'long', day: 'numeric', month: 'long' })" 2>/dev/null | tail -1 | tr -d '"')
for i in 1 2 3 4 5; do
  $AB find role button click --name "Открыть день: $TODAY_RU" >/dev/null 2>&1 && break
  sleep 2
done
sleep 2
snap 04-day-card.png 2

# ── 5. Свои активы: список ───────────────────────────────────────────────
$AB find role button click --name "Закрыть" >/dev/null 2>&1 || true
sleep 1
$AB open "http://localhost:3000/?view=assets&entity=home-inventory" >/dev/null
$AB wait --load networkidle >/dev/null 2>&1 || true
sleep 6
snap 05-asset-list.png 2

# ── 6. Страница записи ───────────────────────────────────────────────────
$AB find role button click --name "Набор ножей — Кухня, верхний ящик" >/dev/null 2>&1 || true
sleep 4
snap 06-asset-detail.png 2

# ── 7. Диалог раздела ────────────────────────────────────────────────────
$AB find role button click --name "Все записи · Домашний инвентарь" >/dev/null 2>&1 || true
sleep 2
$AB find role button click --name "Действия с разделом" >/dev/null 2>&1 || true
sleep 2
$AB find role menuitem click --name "Изменить раздел" >/dev/null 2>&1 || true
sleep 2
snap 07-entity-dialog.png
$AB press Escape >/dev/null 2>&1 || true
sleep 1

# ── 8. Настройки: профиль ────────────────────────────────────────────────
$AB open "http://localhost:3000/?view=settings" >/dev/null
$AB wait --load networkidle >/dev/null 2>&1 || true
sleep 5
snap 08-settings-profile.png 2

# ── 9. Тёмная тема: сайдбар и календарь ──────────────────────────────────
$AB find role button click --name "Аккаунт" >/dev/null 2>&1 || true
sleep 2
$AB find role menuitemradio click --name "Тёмная" >/dev/null 2>&1 || true
sleep 2
$AB press Escape >/dev/null 2>&1 || true
$AB open "http://localhost:3000/?view=calendar" >/dev/null
$AB wait --load networkidle >/dev/null 2>&1 || true
sleep 5
snap 09-dark-calendar.png 2
$AB find role button click --name "Аккаунт" >/dev/null 2>&1 || true
sleep 2
$AB find role menuitemradio click --name "Как в системе" >/dev/null 2>&1 || true
sleep 1
$AB press Escape >/dev/null 2>&1 || true

# ── 10. Свёрнутый рейл-сайдбар ───────────────────────────────────────────
$AB open "http://localhost:3000/" >/dev/null
$AB wait --load networkidle >/dev/null 2>&1 || true
sleep 4
$AB find role button click --name "Свернуть панель" >/dev/null 2>&1 || true
sleep 2
snap 10-sidebar-rail.png 2
$AB find role button click --name "Развернуть панель" >/dev/null 2>&1 || true
sleep 1

# ── 11–12. Мобильные экраны ──────────────────────────────────────────────
$AB set viewport 390 844
$AB open "http://localhost:3000/?view=calendar" >/dev/null
$AB wait --load networkidle >/dev/null 2>&1 || true
sleep 6
snap 11-mobile-calendar.png 2

for i in 1 2 3 4 5; do
  $AB find role button click --name "Открыть день: $TODAY_RU" >/dev/null 2>&1 && break
  sleep 2
done
sleep 2
snap 12-mobile-day-card.png 2
$AB find role button click --name "Закрыть" >/dev/null 2>&1 || true
sleep 1

$AB open "http://localhost:3000/" >/dev/null
$AB wait --load networkidle >/dev/null 2>&1 || true
sleep 4
$AB find role button click --name "Ещё" >/dev/null 2>&1 || true
sleep 2
snap 13-mobile-more.png 2

$AB set viewport 1920 1080

# ── уборка временных данных ──────────────────────────────────────────────
api_del "objects/tasks/$TASK_ID" >/dev/null && echo "уборка: задача $TASK_ID удалена"
curl -s -X PUT --max-time 15 "https://demo.grocy.info/api/users/1" -H "Content-Type: application/json" \
  --data-binary '{"username":"Demo User","first_name":null,"last_name":null,"picture_file_name":null}' -o /dev/null
api_del "files/userpictures/$AVB64" >/dev/null && echo "уборка: аватар удалён"

kill $SERVER_PID 2>/dev/null
echo "done: $OUT"
ls "$OUT" | head -20

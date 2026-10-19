#!/usr/bin/env bash
# Vision QA capture (iteration #11 «UX простого пользователя»): avatar in the
# header top-right, brand back in the sidebar, journal in the account menu,
# rail without a horizontal scrollbar, list display modes + pagination,
# calendar month/week/day/list, Grocy settings tabs, visual icon picker.
# The dev server stays UP at the end (explicit user request: превью не выключать).
set -u
cd /home/z/my-project

OUT=docs/project/vision-qa-11
mkdir -p "$OUT"

node scripts/seed-demo.mjs > /tmp/kladovaya-seed.log 2>&1 || true

# The dev server is expected to be already running (kept alive between runs).
ready=""
for i in $(seq 1 30); do
  code=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/ --max-time 5 || true)
  if [ "$code" = "200" ]; then ready=yes; break; fi
  sleep 2
done
if [ -z "$ready" ]; then
  echo "SERVER NOT RUNNING — starting one (and leaving it up)"
  (nohup bun run dev > /dev/null 2>&1 &)
  for i in $(seq 1 45); do
    code=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/ --max-time 5 || true)
    if [ "$code" = "200" ]; then ready=yes; break; fi
    sleep 2
  done
fi
[ -z "$ready" ] && { echo "SERVER FAILED"; exit 1; }
echo "server up, warming…"
sleep 10

AB="agent-browser"
$AB set viewport 1440 900

snap() {
  $AB screenshot "$OUT/$1" >/dev/null 2>&1
  sleep "${2:-1}"
}

# ── 1. Сайдбар: логотип сверху, журнала в навигации нет ──────────────────
$AB open "http://localhost:3000/" >/dev/null
$AB wait --load networkidle >/dev/null 2>&1 || true
sleep 7
snap 01-sidebar-brand.png 2

# ── 2. Хедер: аватар справа + меню (тема/журнал/настройки) ───────────────
$AB find role button click --name "Аккаунт" >/dev/null 2>&1 || true
sleep 2
snap 02-header-avatar-menu.png
$AB press Escape >/dev/null 2>&1 || true
sleep 1

# ── 3. Свёрнутый сайдбар: без горизонтального скролла ────────────────────
$AB find role button click --name "Свернуть панель" >/dev/null 2>&1 || $AB find role button click --name "Свернуть боковую панель" >/dev/null 2>&1 || true
sleep 3
snap 03-rail-no-scroll.png 2
$AB find role button click --name "Развернуть панель" >/dev/null 2>&1 || $AB find role button click --name "Развернуть боковую панель" >/dev/null 2>&1 || true
sleep 2

# ── 4. Склад: табличный режим (текущий) + меню отображения ───────────────
$AB open "http://localhost:3000/?view=stock" >/dev/null
$AB wait --load networkidle >/dev/null 2>&1 || true
sleep 6
snap 04-stock-table.png 2
$AB find role button click --name "Настройки отображения" >/dev/null 2>&1 || true
sleep 2
snap 05-stock-display-menu.png
$AB press Escape >/dev/null 2>&1 || true
sleep 1

# ── 5. Склад: компактный режим + пагинация ───────────────────────────────
$AB eval "localStorage.setItem('kladovaya-list-stock', JSON.stringify({mode:'compact', pageSize:10}))" >/dev/null 2>&1 || true
$AB open "http://localhost:3000/?view=stock" >/dev/null
$AB wait --load networkidle >/dev/null 2>&1 || true
sleep 6
snap 06-stock-compact-pagination.png 2

# ── 6. Дела: табличный режим ─────────────────────────────────────────────
$AB eval "localStorage.setItem('kladovaya-list-chores', JSON.stringify({mode:'table', pageSize:10}))" >/dev/null 2>&1 || true
$AB open "http://localhost:3000/?view=household&tab=chores" >/dev/null
$AB wait --load networkidle >/dev/null 2>&1 || true
sleep 6
snap 07-chores-table.png 2

# ── 7. Календарь: вид «Неделя» ───────────────────────────────────────────
$AB open "http://localhost:3000/?view=calendar" >/dev/null
$AB wait --load networkidle >/dev/null 2>&1 || true
sleep 6
$AB find role button click --name "Неделя" >/dev/null 2>&1 || true
sleep 2
snap 08-calendar-week.png 2

# ── 8. Календарь: вид «Список» ───────────────────────────────────────────
$AB find role button click --name "Список" >/dev/null 2>&1 || true
sleep 2
snap 09-calendar-list.png 2

# ── 9. Календарь: вид «День» с созданием задачи ──────────────────────────
$AB find role button click --name "День" >/dev/null 2>&1 || true
sleep 2
snap 10-calendar-day.png 2

# ── 10. Настройки: вкладки + Grocy-настройки склада ──────────────────────
$AB open "http://localhost:3000/?view=settings" >/dev/null
$AB wait --load networkidle >/dev/null 2>&1 || true
sleep 6
snap 11-settings-tabs.png 2
$AB find role tab click --name "Склад" >/dev/null 2>&1 || true
sleep 2
snap 12-settings-grocy-stock.png 2

# ── 11. Настройки: календарь — цвета событий ─────────────────────────────
$AB find role tab click --name "Календарь" >/dev/null 2>&1 || true
sleep 2
snap 13-settings-calendar-colors.png

# ── 12. Свой раздел: визуальный выбор значка ─────────────────────────────
$AB open "http://localhost:3000/" >/dev/null
$AB wait --load networkidle >/dev/null 2>&1 || true
sleep 5
$AB find role button click --name "Создать свой раздел" >/dev/null 2>&1 || true
sleep 2
$AB find role button click --name "Обычный" >/dev/null 2>&1 || $AB find role button click --name "Выбрать" >/dev/null 2>&1 || true
sleep 2
snap 14-icon-picker.png 2
$AB press Escape >/dev/null 2>&1 || true
sleep 1
$AB press Escape >/dev/null 2>&1 || true
sleep 1

# ── 13. Мобайл: аватар в шапке справа ────────────────────────────────────
$AB set viewport 390 844
$AB open "http://localhost:3000/?view=stock" >/dev/null
$AB wait --load networkidle >/dev/null 2>&1 || true
sleep 7
snap 15-mobile-header-avatar.png 2
$AB find role button click --name "Аккаунт" >/dev/null 2>&1 || true
sleep 2
snap 16-mobile-account-menu.png
$AB press Escape >/dev/null 2>&1 || true

# ── 14. Тёмная тема: склад компактно ─────────────────────────────────────
$AB set viewport 1440 900
$AB open "http://localhost:3000/?view=settings" >/dev/null
$AB wait --load networkidle >/dev/null 2>&1 || true
sleep 5
$AB find role button click --name "Аккаунт" >/dev/null 2>&1 || true
sleep 2
$AB find role menuitemradio click --name "Тёмная" >/dev/null 2>&1 || true
sleep 2
$AB press Escape >/dev/null 2>&1 || true
$AB open "http://localhost:3000/?view=stock" >/dev/null
$AB wait --load networkidle >/dev/null 2>&1 || true
sleep 6
snap 17-dark-stock-compact.png 2

# Вернуть светлую тему для следующего запуска.
$AB open "http://localhost:3000/?view=settings" >/dev/null
sleep 5
$AB find role button click --name "Аккаунт" >/dev/null 2>&1 || true
sleep 2
$AB find role menuitemradio click --name "Светлая" >/dev/null 2>&1 || true
sleep 2
$AB press Escape >/dev/null 2>&1 || true

echo "DONE — screenshots in $OUT (dev server left running)"

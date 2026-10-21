#!/usr/bin/env bash
# mobile-audit-tour.sh — снимки всех вьюх на 390×844 (+ десктоп-календарь для
# проверки 6-го источника «Гарантии», итерация #15). Живой дев-сервер :3000.
# Использование: bash scripts/mobile-audit-tour.sh
set -uo pipefail

DIR="docs/project/vision-qa-15"
mkdir -p "$DIR"
BASE="http://localhost:3000"
AB="agent-browser"

shot() { # shot <file> [full]
  local file="$1"; local extra="${2:-}"
  $AB screenshot "$DIR/$file" $extra >/dev/null 2>&1 || echo "FAIL: $file"
  echo "✓ $file"
}

open_view() { # open_view <url>
  $AB open "$BASE/$1" >/dev/null 2>&1
  sleep 2.2 # ленивые вьюхи + запросы через BFF к демо
}

click_name() { # click_name <accessible name>
  $AB find role button click --name "$1" >/dev/null 2>&1 || echo "  (click miss: $1)"
}

echo "── viewport 390×844 (mobile)"
$AB set viewport 390 844 >/dev/null 2>&1

open_view ""
shot 01-mobile-dashboard.png --full

open_view "?view=stock"
shot 02-mobile-stock.png --full

open_view "?view=product&id=1"
shot 03-mobile-product.png --full
click_name "Пополнить"
sleep 0.8
shot 04-mobile-purchase-dialog.png
click_name "Отмена"
sleep 0.4

open_view "?view=shopping"
shot 05-mobile-shopping.png --full

open_view "?view=recipes"
shot 06-mobile-recipes.png --full

open_view "?view=household&tab=chores"
shot 07-mobile-household-chores.png --full

open_view "?view=household&tab=tasks"
shot 08-mobile-household-tasks.png --full

open_view "?view=household&tab=batteries"
shot 09-mobile-household-batteries.png --full

open_view "?view=household&tab=equipment"
shot 10-mobile-household-equipment.png --full

open_view "?view=calendar"
shot 11-mobile-calendar-month.png --full
# карточка дня 1 ноября — гарантия ножей
click_name "Открыть день: воскресенье, 1 ноября"
sleep 0.8
shot 12-mobile-calendar-daycard.png
click_name "Закрыть"
sleep 0.4

open_view "?view=assets&entity=home-inventory"
shot 13-mobile-assets-list.png --full

open_view "?view=master"
shot 14-mobile-master.png --full

open_view "?view=scanner"
shot 15-mobile-scanner.png --full

open_view "?view=settings"
shot 16-mobile-settings.png --full

open_view "?view=history"
shot 17-mobile-history.png --full

open_view "?view=stock"
click_name "Ещё"
sleep 0.8
shot 18-mobile-moresheet.png
click_name "Закрыть"
sleep 0.4

echo "── viewport 1920×1080 (desktop, feature QA)"
$AB set viewport 1920 1080 >/dev/null 2>&1

open_view "?view=calendar"
shot 19-desktop-calendar-october.png
# декабрь 2026: гарантия мультиварки (15 декабря)
click_name "Вперёд"
sleep 0.6
click_name "Вперёд"
sleep 0.6
shot 20-desktop-calendar-december.png
# вид «Список»
click_name "Список"
sleep 0.6
shot 21-desktop-calendar-list.png

echo "── done: $(ls "$DIR" | wc -l) shots in $DIR"

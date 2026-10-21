#!/usr/bin/env bash
# vision-qa-17.sh — тур «ДО/ПОСЛЕ» итерации #17: мобильные экраны 390×844
# (+ 360×740 для вкладок и диалогов) на живом дев-сервере :3000.
# Использование: bash scripts/vision-qa-17.sh
set -uo pipefail

DIR="docs/project/vision-qa-17"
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

# карточка записи актива + диалог правки поля (управление полями на экране раздела)
open_view "?view=assets&entity=home-inventory"
click_name "Набор ножей"
sleep 1.2
shot 22-mobile-assets-record.png --full
click_name "Закрыть"
sleep 0.4

# диалог дела (длинная форма)
open_view "?view=household&tab=chores"
click_name "Новое дело"
sleep 0.8
shot 23-mobile-chore-dialog.png
click_name "Отмена"
sleep 0.4

echo "── viewport 360×740 (узкий мобильный: вкладки/диалоги)"
$AB set viewport 360 740 >/dev/null 2>&1

open_view "?view=master"
shot 31-narrow-master-tabs.png --full

open_view "?view=settings"
shot 32-narrow-settings-tabs.png --full

open_view "?view=household&tab=chores"
shot 33-narrow-household-tabs.png --full

open_view "?view=household&tab=chores"
click_name "Новое дело"
sleep 0.8
shot 34-narrow-chore-dialog.png
click_name "Отмена"
sleep 0.4

echo "── viewport 1920×1080 (desktop: вкладки не сломаны)"
$AB set viewport 1920 1080 >/dev/null 2>&1

open_view "?view=master"
shot 41-desktop-master-tabs.png

open_view "?view=settings"
shot 42-desktop-settings-tabs.png

echo "── done: $(ls "$DIR" | wc -l) shots in $DIR"

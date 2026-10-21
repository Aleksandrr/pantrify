#!/usr/bin/env bash
# mobile-audit-tour2.sh — дозабор: диалоги и карточки (мобильный 390×844).
set -uo pipefail
DIR="docs/project/vision-qa-15"
BASE="http://localhost:3000"
AB="agent-browser"
shot() { $AB screenshot "$DIR/$1" ${2:-} >/dev/null 2>&1 && echo "✓ $1" || echo "FAIL: $1"; }
open_view() { $AB open "$BASE/$1" >/dev/null 2>&1; sleep 2.5; }
click_name() { $AB find role button click --name "$1" >/dev/null 2>&1 || echo "  (miss: $1)"; }

$AB set viewport 390 844 >/dev/null 2>&1

# Диалог пополнения (продукт со стоком)
open_view "?view=product&id=30"
click_name "Пополнить"
sleep 1
shot 04-mobile-purchase-dialog.png
click_name "Отмена"
sleep 0.4

# Карточка записи актива с гарантией
open_view "?view=assets&entity=home-inventory"
$AB find text "Набор ножей — Кухня, верхний ящик" click >/dev/null 2>&1 || echo "  (miss: ножи)"
sleep 1.6
shot 22-mobile-assets-record.png --full

# Диалог дела
open_view "?view=household&tab=chores"
$AB find text "Вынести мусор" click >/dev/null 2>&1 || echo "  (miss: дело)"
sleep 1.4
shot 23-mobile-chore-detail.png --full
click_name "Закрыть"
sleep 0.4

# Меню аккаунта
open_view "?view=stock"
click_name "Аккаунт"
sleep 0.9
shot 24-mobile-usermenu.png

# Карточка рецепта
open_view "?view=recipes"
$AB find text "Сырники" click >/dev/null 2>&1 || echo "  (miss: рецепт)"
sleep 1.6
shot 25-mobile-recipe-detail.png --full

echo "done: $(ls "$DIR" | wc -l) shots total"

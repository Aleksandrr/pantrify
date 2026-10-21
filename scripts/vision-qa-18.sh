#!/usr/bin/env bash
# vision-qa-18.sh — тур итерации #18: настраиваемая нижняя панель (4 слота +
# «Ещё»), шторка из пула, вкладка «Навигация», календарь без источника
# «Активы», сканер без FAB; функциональные проверки свайпа и подсветки.
# Использование: bash scripts/vision-qa-18.sh
set -uo pipefail

DIR="docs/project/vision-qa-18"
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
  $AB find role button click --name "$1" >/dev/null 2>&1 \
    || $AB find role combobox click --name "$1" >/dev/null 2>&1 \
    || echo "  (click miss: $1)"
}

click_option() { # click_option <option name>
  $AB find role option click --name "$1" >/dev/null 2>&1 || echo "  (option miss: $1)"
}

echo "── viewport 390×844 (mobile)"
$AB set viewport 390 844 >/dev/null 2>&1
$AB storage local clear >/dev/null 2>&1

echo "── 1. Панель по умолчанию (Склад/Покупки/Рецепты/Дом + Ещё), без FAB"
open_view "?view=stock"
shot 01-mobile-stock-default-bar.png --full

echo "── 2. Шторка «Ещё»: Обзор/Календарь/Сканер/Справочники + Своё"
click_name "Ещё"
sleep 0.8
shot 02-mobile-moresheet-default.png
$AB press Escape >/dev/null 2>&1; sleep 0.4

echo "── 3. Сканер из шторки: кнопки режимов с целыми подписями, «Ещё» активна"
click_name "Ещё"; sleep 0.5
click_name "Сканер"; sleep 1.5
shot 03-mobile-scanner-modes.png --full

echo "── 4. Настройки → Навигация: 4 слота + подсказка + сброс"
open_view "?view=settings"
$AB find role tab click --name "Навигация" >/dev/null 2>&1 || echo "  (tab miss)"
sleep 0.8
shot 04-mobile-settings-navigation.png --full

echo "── 5. Назначаем Сканер в пункт 1 — панель меняется на лету"
click_name "Пункт 1"
sleep 0.6
click_option "Сканер"
sleep 0.8
shot 05-mobile-navigation-scanner-slot.png --full

echo "── 6. Сброс — панель возвращается к умолчанию"
click_name "Сбросить"
sleep 0.6
shot 06-mobile-navigation-reset.png

echo "── 7. Кастомная панель через localStorage: Обзор/Сканер/Календарь/Справочники"
$AB storage local set kladovaya-tabbar '["dashboard","scanner","calendar","master"]' >/dev/null 2>&1
open_view ""
shot 07-mobile-custom-bar.png --full
click_name "Ещё"
sleep 0.8
shot 08-mobile-moresheet-custom.png
$AB press Escape >/dev/null 2>&1; sleep 0.4

echo "── 8. Календарь: чипы источников БЕЗ «Активы»"
open_view "?view=calendar"
shot 09-mobile-calendar-sources.png --full
$AB read 2>/dev/null | grep -o "Активы" | head -1 && echo "  !! НАЙДЕН чип «Активы»" || echo "  ok: чипа «Активы» нет"

echo "── 9. Свайп-навигация (функционально, синтетические touch-события)"
$AB storage local clear >/dev/null 2>&1
open_view "?view=stock"
sleep 1
$AB eval "(() => {
  const main = document.querySelector('main');
  const t = (x, y) => new Touch({ identifier: 1, target: main, clientX: x, clientY: y });
  main.dispatchEvent(new TouchEvent('touchstart', { touches: [t(330, 400)], changedTouches: [t(330, 400)], bubbles: true, cancelable: true }));
  main.dispatchEvent(new TouchEvent('touchmove', { touches: [t(230, 401)], changedTouches: [t(230, 401)], bubbles: true, cancelable: true }));
  main.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [t(190, 401)], bubbles: true, cancelable: true }));
  return 'swipe-left dispatched';
})()" >/dev/null 2>&1
sleep 1.2
URL=$($AB get url 2>/dev/null)
echo "  после свайпа влево: $URL"
echo "$URL" | grep -q "view=shopping" && echo "  ok: свайп влево → Покупки" || echo "  !! СВАЙП НЕ СРАБОТАЛ"

echo "── 10. Свайп по вертикали и из скролл-ряда — навигации быть не должно"
$AB eval "(() => {
  const main = document.querySelector('main');
  const t = (x, y) => new Touch({ identifier: 1, target: main, clientX: x, clientY: y });
  main.dispatchEvent(new TouchEvent('touchstart', { touches: [t(200, 300)], changedTouches: [t(200, 300)], bubbles: true, cancelable: true }));
  main.dispatchEvent(new TouchEvent('touchmove', { touches: [t(205, 450)], changedTouches: [t(205, 450)], bubbles: true, cancelable: true }));
  main.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [t(206, 480)], bubbles: true, cancelable: true }));
  return 'vertical dispatched';
})()" >/dev/null 2>&1
sleep 0.8
URL=$($AB get url 2>/dev/null)
echo "$URL" | grep -q "view=shopping" && echo "  ok: вертикальный свайп игнорирован" || echo "  !! вертикальный свайп сменил вид: $URL"

echo "── 11. Узкий экран 360×740: панель с самыми длинными подписями"
$AB set viewport 360 740 >/dev/null 2>&1
$AB storage local set kladovaya-tabbar '["dashboard","scanner","calendar","master"]' >/dev/null 2>&1
open_view ""
shot 10-narrow-custom-bar.png --full
open_view "?view=settings"
$AB find role tab click --name "Навигация" >/dev/null 2>&1
sleep 0.8
shot 11-narrow-settings-navigation.png --full

echo "── 12. Десктоп 1920×1080: сайдбар без изменений, нижней панели нет"
$AB set viewport 1920 1080 >/dev/null 2>&1
open_view "?view=stock"
shot 12-desktop-sidebar.png --full
$AB storage local clear >/dev/null 2>&1

echo "Готово: $DIR"

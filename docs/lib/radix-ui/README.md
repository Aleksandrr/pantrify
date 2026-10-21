# Radix UI (@radix-ui/react-dropdown-menu и семейство)

**Зачем в проекте:** примитивы доступности — диалоги, меню, вкладки, селекты (обёртки в `src/components/ui/*`).
**Версии:** dropdown-menu ^2.2.1, dialog ^1.1.14, select ^2.2.5, tabs ^1.1.12 (package.json, обновляются перед релизами).
**Актуализировано:** 2026-10-20 (итерация #16). Первоисточники: radix-ui.com/primitives/docs/components/dropdown-menu; github.com/radix-ui/primitives issues #1272, #2331.

## Ключевой API (используем)

- `DropdownMenu.Root` → `Trigger` → `Portal` → `Content` → `Item/CheckboxItem/RadioItem/Label/Separator`.
- `modal` (Root, default **true**): модальный режим = focus-trap + **scroll-lock** (`body[data-scroll-locked]`, `overflow:hidden` + компенсация ширины скроллбара). `modal={false}` = без блокировки прокрутки.
- `Select.Root`/`Tabs.Root`/`Dialog.Root` — аналогичное семейство; Select и Dialog тоже лочат скролл при открытии (для них это ожидаемое модальное поведение — не трогаем).

## Gotchas

1. **Scroll-lock дропдаунов «прыгал» контентом на мобильных** (инцидент итерации #16): открытие любого `DropdownMenu` вешало `overflow:hidden` на body — на мобильных браузерах позиция прокрутки сбрасывается, страница «прыгает» к шапке при каждом открытии меню (пользователь назвал это «содержимое окна прыгает при открытии верхнего меню»). Фикс: обёртка `src/components/ui/dropdown-menu.tsx` ставит `modal={false}` на Root — рекомендация мейнтейнера radix в #1272 («make your menu non-modal… passing the `modal={false}` prop to the `Root` part»). Официально поддерживаемый режим; меню закрывается по внешнему pointerdown.
2. **`body[data-scroll-locked]` и скроллбар на десктопе**: при блокировке тело получает `padding-right`-компенсацию — контент может дёрнуться по горизонтали, если в верстке есть `100vw`-элементы. Правило проекта: не использовать `100vw` в layout; фиксированная нижняя панель привязана к `inset-x-0`, а не к ширине тела.
3. Меню с `modal={false}` НЕ закрывается при скролле колесом позади меню (pointerdown не стреляет); на тач-скролле закрывается (pointerdown стреляет). Принято как меньшее зло против прыжка страницы.
4. Диалоги (Dialog) и селекты (Select) лочат скролл осознанно (полноценные модальные слои) — при открытии диалога «скачок» это ожидаемое поведение оверлея, не баг.

## Рабочий пример (обёртка проекта уже применяет modal={false})

```tsx
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

<DropdownMenu>
  <DropdownMenuTrigger aria-label="Действия">…</DropdownMenuTrigger>
  <DropdownMenuContent align="end" className="w-52">
    <DropdownMenuItem onSelect={handler}>…</DropdownMenuItem>
  </DropdownMenuContent>
</DropdownMenu>
```

5. **Sticky-футер в мобильном bottom-sheet перекрывал поля формы** (инцидент итерации #20, «кнопки наезжают на содержимое»): `DialogFooter` со `sticky bottom-0` внутри скроллящегося `DialogContent` физически НЕ МОЖЕТ не перекрывать контент — когда форма выше вьюпорта, «прилипшая» панель всегда лежит поверх полосы контента ~высоты футера (замер: последний контрол формы прятался под футером целиком, перекрытие 53px за его нижний край). Фикс в `src/components/ui/dialog.tsx`: `DialogContent` стал flex-колонкой — дети скроллятся в `dialog-scroll` (min-h-0 flex-1 overflow-y-auto), а `DialogFooter` ПОРТАЛИТСЯ в отдельный док `dialog-footer-dock` под скролл-зоной (createPortal + контекст). Футер бывает вложен в `<form>` (RHF) на произвольной глубине — submit-ассоциация сохранена скрытой кнопкой-реле: видимая кнопка `type="submit"` в доке по клику жмёт `display:none`-кнопку, оставшуюся в DOM формы (нативная активация сабмита работает и для скрытых кнопок; проверено живым POST-ом). Мораль: позиционирование потомка НЕ может вывести его из scrollport предка — только изменение DOM (портал) или правка call-site'ов.

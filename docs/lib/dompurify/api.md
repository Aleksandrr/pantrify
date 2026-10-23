# dompurify — используемое API (конспект с примерами)

## sanitize — базовый вызов

```ts
import DOMPurify from "dompurify";

// Дефолтный allowlist: html+svg+mathml без script/iframe/object/embed/base;
// on*-атрибуты вырезаются, javascript:/vbscript: и data:text/html отклоняются,
// SANITIZE_DOM срезает DOM-clobbering.
DOMPurify.sanitize('<img src=x onerror=alert(1)>');           // '<img src="x">'
DOMPurify.sanitize('<a href="javascript:alert(1)">x</a>');     // '<a>x</a>'
DOMPurify.sanitize('<h2>Т</h2>');                              // '<h2>Т</h2>'

// Наш профиль: поверх дефолтов запрет инлайн-стилей (тег и атрибут).
DOMPurify.sanitize('<p style="color:red">s</p>', {
  FORBID_TAGS: ["style"],
  FORBID_ATTR: ["style"],
});  // '<p>s</p>'
```

## addHook — табнаббинг-хук (afterSanitizeAttributes)

```ts
DOMPurify.addHook("afterSanitizeAttributes", (node) => {
  if (node instanceof HTMLAnchorElement && node.getAttribute("href") !== null) {
    node.setAttribute("target", "_blank");
    node.setAttribute("rel", "noopener noreferrer");
  }
});
// sanitize('<a href="https://e.com">l</a>')
// → '<a href="https://e.com" target="_blank" rel="noopener noreferrer">l</a>'
```

Хук глобален и накапливается — ставить один раз (флаг `hookInstalled` в `src/lib/sanitize-html.ts`), иначе при HMR задублируется.

## isSupported — fail-secure гейт

```ts
if (!DOMPurify.isSupported) return escapeAsText(dirty); // SSR: нет window
```

Без DOM `sanitize()` возвращает вход как есть (fail-open) — проверка обязательна (см. gotchas.md).

## Обёртка проекта

Весь проект работает через `sanitizeGrocyHtml(dirty)` из `src/lib/sanitize-html.ts` (хук + FORBID style + fail-secure). Негативные PAT-тесты: `tests/unit/sanitize-html.test.tsx` (`// @vitest-environment jsdom`).

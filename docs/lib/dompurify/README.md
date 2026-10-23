# dompurify — кэш знаний (RULES.md 5.2)

- **Зачем в проекте:** санитизация Grocy-авторского HTML (описания дел/оборудования/рецептов) перед `dangerouslySetInnerHTML` — закрывает DOM-XSS-класс из PayloadsAllTheThings (RULES.md 7.1) поверх CSP nonce+strict-dynamic: CSP блокирует исполнение, DOMPurify вырезает сам вектор (on*-хендлеры, `<script>`/`<iframe>`/`<object>`, `javascript:`-URI, mXSS-мутации, DOM clobbering).
- **Версия:** dompurify 3.4.17 (dependencies, prod-бандл; добавлена в итерации #31 по явному L3-одобрению человека).
- **Дата актуализации:** 2026-10-23 (итерация #31 — `src/lib/sanitize-html.ts`, PAT-тесты `tests/unit/sanitize-html.test.tsx`).
- **Первоисточники:** https://github.com/curefare/DOMPurify ; https://purify.js.dev/ ; README в пакете.

## Используемое API (кратко)

- `DOMPurify.sanitize(dirty, { FORBID_TAGS: ["style"], FORBID_ATTR: ["style"] })` — дефолтный allowlist (html+svg+mathml, БЕЗ script/iframe/object/embed/base) + запрет инлайн-стилей (закрывает оговорку `style-src 'unsafe-inline'`).
- `DOMPurify.addHook("afterSanitizeAttributes", fn)` — табнаббинг-хук: каждый `<a href>` получает `target="_blank" rel="noopener noreferrer"`.
- `DOMPurify.isSupported` — гейт fail-secure: без DOM (SSR) санитайзер неработоспособен → `escapeAsText` (см. gotchas).

## Главные мины (см. gotchas.md)

1. **happy-dom ломает обход DOMPurify** (пустые nodeName в хуках, атрибуты не посещаются, `<div>/<a>` разворачиваются в текст, а `<source onerror>` выживает) — тесты с пейлоадами обязаны идти под jsdom: `// @vitest-environment jsdom`. Прод-поведение в Chromium корректно (проверено агент-браузером, security-qa-31).
2. **Без DOM sanitize отдаёт грязную разметку как есть** (fail-open!) — обязательно проверять `isSupported` и экранировать в текст самому (наш `escapeAsText`).
3. jsdom — dev-зависимость (30.x) ровно для этих тестов; в прод-бандл не входит.

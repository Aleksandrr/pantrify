# dompurify — подводные камни

## happy-dom недостаточен для DOMPurify (поймано в итерации #31)

Симптомы под happy-dom (vitest, дефолтное окружение проекта):

- `DOMPurify.sanitize("<div>a</div><p>b</p>")` → `"a<p>b</p>"` — div/`<a>`/`<h1>`–`<h6>`/`<span>` разворачиваются в текст (KEEP_CONTENT-unwrap как будто тег «не разрешён»);
- `<img src=x onerror=alert(1)>` иногда удаляется ЦЕЛИКОМ, иногда (в смешанном документе) остаётся **с живым onerror**;
- `<svg><animate onbegin=alert(1)>` и `<video><source onerror=alert(1)>` выживают с хендлерами;
- хук `uponSanitizeElement` получает узлы с **пустым** `nodeName`, attribute-хуки вообще не вызываются.

Причина: DOMPurify строит обход через `createNodeIterator`/`getElementsByTagName`, захваченные из главного `document` при инициализации модуля (`createDOMPurify(window)`), а парсинг — через `new DOMParser()`. Реализации этих API в happy-dom не дают консистентного дерева для чужого документа; DOMPurify официально тестируется против jsdom.

Следствия:

- **Тесты DOMPurify обязаны идти под jsdom**: первая строка файла — `// @vitest-environment jsdom` (см. `tests/unit/sanitize-html.test.tsx`). jsdom 30.x добавлена как dev-зависимость ровно для этого (в прод не входит).
- Прод-поведение (настоящий Chromium) проверено независимо: `scripts/dompurify-browser-probe.html` + agent-browser eval — h2/div/img-с-вырезанным-onerror/svg-очищенный — всё корректно (docs/project/security-qa-31).
- Диагностический приём при подозрении на окружение: `DOMPurify.addHook("uponSanitizeElement", ...)` и смотреть `data.tagName` — пустой тег = обход сломан, проблема окружения, не пейлоада.

## Без DOM sanitize — fail-OPEN (документированное поведение)

`createDOMPurify(undefined)` даёт `isSupported === false`, и `sanitize()` возвращает вход **как есть**. Это случается при SSR клиентских компонентов (window нет). Наша обёртка `sanitizeGrocyHtml` проверяет `isSupported` и возвращает `escapeAsText(dirty)` — fail-secure по правилу 3.3 (отказ = ошибка, а не «угадать»). Побочный эффект при гипотетическом SSR с данными: hydration-mismatch — громкий сигнал, а не тихая дыра.

## Дефолты 3.x, на которые опираемся (не переопределять без причины)

- Allowlist тегов: html + svg + mathml, НЕ входят script/iframe/object/embed/base/applet → их не нужно форбидить вручную.
- `SANITIZE_DOM: true` (default) — срезает DOM-clobbering (`<img name=body>`, `id=location`).
- `data:`-URI разрешены только для media-тегов (img/video/audio/source…), `data:text/html` — никогда.
- `FORBID_TAGS`/`FORBID_ATTR` ДОБАВЛЯЮТ запреты к дефолтному allowlist (не заменяют его) — в отличие от `ALLOWED_TAGS`, который заменил бы список целиком.
- Инлайн-`style` разрешён дефолтом — мы форбидим явно: закрывает задокументированную оговорку CSP `style-src 'unsafe-inline'`; визуальный эффект — потеря цвет/шрифтов из вставок «из Word» (Grocy-TinyMCE в прод-инстансов обычно emits семантический HTML, редкая потеря).

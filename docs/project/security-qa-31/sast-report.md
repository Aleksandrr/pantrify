# SAST-отчёт — итерация #31 (RULES.md 7.2, референс 7.1)

Дата: 2026-10-23T08:46:03Z · цель: Кладовая 0.25.5 · сканер: scripts/sast-31.mjs
Методика/payload-классы: PayloadsAllTheThings (github.com/swisskyrepo), разделы: XSS Injection, CSV Injection, Command Injection, Upload Insecure Files, API Key Leaks, Tabnabbing, Open Redirect, Denial of Service, Prototype Pollution, CORS Misconfiguration.

## Сводка

Находок: 5 · CRITICAL: 0 · HIGH: 0 · MEDIUM: 0 · LOW: 5 · INFO: 0

## Находки

| # | Класс | Seriousness | Файл:строка | Evidence | PAT-раздел | Диспозиция |
|---|-------|----------|-------------|----------|-----------|-------------|
| 1 | DOM-XSS-SINK | LOW | src/lib/sanitize-html.ts:4 | `dangerouslySetInnerHTML` | XSS Injection | санитизировано DOMPurify (sanitizeGrocyHtml, итерация #31): on*-хендлеры/script/javascript:-URI/style вырезаны до рендера; негативные PAT-тесты — tests/unit/sanitize-html.test.tsx |
| 2 | DOM-XSS-SINK | LOW | src/modules/assets/qr-label.tsx:48 | `dangerouslySetInnerHTML` | XSS Injection | safe-by-construction: SVG из uqr по строго валидированному пейлоуду (недоверенный ввод в строку SVG не попадает) |
| 3 | DOM-XSS-SINK | LOW | src/modules/household/rich-text.tsx:11 | `dangerouslySetInnerHTML` | XSS Injection | санитизировано DOMPurify (sanitizeGrocyHtml, итерация #31): on*-хендлеры/script/javascript:-URI/style вырезаны до рендера; негативные PAT-тесты — tests/unit/sanitize-html.test.tsx |
| 4 | DOM-XSS-SINK | LOW | src/modules/household/rich-text.tsx:26 | `dangerouslySetInnerHTML` | XSS Injection | санитизировано DOMPurify (sanitizeGrocyHtml, итерация #31): on*-хендлеры/script/javascript:-URI/style вырезаны до рендера; негативные PAT-тесты — tests/unit/sanitize-html.test.tsx |
| 5 | DOM-XSS-SINK | LOW | src/modules/recipes/recipe-detail.tsx:257 | `dangerouslySetInnerHTML` | XSS Injection | санитизировано DOMPurify (sanitizeGrocyHtml, итерация #31): on*-хендлеры/script/javascript:-URI/style вырезаны до рендера; негативные PAT-тесты — tests/unit/sanitize-html.test.tsx |

## Позитивные контроли

| Контроль | OK | Детали |
|----------|----|--------|
| ENV-NOT-TRACKED | ✅ | .env в .gitignore (проверено git-статусом итерации) |
| CSV-FORMULA-NEUTRALIZED | ✅ | src/lib/csv.ts: FORMULA_PREFIXES — нейтрализация ведущих = + - @ (PAT CSV Injection) |
| XLSX-INLINE-STRINGS | ✅ | src/lib/xlsx.ts: inline-строки <is><t>, элементов <f> нет — Excel не интерпретирует как формулу |
| BFF-REQUEST-CAP | ✅ | route.ts: лимит размера ТЕЛА запроса (ответ 5 MiB ограничен, запрос — проверяем) |
| LOCALSTORAGE-NO-SECRETS | ✅ | localStorage-ключи: — (секретных нет) |
| NO-REDIRECT-SURFACE | ✅ | редиректы в коде приложения отсутствуют |
| TS-SUPPRESSIONS-BASELINE | ✅ | @ts-ignore/@ts-expect-error в src/: 0 (бейзлайн 0) |
| CSP-NONCE-MIDDLEWARE | ✅ | src/middleware.ts: CSP nonce + strict-dynamic (прод) |
| SECURITY-HEADERS-CONFIG | ✅ | next.config.ts: 5 security-заголовков |
| URL-NORMALIZE-SCHEME-ALLOWLIST | ✅ | config.ts: только http/https, без userinfo/фрагментов |
| BFF-METHOD-ALLOWLIST | ✅ | route.ts: allowlist GET/POST/PUT/DELETE |
| BFF-NO-REDIRECT-FOLLOW | ✅ | route.ts: redirect: manual (без следования) |
| BFF-TIMEOUT | ✅ | route.ts: таймаут исходящих |
| CONNECTION-ZOD | ✅ | connection: zod-схема входа |
| COOKIE-FLAGS | ✅ | connection cookie: httpOnly + SameSite=Strict |
| DSIH-SANITIZED | ✅ | все dSIH-стоки (src/lib/sanitize-html.ts, src/modules/assets/qr-label.tsx, src/modules/household/rich-text.tsx, src/modules/recipes/recipe-detail.tsx) либо санитизированы sanitizeGrocyHtml (DOMPurify), либо safe-by-construction |
| DOMPURIFY-DEP | ✅ | dompurify 3.x в dependencies (package.json) и запинен в bun.lock — санитизация Grocy-HTML (итерация #31, L3 одобрен) |
| DOMPURIFY-PAT-TESTS | ✅ | tests/unit/sanitize-html.test.tsx: 40 негативных тестов на пейлоадах PAT (XSS Injection/mXSS/DOM clobbering) + сохранение легитимной разметки + табнаббинг-хук (jsdom-окружение: happy-dom ломает обход DOMPurify) |
| DOCKER-NONROOT | ✅ | Dockerfile: USER non-root |
| DOCKER-HEALTHCHECK | ✅ | Dockerfile: HEALTHCHECK |
| DOCKER-DIGEST-PIN | ✅ | Dockerfile: базовый образ по digest |
| PAT-CORPUS-PRESENT | ✅ | security/XSS Injection и соседние разделы PAT (gitignored, вне поставки; распаковка --strip-components=1 в security/) |

## Инвентарь поверхности

**API-роуты (`src/app/**/route.ts`):** src/app/api/connection/route.ts, src/app/api/grocy/[...path]/route.ts

**File input'ы:** 
- src/modules/household/equipment-form-dialog.tsx:115 — type="file"
                accept="application/pdf"
                className="sr-only"
                aria-label={t("
- src/modules/master-data/import-products-dialog.tsx:172 — type="file"
            accept=".xlsx,.csv"
            className="sr-only"
            aria-label={t("importPick")}
   
- src/modules/master-data/picture-field.tsx:107 — type="file"
            accept="image/*"
            className="sr-only"
            disabled={disabled}
            onC
- src/modules/master-data/userfield-file-control.tsx:88 — type="file"
          accept={isImage ? "image/*" : undefined}
          className="sr-only"
          disabled={disable
- src/modules/settings/settings-sections.tsx:146 — type="file"
            accept="image/*"
            className="sr-only"
            aria-label={t("avatarFileInput")}
 

**Динамические href/src/action (ручная классификация — источники Grocy/локальные URL; javascript:-схема не встречается):**
- src/modules/assets/asset-record.tsx:77 — {href}
- src/modules/assets/asset-record.tsx:93 — {grocyFileUrl("userfiles", file.storedName)}
- src/modules/assets/asset-record.tsx:99 — {grocyFileUrl("userfiles", file.storedName)}
- src/modules/household/equipment-tab.tsx:58 — {manualUrl}
- src/modules/master-data/picture-field.tsx:86 — {previewSrc}
- src/modules/master-data/userfield-file-control.tsx:114 — {fileHref ?? "#"}
- src/modules/master-data/userfield-file-control.tsx:140 — {imageHref}
- src/modules/recipes/recipe-detail.tsx:129 — {grocyPictureUrl("recipepictures", recipe.picture_file_name, 400)}
- src/modules/stock/product-detail.tsx:185 — {grocyPictureUrl("productpictures", p.picture_file_name, 400)}
- src/modules/user/user-avatar.tsx:60 — {pictureUrl}

**localStorage-ключи:** —

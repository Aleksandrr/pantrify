# SAST-отчёт — итерация #34 «Публичный контур» (RULES.md 7.2)

Дата: 2026-10-23T11:42:17Z · цель: Кладовая 0.25.8 · сканер: scripts/sast-34.mjs
Методики/референсы: наследие #33 (PAT XSS/CSV/Command Injection, Upload, API Key Leaks, Tabnabbing, Open Redirect, DoS/ReDoS, PP, CORS; eslint-plugin-security detect-*; semgrep p/owasp-top-ten, p/typescript, p/nodejs, p/secrets; gitleaks) · NEW #34: OWASP SSRF Prevention Cheat Sheet (IANA special-purpose v4/v6 + v4-mapped + DNS), OWASP Rate Limiting Cheat Sheet / WSTG-ATHN-04, A06 (границы доверия cookie/env), A02 (конфиг поставки), A09 (логи без секретов), Web Cache Deception (no-store на всех ответах).

## Сводка

Находок: 12 · CRITICAL: 0 · HIGH: 0 · MEDIUM: 0 · LOW: 10 · INFO: 2

## Карта покрытия (эволюция #33 → #34, публичный контур)

| Методика (источник) | Класс | #33 | #34 |
|---|---|---|---|
| PAT XSS / Command Injection / Tabnabbing / API Key Leaks / CSV / Upload / DoS / PP / CORS / Open Redirect | наследие | ✅ | ✅ без изменений |
| eslint-plugin-security detect-* (10 правил) + semgrep + gitleaks | наследие | ✅ | ✅ без изменений |
| OWASP SSRF Prevention Cheat Sheet | IANA v4/v6 + v4-mapped/translated + DNS-резолв; гвард до probe; отказ старых sealed-cookie; граница доверия env vs cookie | — | ✅ NEW |
| OWASP Rate Limiting / WSTG-ATHN-04 | sliding window connection+proxy; 429+Retry-After; env-ручки; лимит ДО probe-оракула | — | ✅ NEW |
| Namespace-гвард upstream | dot-сегменты + verify-after-build /api/ | — | ✅ NEW (defense-in-depth) |
| Privacy: SW-кэш vs сессия | purge-api-cache на connect/disconnect | — | ✅ NEW |
| OWASP A02 (конфиг поставки) | .env.example/compose/README-DEPLOY публичный профиль; Caddyfile вне архивов | — | ✅ NEW |
| OWASP A09 (логи) | секреты в console.* | частично | ✅ NEW контроль |
| Web Cache Deception | no-store на ВСЕХ ответах API-роутов (4xx/429/5xx) | частично | ✅ NEW по роутам |

## Находки

| # | Класс | Seriousness | Файл:строка | Evidence | Референс | Диспозиция |
|---|-------|----------|-------------|----------|-----------|-------------|
| 1 | DOM-XSS-SINK | LOW | src/lib/sanitize-html.ts:4 | `dangerouslySetInnerHTML` | XSS Injection | санитизировано DOMPurify (sanitizeGrocyHtml, итерация #31): on*-хендлеры/script/javascript:-URI/style вырезаны до рендера; негативные PAT-тесты — tests/unit/sanitize-html.test.tsx |
| 2 | DOM-XSS-SINK | LOW | src/modules/assets/qr-label.tsx:48 | `dangerouslySetInnerHTML` | XSS Injection | safe-by-construction: SVG из uqr по строго валидированному пейлоуду (недоверенный ввод в строку SVG не попадает) |
| 3 | DOM-XSS-SINK | LOW | src/modules/household/rich-text.tsx:11 | `dangerouslySetInnerHTML` | XSS Injection | санитизировано DOMPurify (sanitizeGrocyHtml, итерация #31): on*-хендлеры/script/javascript:-URI/style вырезаны до рендера; негативные PAT-тесты — tests/unit/sanitize-html.test.tsx |
| 4 | DOM-XSS-SINK | LOW | src/modules/household/rich-text.tsx:26 | `dangerouslySetInnerHTML` | XSS Injection | санитизировано DOMPurify (sanitizeGrocyHtml, итерация #31): on*-хендлеры/script/javascript:-URI/style вырезаны до рендера; негативные PAT-тесты — tests/unit/sanitize-html.test.tsx |
| 5 | DOM-XSS-SINK | LOW | src/modules/recipes/recipe-detail.tsx:257 | `dangerouslySetInnerHTML` | XSS Injection | санитизировано DOMPurify (sanitizeGrocyHtml, итерация #31): on*-хендлеры/script/javascript:-URI/style вырезаны до рендера; негативные PAT-тесты — tests/unit/sanitize-html.test.tsx |
| 6 | PSEUDO-RANDOM-NONCRYPTO | LOW | src/lib/grocy/pictures.ts:38 | `Math.random — генерация имён файлов (паритет с RandomString() Grocy)` | eslint-plugin-security:detect-pseudoRandom-bytes | не криптографическая цель: коллизионная устойчивость имён, не токены/секреты — принято осознанно |
| 7 | PSEUDO-RANDOM-NONCRYPTO | LOW | src/lib/grocy/pictures.ts:38 | `Math.random — генерация имён файлов (паритет с RandomString() Grocy)` | eslint-plugin-security:detect-pseudoRandom-bytes | не криптографическая цель: коллизионная устойчивость имён, не токены/секреты — принято осознанно |
| 8 | PSEUDO-RANDOM-NONCRYPTO | LOW | src/modules/master-data/userfield-file-control.tsx:26 | `Math.random — генерация имён файлов (паритет с RandomString() Grocy)` | eslint-plugin-security:detect-pseudoRandom-bytes | не криптографическая цель: коллизионная устойчивость имён, не токены/секреты — принято осознанно |
| 9 | DOC-COOKIE-UI | LOW | src/i18n/use-locale-switch.ts:9 | `document.cookie = (UI-преференс)` | Methodology | не секрет: accent/locale — enum-значения, SameSite=Strict, httpOnly не нужен (читается клиентом намеренно) |
| 10 | DOC-COOKIE-UI | LOW | src/lib/hooks/use-accent-switch.ts:37 | `document.cookie = (UI-преференс)` | Methodology | не секрет: accent/locale — enum-значения, SameSite=Strict, httpOnly не нужен (читается клиентом намеренно) |
| 11 | TIMING-COMPARE | INFO | src/app/api/connection/route.ts:164 | `apiKey !== u` | eslint-plugin-security:detect-possible-timing-attacks | разбор: для секретов — timingSafeEqual (в проекте ключ передаётся заголовком в Grocy, не сравнивается локально) |
| 12 | TIMING-COMPARE | INFO | src/lib/grocy/config.ts:108 | `password !== "` | eslint-plugin-security:detect-possible-timing-attacks | разбор: для секретов — timingSafeEqual (в проекте ключ передаётся заголовком в Grocy, не сравнивается локально) |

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
| REGEXP-LITERAL-ONLY | ✅ | new RegExp(переменная) в src/: 0 — построение регэкспов из недоверенного ввода отсутствует |
| REGEXP-NO-CATASTROPHIC | ✅ | регэкспы с признаком катастрофического бэктрекинга: 0 (эвристика вложенных квантификаторов) |
| CRYPTO-USE-UUID | ✅ | nonce CSP — crypto.randomUUID; IV cookie — randomBytes (node:crypto), не Math.random |
| OBJECT-INJECTION-INVENTORY | ✅ | вычисляемый доступ obj[expr]: ~200 вхождений — TS strict + noUncheckedIndexedAccess держат границу; критичных слияний недоверенного JSON со статусными объектами нет (PROTO-POLLUTION = 0 находок выше) |
| WEAK-CRYPTO-NONE | ✅ | md5/sha1/des/rc4/aes-128, rejectUnauthorized:false в src/ отсутствуют (cookie — aes-256-gcm, деплой-чексаммы — sha256) |
| BUFFER-MODERN | ✅ | new Buffer()/noAssert=true в src/ отсутствуют — только Buffer.from/subarray/concat |
| FS-NONE-IN-APP | ✅ | node:fs в src/ не используется — файлы ходят через BFF/PUT Grocy, файловая система сервера недоступна из кода приложения |
| ENV-CLIENT-SURFACE | ✅ | env в клиентских модулях: src/modules/settings/settings-view.tsx:298 — NEXT_PUBLIC_APP_VERSION (клиент) — только NEXT_PUBLIC_* |
| DEBT-MARKERS-INVENTORY | ✅ | TODO/FIXME/HACK в src/: 0 — чисто |
| PAT-CORPUS-PRESENT | ✅ | security/XSS Injection и соседние разделы PAT (gitignored, вне поставки; распаковка --strip-components=1 в security/) |
| SSRF-GUARD-LIB | ✅ | private-network-guard.ts: IANA special-purpose v4/v6 диапазоны + v4-mapped/translated + DNS-резолв (lookup all) |
| SSRF-GUARD-WIRED | ✅ | connection POST: гвард до probe (до любого исходящего fetch) — 400 forbidden_target |
| SSRF-GUARD-SEALED | ✅ | parseSealed: cookie, запечатанные до гварда с приватным IP-литералом, отклоняются (fail secure) |
| SSRF-GUARD-ESCAPE-HATCH | ✅ | ALLOW_PRIVATE_GROCY=true — осознанный LAN-профиль self-hosted (в публичном контуре выключен) |
| SSRF-TRUST-BOUNDARY | ✅ | env-цель (GROCY_BASE_URL) — доверенная граница деплойера, гварду не подчиняется (resolveConnection гвард не вызывает); cookie-цель — гвард (A06: границы доверия разведены) |
| RATE-LIMIT-LIB | ✅ | rate-limit.ts: sliding window, Retry-After, XFF-последняя-запись, лимит ключей карты |
| RATE-LIMIT-CONNECTION | ✅ | connection POST/DELETE: лимит (дефолт 10/мин на клиента), 429 + Retry-After + no-store |
| RATE-LIMIT-PROXY | ✅ | BFF-прокси: лимит (дефолт 600/5 мин на клиента), 429 без форвардинга |
| RATE-LIMIT-ENV-KNOBS | ✅ | ручки окружения читаются на каждый вызов (тюнинг без пересборки) |
| RATE-LIMIT-BEFORE-PROBE | ✅ | лимит срабатывает до probe: брутфорс-оракул ключей задушен квотой |
| NAMESPACE-GUARD | ✅ | grocyApiUrl: dot-сегменты отклонены + verify-after-build префикса /api/ (defense-in-depth поверх нормализации Next) |
| SW-CACHE-PURGE-HANDLER | ✅ | sw.js: message-хендлер purge-api-cache — удаляет pantrify-api-* кэши |
| SW-CACHE-PURGE-WIRED | ✅ | use-connection.ts: purge на connect (смена инстанса) и disconnect (logout) |
| SW-CACHE-NO-CREDS | ✅ | sw.js не оперирует секретами (ключ живёт только в httpOnly cookie/сервере) |
| ENV-EXAMPLE-PUBLIC-KEYS | ✅ | .env.example: публичный профиль прописан (гвард + оба лимита) с комментарием генерации секрета |
| COMPOSE-ENV-PASS | ✅ | docker-compose: env-пропуск трёх ручек с дефолтами (= коду) |
| DEPLOY-README-PUBLIC-PROFILE | ✅ | README-DEPLOY: профиль публичного развёртывания (TLS+HSTS+XFF, лимиты, ALLOW_PRIVATE_GROCY, multi-replica-оговорка) |
| CADDYFILE-NOT-SHIPPED | ✅ | Caddyfile (XTransformPort-хендлер песочницы превью) в релизные архивы не входит — проверено составом архивов 11.2 (deploy- allowlist без Caddyfile) |
| LOG-NO-SECRETS | ✅ | console.* в src/ не касается apiKey/Authorization/secret — только метод/путь/статус/длительность |
| API-NO-STORE | ✅ | 2 API-роута: все JSON-ответы (вкл. 4xx/429/5xx) уходят с Cache-Control: no-store — общие прокси/CDN не кэшируют |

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

**process.env-использование (сервер/клиент):**
- src/lib/grocy/config.ts:30 — SESSION_SECRET (server)
- src/lib/grocy/config.ts:86 — ALLOW_PRIVATE_GROCY (server)
- src/lib/grocy/config.ts:127 — GROCY_BASE_URL (server)
- src/lib/grocy/config.ts:129 — GROCY_API_KEY (server)
- src/lib/grocy/private-network-guard.ts:149 — ALLOW_PRIVATE_GROCY (server)
- src/middleware.ts:14 — NODE_ENV (server)
- src/modules/settings/settings-view.tsx:298 — NEXT_PUBLIC_APP_VERSION (клиент)

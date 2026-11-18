# SAST-отчёт — итерация #71: ревалидация SAST-70 на дереве CSP-фикса статических маршрутов (RULES.md 7.2)

Дата: 2026-11-18T13:16:44Z · цель: Кладовая 0.28.16+ · сканер: scripts/sast-70.mjs без изменений (наследует #68 полностью — все 102 контроля; ревалидация #71: код-фикс — next.config.ts, вне src-сканируемой поверхности)
Методики/референсы: полное наследие #54 (демо-киоск, CSP-пиннинг, SSRF/RateLimit/XFF/cookie-крипто, PAT-корпус, eslint-plugin-security/semgrep/gitleaks-методики) · NEW #68: ZOMBIE-FILE reachability (граф импортов — волна №9 принесла rogue GET /api и 27 мёртвых модулей в релиз 0.28.13), API-ROUTE-ALLOWLIST, харднинг читателей XLSX/CSV (zip-бомбы declared/actual, DTD/billion-laughs, структурные лимиты), SAFE-HREF покрытие динамических href, экспорт всех полей с нейтрализацией формул, импорт-валидация по типам полей (доверенные ключи присваивания, прото-заголовки unmapped, isSafeHref на link-значениях).

## Сводка

Находок: 14 · CRITICAL: 0 · HIGH: 0 · MEDIUM: 0 · LOW: 12 · INFO: 2

## Карта покрытия (эволюция #34 → #46 → #54 → #68 → #70)

| Методика (источник) | Класс | #54 | #68 | #70 |
|---|---|---|---|
| PAT XSS / Command Injection / Tabnabbing / API Key Leaks / CSV / Upload / DoS / PP / CORS / Open Redirect | наследие | ✅ | ✅ без изменений |
| eslint-plugin-security detect-* (10 правил) + semgrep + gitleaks | наследие | ✅ | ✅ без изменений |
| OWASP SSRF Cheat Sheet / Rate Limiting / namespace-гвард / SW-cache / A02 поставка / A09 логи / no-store / XFF-граница / cookie AES-256-GCM | наследие #34–#45 | ✅ | ✅ без изменений |
| Демо-киоск DEMO_MODE + CSP-пиннинг + вход #53 | #54 | ✅ | ✅ без изменений |
| ZOMBIE-FILE reachability + API-ROUTE-ALLOWLIST | #68 | — | ✅ NEW — 2 контроля (находка волны №9 закрыта: rogue /api + 27 мёртвых модулей удалены) |
| Харднинг читателей XLSX/CSV (PAT Upload/DoS/XXE) | #67→#68 | — | ✅ NEW — 6 контролов |
| SAFE-HREF покрытие динамических href (PAT XSS filter bypass) | #67→#68 | — | ✅ NEW — 2 контроля |
| Экспорт всех полей + формулы + round-trip | #67→#68 | — | ✅ NEW — 4 контроля |
| Импорт-валидация по типам полей (доверенные ключи, прото-заголовки) | #66–#67→#68 | — | ✅ NEW — 5 контролов |

## Находки

| # | Класс | Seriousness | Файл:строка | Evidence | Референс | Диспозиция |
|---|-------|----------|-------------|----------|-----------|-------------|
| 1 | DOM-XSS-SINK | LOW | src/components/qr/qr-batch-dialog.tsx:156 | `dangerouslySetInnerHTML` | XSS Injection | safe-by-construction: SVG из uqr по строго валидированному пейлоуду (недоверенный ввод в строку SVG не попадает) |
| 2 | DOM-XSS-SINK | LOW | src/lib/sanitize-html.ts:4 | `dangerouslySetInnerHTML` | XSS Injection | санитизировано DOMPurify (sanitizeGrocyHtml, итерация #31): on*-хендлеры/script/javascript:-URI/style вырезаны до рендера; негативные PAT-тесты — tests/unit/sanitize-html.test.tsx |
| 3 | DOM-XSS-SINK | LOW | src/modules/assets/qr-label.tsx:55 | `dangerouslySetInnerHTML` | XSS Injection | safe-by-construction: SVG из uqr по строго валидированному пейлоуду (недоверенный ввод в строку SVG не попадает) |
| 4 | DOM-XSS-SINK | LOW | src/modules/household/rich-text.tsx:11 | `dangerouslySetInnerHTML` | XSS Injection | санитизировано DOMPurify (sanitizeGrocyHtml, итерация #31): on*-хендлеры/script/javascript:-URI/style вырезаны до рендера; негативные PAT-тесты — tests/unit/sanitize-html.test.tsx |
| 5 | DOM-XSS-SINK | LOW | src/modules/household/rich-text.tsx:26 | `dangerouslySetInnerHTML` | XSS Injection | санитизировано DOMPurify (sanitizeGrocyHtml, итерация #31): on*-хендлеры/script/javascript:-URI/style вырезаны до рендера; негативные PAT-тесты — tests/unit/sanitize-html.test.tsx |
| 6 | DOM-XSS-SINK | LOW | src/modules/recipes/recipe-detail.tsx:257 | `dangerouslySetInnerHTML` | XSS Injection | санитизировано DOMPurify (sanitizeGrocyHtml, итерация #31): on*-хендлеры/script/javascript:-URI/style вырезаны до рендера; негативные PAT-тесты — tests/unit/sanitize-html.test.tsx |
| 7 | PSEUDO-RANDOM-NONCRYPTO | LOW | src/lib/grocy/pictures.ts:38 | `Math.random — генерация имён файлов (паритет с RandomString() Grocy)` | eslint-plugin-security:detect-pseudoRandom-bytes | не криптографическая цель: коллизионная устойчивость имён, не токены/секреты — принято осознанно |
| 8 | PSEUDO-RANDOM-NONCRYPTO | LOW | src/lib/grocy/pictures.ts:38 | `Math.random — генерация имён файлов (паритет с RandomString() Grocy)` | eslint-plugin-security:detect-pseudoRandom-bytes | не криптографическая цель: коллизионная устойчивость имён, не токены/секреты — принято осознанно |
| 9 | PSEUDO-RANDOM-NONCRYPTO | LOW | src/modules/master-data/userfield-file-control.tsx:26 | `Math.random — генерация имён файлов (паритет с RandomString() Grocy)` | eslint-plugin-security:detect-pseudoRandom-bytes | не криптографическая цель: коллизионная устойчивость имён, не токены/секреты — принято осознанно |
| 10 | PLAIN-HTTP-URL | LOW | src/lib/app-url.ts:3 | `"http://192.168.1.20:3000"` | semgrep p/nodejs (tls) | инвентарь: незащищённый URL в коде — подтверждений уязвимости нет, TLS инстанса Grocy на совести владельца подключения (экран соединения) |
| 11 | DOC-COOKIE-UI | LOW | src/i18n/use-locale-switch.ts:9 | `document.cookie = (UI-преференс)` | Methodology | не секрет: accent/locale — enum-значения, SameSite=Strict, httpOnly не нужен (читается клиентом намеренно) |
| 12 | DOC-COOKIE-UI | LOW | src/lib/hooks/use-accent-switch.ts:37 | `document.cookie = (UI-преференс)` | Methodology | не секрет: accent/locale — enum-значения, SameSite=Strict, httpOnly не нужен (читается клиентом намеренно) |
| 13 | TIMING-COMPARE | INFO | src/app/api/connection/route.ts:182 | `apiKey !== u` | eslint-plugin-security:detect-possible-timing-attacks | разбор: для секретов — timingSafeEqual (в проекте ключ передаётся заголовком в Grocy, не сравнивается локально) |
| 14 | TIMING-COMPARE | INFO | src/lib/grocy/config.ts:116 | `password !== "` | eslint-plugin-security:detect-possible-timing-attacks | разбор: для секретов — timingSafeEqual (в проекте ключ передаётся заголовком в Grocy, не сравнивается локально) |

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
| CSP-NONCE-MIDDLEWARE | ✅ | src/proxy.ts: CSP nonce + strict-dynamic (прод; middleware→proxy — конвенция Next 16, #48) |
| SECURITY-HEADERS-CONFIG | ✅ | next.config.ts: 5 security-заголовков |
| URL-NORMALIZE-SCHEME-ALLOWLIST | ✅ | config.ts: только http/https, без userinfo/фрагментов |
| BFF-METHOD-ALLOWLIST | ✅ | route.ts: allowlist GET/POST/PUT/DELETE |
| BFF-NO-REDIRECT-FOLLOW | ✅ | route.ts: redirect: manual (без следования) |
| BFF-TIMEOUT | ✅ | route.ts: таймаут исходящих |
| CONNECTION-ZOD | ✅ | connection: zod-схема входа |
| COOKIE-FLAGS | ✅ | connection cookie: httpOnly + SameSite=Strict |
| DSIH-SANITIZED | ✅ | все dSIH-стоки (src/components/qr/qr-batch-dialog.tsx, src/lib/sanitize-html.ts, src/modules/assets/qr-label.tsx, src/modules/household/rich-text.tsx, src/modules/recipes/recipe-detail.tsx) либо санитизированы sanitizeGrocyHtml (DOMPurify), либо safe-by-construction |
| DOMPURIFY-DEP | ✅ | dompurify 3.x в dependencies (package.json) и запинен в bun.lock — санитизация Grocy-HTML (итерация #31, L3 одобрен) |
| DOMPURIFY-PAT-TESTS | ✅ | tests/unit/sanitize-html.test.tsx: 40 негативных тестов на пейлоадах PAT (XSS Injection/mXSS/DOM clobbering) + сохранение легитимной разметки + табнаббинг-хук (jsdom-окружение: happy-dom ломает обход DOMPurify) |
| DOCKER-NONROOT | ✅ | Dockerfile: USER non-root |
| DOCKER-HEALTHCHECK | ✅ | Dockerfile: HEALTHCHECK |
| DOCKER-DIGEST-PIN | ✅ | Dockerfile: базовый образ по digest |
| REGEXP-LITERAL-ONLY | ✅ | new RegExp(переменная) в src/: 0 — построение регэкспов из недоверенного ввода отсутствует |
| REGEXP-NO-CATASTROPHIC | ✅ | регэкспы с признаком катастрофического бэктрекинга: 0 (эвристика вложенных квантификаторов) |
| CRYPTO-USE-UUID | ✅ | nonce CSP — crypto.randomUUID; IV cookie — randomBytes (node:crypto), не Math.random |
| OBJECT-INJECTION-INVENTORY | ✅ | вычисляемый доступ obj[expr]: ~266 вхождений — TS strict + noUncheckedIndexedAccess держат границу; критичных слияний недоверенного JSON со статусными объектами нет (PROTO-POLLUTION = 0 находок выше) |
| WEAK-CRYPTO-NONE | ✅ | md5/sha1/des/rc4/aes-128, rejectUnauthorized:false в src/ отсутствуют (cookie — aes-256-gcm, деплой-чексаммы — sha256) |
| BUFFER-MODERN | ✅ | new Buffer()/noAssert=true в src/ отсутствуют — только Buffer.from/subarray/concat |
| FS-NONE-IN-APP | ✅ | node:fs в src/ не используется — файлы ходят через BFF/PUT Grocy, файловая система сервера недоступна из кода приложения |
| ENV-CLIENT-SURFACE | ✅ | env в клиентских модулях: src/modules/settings/settings-view.tsx:298 — NEXT_PUBLIC_APP_VERSION (клиент) — только NEXT_PUBLIC_* |
| DEBT-MARKERS-INVENTORY | ✅ | TODO/FIXME/HACK в src/: 0 — чисто |
| PAT-CORPUS-PRESENT | ✅ | security/ — полный корпус PayloadsAllTheThings (master), gitignored (.gitignore стр. 60), вне поставки: XSS Injection, Directory Traversal, Server Side Request Forgery, CSV Injection, Command Injection, CORS Misconfiguration и др. — источник пейлоадов для SAST/DAST-прогонов |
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
| ENV-LOCAL-GITIGNORED | ✅ | .env покрыт gitignore-шаблоном (.env* с исключением !.env.example) — локальный секрет (SESSION_SECRET) не попадает в git |
| ENV-EXAMPLE-PLACEHOLDERS-ONLY | ✅ | .env.example: только плейсхолдеры (change-me-…) — реальный SESSION_SECRET генерируется deploy.sh (openssl rand -hex 32) |
| RELEASE-ARCHIVE-NO-ENV | ✅ | build-release.sh: allowlist-сборка — cp .env.example явно, .env в копируемых путях отсутствует (секрет физически не попадает в архивы; состав архивов верифицирован итерациями #43/#46) |
| ENV-LOCAL-SECRET-STRONG | ✅ | локальный SESSION_SECRET: не задан (dev без cookie-персистента — warning в логе, не уязвимость) |
| XFF-KEY-LAST-ENTRY | ✅ | rate-limit.ts: ключ = ПОСЛЕДНЯЯ запись XFF — за одним доверенным прокси (nginx proxy_add_x_forwarded_for) это IP клиента; спуфнутый префикс ротацию бакетов не даёт (живое доказательство #45: 10 подделанных префиксов → один бакет → 429) |
| XFF-PROTO-ONLY-HTTPS | ✅ | connection route: x-forwarded-proto читается ТОЛЬКО для Secure-флага cookie — расширение поверхности доверия не создаёт (иные X-Forwarded-* приложением не потребляются) |
| ORIGIN-GATE-HOST-NOT-PROTO | ✅ | origin-guard (#59): PRIMARY — Sec-Fetch-Site (browser-vouched forbidden header, same-origin решает вопрос сам), FALLBACK для pre-2020 браузеров — X-Forwarded-Host (первое значение цепочки); иначе — сверка host-части Origin с Host; схема за TLS-прокси легитимно расходится, host — нет |
| XFF-CONSUMERS-INVENTORY | ✅ | потребители X-Forwarded-* (код, без текстов подсказок): src/app/api/connection/route.ts — x-forwarded-proto; src/lib/http-origin-guard.ts — x-forwarded-host; src/lib/rate-limit.ts — x-forwarded-for — три осознанных (ключ лимитера #34, Secure-флаг #30, origin-fallback #59), все за границей одного доверенного прокси |
| COOKIE-CIPHER-MODERN | ✅ | cookie подключения: aes-256-gcm (аутентифицированное шифрование — подделка ловится auth-tag, не DES/RC4/aes-128) |
| COOKIE-IV-96BIT | ✅ | IV 12 байт (96 бит) — рекомендация NIST для GCM; randomBytes на каждую печать |
| COOKIE-KEY-LEN-GATE | ✅ | гейт длины ключа: SESSION_SECRET < 32 символов → seal/unseal отклоняются (null — cookie не ставится), плейсхолдер из .env.example не проходит гейт |
| COOKIE-FAIL-SECURE | ✅ | fail-secure: подделанный blob / чужой секрет → null → no_connection, а не исключение |
| COOKIE-NO-PLAINTEXT-KEY | ✅ | ключ Grocy не конкатенируется и не логируется — только в заголовок GROCY-API-KEY исходящего запроса (BFF) |
| NGINX-PROFILE-DOCUMENTED | ✅ | README-DEPLOY: полный nginx-профиль (Host $http_host — сохраняет порт, #59; XFF; XFP $scheme; client_max_body_size 5m) — проверен живым сканом #45 (origin-gate 200/403, Secure-cookie, один бакет на клиента) |
| NGINX-BODY-SIZE-ALIGNED | ✅ | выравнивание границ: nginx 5m == BFF MAX_REQUEST_BYTES 5 MiB — легитимные PUT не режутся edge'ом, злое тело блокируется дважды |
| PAT-CORPUS-COMPLETE | ✅ | PAT-корпус: 67 разделов; ключевые для проекта все на месте |
| DEMO-FAIL-CLOSED | ✅ | POST /api/connection: ветка DEMO_MODE стоит ДО rate-limit/probe/SSRF-гарда — 403 demo_mode без единого исходящего запроса, киоск нельзя переподключить на произвольный сервер |
| DEMO-PRIORITY | ✅ | резолвер: DEMO_MODE проверяется ДО cookies()/env — абсолютный приоритет, запечатанная cookie и env-URL/ключ не могут переподключить публичный стенд |
| DEMO-GATE-APP | ✅ | гейт входа: demo → сразу приложение (экрана входа в киоске нет вовсе) |
| DEMO-DELETE-HONEST | ✅ | DELETE в демо-режиме отдаёт живой статус (connected/demo) вместо лжи connected:false — выход из киоска осмысленно скрыт в UI |
| DEMO-URL-SINGLE-SOURCE | ✅ | адрес демо-инстанса — единственный литерал в client-safe модуле (server-only config и оба UI-компонента импортируют его) |
| DEMO-KIOSK-UI-LOCKED | ✅ | настройки: в демо-режиме форма подключения заменена плашкой (мутация бессмысленна — POST 403) |
| CSP-STYLE-HASHES-PINNED | ✅ | три sha256-хэша (пустой <style> sonner, css sonner, transitions-гвард next-themes) живут в src/lib/csp.ts и подставляются в style-src — literals не дублируются в proxy.ts |
| CSP-HASH-GUARD-TEST | ✅ | guard-тест пересчитывает хэши ИЗ node_modules — апгрейд зависимостей, меняющий инъецируемый CSS, краснит сюиту вместо тихого возврата консольных нарушений |
| CSP-NO-UNSAFE-INLINE-STYLE-ELEM | ✅ | style-ELEMENTS остаются за 'self'+хэши (unsafe-inline не вернулся), style-АТРИБУТЫ — по-прежнему 'unsafe-inline' (React/Radix) |
| NONCE-PLUMBED-TO-THEME-SCRIPT | ✅ | nonce запроса (x-nonce из proxy.ts) прокинут page.tsx -> AppRoot/LoginRoot -> Providers -> ThemeProvider: инлайн темы-скрипт next-themes больше не блокируется script-src 'nonce-…' 'strict-dynamic' |
| NONCE-NEVER-LOGGED | ✅ | nonce нигде не логируется (появляется только в HTML-атрибутах и заголовке — по определению CSP) |
| LOGIN-GATE-SERVER-SIDE | ✅ | гейт входа решается в серверном компоненте до монтирования оболочки — «query storm» на несконфигурированном BFF не грузится, браузеру до входа отдаются только login-неймспейсы |
| LOGIN-COOKIE-FLAGS | ✅ | cookie сессии входа: httpOnly + SameSite=strict + Secure при https — ключ не читается JS и не уезжает cross-site |
| LOGIN-KEY-NOT-IN-STATUS | ✅ | GET /api/connection никогда не сериализует сам ключ — только булев hasKey (connected/baseUrl/source/hasKey) |
| METADATA-BASE-FROM-ENV | ✅ | metadataBase задаётся в generateMetadata из runtime PUBLIC_APP_URL (fallback localhost) — относительные og/twitter-картинки резолвятся, warning Next.js уходит |
| INTL-ENVFALLBACK-DEMOTED | ✅ | косметический ENVIRONMENT_FALLBACK use-intl (нет глобального timeZone на сервере) демотирован кастомным onError в обоих корнях — серверный лог чист; реальные ошибки (MISSING_MESSAGE и пр.) остаются громкими |
| ZOMBIE-FILES-NONE | ✅ | граф импортов: 236 модулей, 236 достижимо от точек входа (app/**, proxy.ts, i18n) — мёртвых 0 |
| API-ROUTE-ALLOWLIST | ✅ | инвентарь API-роутов строго {connection, grocy/[...path]} (rogue-эндпоинты вроде «Hello, world!» /api невозможны — находка волны №9 закрыта); фактически: src/app/api/connection/route.ts, src/app/api/grocy/[...path]/route.ts |
| SHEET-LIMIT-FILE-CAP | ✅ | лимит размера файла (10 МБ) в обоих читателях — гигантский файл отклоняется до парсинга |
| SHEET-LIMIT-BOMB-DECLARED | ✅ | zip-бомба: inflated-лимиты на entry (64 МБ) и суммарно (128 МБ) — и ЗАЯВЛЕННЫЙ (declared) и ФАКТИЧЕСКИЙ (врущий заголовок) размер проверяются |
| SHEET-LIMIT-XML-NO-DTD | ✅ | DTD/ENTITY (billion-laughs, PAT XXE) в worksheet/sharedStrings отвергается напрочь — OOXML DTD не несёт |
| SHEET-LIMIT-STRUCT-CAPS | ✅ | структурные лимиты: 10k строк / 256 колонок (sparse ZZZZ1-атака) / 32 767 симв. ячейки (предел Excel) / 8 листов |
| SHEET-LIMIT-TYPED-ERROR | ✅ | SheetReadError с kind → локализованные сообщения (size/bomb/rows/columns/cell/xml) вместо молчаливого зависания вкладки |
| SHEET-READER-NO-FORMULA-EVAL | ✅ | читатели не интерпретируют формулы (cached <v> игнорируется, <f> не исполняется) и не содержат динамического кода |
| SAFE-HREF-LIB | ✅ | safe-href.ts: allow-list схем {http, https, mailto, tel}; схема детектится на копии БЕЗ C0/пробельных символов — «jav\tascript:» контрабанда невозможна (PAT XSS filter bypass) |
| SAFE-HREF-COVERAGE | ✅ | динамические href с данными Grocy/импорта: 4 экспрессий — каждая через isSafeHref либо same-origin-относительную конструкцию /api/grocy/files/… (схема неинъектируема); modules/assets/asset-record.tsx:114 href={href} → isSafeHref pre-guard (href); modules/assets/asset-record.tsx:138 href={grocyFileUrl("userfiles", file.storedNam} → same-origin-relative (вызов/литерал с кодированием сегмента); modules/household/equipment-tab.tsx:61 href={manualUrl} → same-origin-relative (manualUrl: /api/grocy/files/… + кодирование сегмента); modules/master-data/userfield-file-control.tsx:114 href={fileHref ?? "#"} → same-origin-relative (fileHref: /api/grocy/files/… + кодирование сегмента) |
| EXPORT-ALL-FIELDS | ✅ | asset-export.ts: выгружаются ВСЕ поля сущности (титульное — первой колонкой), видимость колонок таблицы не участвует |
| EXPORT-CSV-FORMULA-NEUTRAL | ✅ | CSV-путь: FORMULA_PREFIXES-нейтрализация ведущих = + - @ (таб/CR) — PAT CSV Injection |
| EXPORT-XLSX-INLINE-STRINGS | ✅ | XLSX-путь: inline-строки <is><t> c xmlEscape, элементов <f> нет — Excel не интерпретирует выгрузку как формулы |
| EXPORT-ROUNDTRIP-TESTS | ✅ | asset-export.test.ts: round-trip и hostile-значения verbatim покрыты тестами |
| IMPORT-LINK-SCHEME-GUARD | ✅ | link-поля импорта: isSafeHref на значении и на link внутри JSON-формы — javascript:/data: строка получает ошибку «небезопасная ссылка», не значение |
| IMPORT-ASSIGNMENT-TRUSTED-KEYS | ✅ | ключи присваивания — только field.name из zod-провалидированных определений с сервера: заголовок листа (в т.ч. __proto__/constructor) лишь ВЫБИРАЕТ поле, unmapped — репорт и скип (прото-загрязнение исключено конструктивно) |
| IMPORT-CELL-HYGIENE | ✅ | гигиена ячеек: C0-контроль/суррогаты/NBSP-нормализация чисел до валидации по типу |
| IMPORT-PAT-BATTERY | ✅ | tests/unit/asset-import-security.test.ts: adversarial-батарея PAT (формульные/ XSS/ SSTI пейлоады текстом, hostile-URI, прото-заголовки, невозможные числа/даты, дедуп с C0-чисткой) |
| IMPORT-DIALOG-ONE-SHOT | ✅ | кнопка импорта блокируется после завершения — повторный клик не плодит дубли (VLM-верификация #67) |

## Инвентарь поверхности

**API-роуты (`src/app/**/route.ts`):** src/app/api/connection/route.ts, src/app/api/grocy/[...path]/route.ts

**File input'ы:** 
- src/modules/assets/asset-import-dialog.tsx:222 — type="file"
            accept=".xlsx,.csv"
            className="sr-only"
            aria-label={t("assetImportPick")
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
- src/lib/safe-href.ts:5 — {value}
- src/modules/assets/asset-record.tsx:114 — {href}
- src/modules/assets/asset-record.tsx:132 — {grocyFileUrl("userfiles", file.storedName)}
- src/modules/assets/asset-record.tsx:138 — {grocyFileUrl("userfiles", file.storedName)}
- src/modules/household/equipment-tab.tsx:61 — {manualUrl}
- src/modules/master-data/picture-field.tsx:86 — {previewSrc}
- src/modules/master-data/userfield-file-control.tsx:114 — {fileHref ?? "#"}
- src/modules/master-data/userfield-file-control.tsx:140 — {imageHref}
- src/modules/recipes/recipe-detail.tsx:129 — {grocyPictureUrl("recipepictures", recipe.picture_file_name, 400)}
- src/modules/stock/product-detail.tsx:279 — {grocyPictureUrl("productpictures", p.picture_file_name, 400)}
- src/modules/user/user-avatar.tsx:60 — {pictureUrl}

**localStorage-ключи:** —

**process.env-использование (сервер/клиент):**
- src/app/api/connection/route.ts:118 — DEMO_MODE (server)
- src/app/api/connection/route.ts:223 — DEMO_MODE (server)
- src/app/layout.tsx:26 — PUBLIC_APP_URL (server)
- src/app/page.tsx:15 — PUBLIC_APP_URL (server)
- src/lib/grocy/config.ts:32 — SESSION_SECRET (server)
- src/lib/grocy/config.ts:92 — ALLOW_PRIVATE_GROCY (server)
- src/lib/grocy/config.ts:133 — GROCY_BASE_URL (server)
- src/lib/grocy/config.ts:148 — DEMO_MODE (server)
- src/lib/grocy/config.ts:157 — GROCY_BASE_URL (server)
- src/lib/grocy/config.ts:159 — GROCY_API_KEY (server)
- src/lib/grocy/private-network-guard.ts:149 — ALLOW_PRIVATE_GROCY (server)
- src/modules/settings/settings-view.tsx:298 — NEXT_PUBLIC_APP_VERSION (клиент)
- src/proxy.ts:45 — NODE_ENV (server)

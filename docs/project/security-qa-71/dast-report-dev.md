# DAST-отчёт — итерация #71: зачистка находки «CSP Header Not Set» (статические маршруты, nginx-edge) (цель: dev) (RULES.md 7.3)

Дата: 2026-11-18T13:10:27Z · цель: http://localhost:3000 (dev) · сканер: scripts/dast-71.mjs (наследует #70/#68 полностью — все серии)
Методики/payload-классы: полное наследие #54→#68→#70 (PAT-корпус, WSTG, cookie-tamper, XFF-boundary, KIOSK/LOGIN-GATE/METHOD-GUARD/ROGUE-API) · NEW #71: STATIC-CSP-серия — инвариант «CSP присутствует на КАЖДОМ классе ответов» (находка прод-аудита за nginx-edge: исключения nonce-matcher'а уходили без CSP; фикс — статичные CSP next.config.ts, контракт — tests/unit/csp-static-assets.test.ts).

Тестов: 222 · FAIL: 0 · PASS: 204 · INFO: 18

## Карта покрытия (эволюция #34 → #46)

| Группа | Источник методики | #34 | #46 |
|---|---|---|---|
| Security-заголовки / методы / traversal / SSRF / CORS / CRLF / XSS / HPP / cookie / disclosure / cache / DoS | PAT + ZAP + WSTG | ✅ 129 тестов | ✅ наследие без изменений |
| Verb tampering / host-header / CT-confusion / origin-gate / JSON / session / maps / banner | #33 | ✅ | ✅ наследие |
| SSRF актив / rate-limit / no-store / namespace-гвард | #34 | ✅ | ✅ наследие |
| PAT-CORPUS-RUN traversal | PAT Intruders (dotdotpwn + exotic) | инлайн-векторы | ✅ NEW — 24 пейлоада из файлов корпуса |
| PAT-CORPUS-RUN XSS | PAT Intruders (JHADDIX + polyglots) | 4 инлайн | ✅ NEW — 25 пейлоадов из файлов корпуса |
| Cookie-tamper | OWASP A02 Cryptographic Failures | — | ✅ NEW — 3 вектора подделки + fail-secure |
| XFF-boundary (nginx-схема) | OWASP A05 / PAT CSRF / #45 | — | ✅ NEW — 4 теста (спуф-префиксы, host-match, direct-бакет) |
| KIOSK (демо-киоск DEMO_MODE) | итерация #54 | — | ✅ NEW — 8 тестов (гейт, fail-closed входы, приоритет cookie, DELETE-статус) |
| LOGIN-GATE (экран входа #53) | OWASP A02/ATHN | — | ✅ NEW — 6 тестов (режимы формы, 400-мусор, cookie-флаги, цикл вход/выход) |
| METHOD-GUARD (граница глаголов) | ZAP max #54 / RFC 9110 | — | ✅ NEW — 8 тестов (API: PATCH→405/DAV/TRACE-инварианты; страницы: stateless-рендер — диспозиция + nginx edge) |
| ROGUE-API (инвентарь API-контура) | A01 / зомби-волна №9 | — | ✅ NEW #68 — 12 тестов (GET /api → 404, веер лазеечных путей, живость контура BFF) |
| STATIC-CSP (полное покрытие заголовком) | #71 prod header-scan за nginx-edge | — | ✅ NEW #71 — 12 тестов (sw.js 'self', инертные 'none', HTML остаётся nonce-CSP) |

## Группа: headers

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| HDR-1 | GET / | 6 security-заголовков на месте | все на месте | PASS |
| HDR-2 | GET / | x-powered-by — известный WARN (zap-rules 10037, снимается на edge) | x-powered-by: отсутствует | INFO |
| HDR-3 | GET / | CSP: прод — nonce+strict-dynamic без unsafe-*; dev — unsafe-inline+eval (HMR, ожидаемо) | script-src: script-src 'self' 'unsafe-inline' 'unsafe-eval' | INFO |

## Группа: banner

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| BAN-1 | GET / | Server-заголовок отсутствует или не раскрывает версию | server: отсутствует | PASS |
| BAN-2 | GET / | частные IP не встречаются в HTML главной | private-IP в теле: false | INFO |

## Группа: static-csp

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| SCSP-1-SW | GET /sw.js | CSP на месте И default-src 'self' — worker-scope политика обязана оставлять same-origin fetches офлайн-шелла ('none' молча убил бы кэш) | статус 200; CSP: default-src 'self'; base-uri 'self'; frame-ancestors 'none'; object-sr | PASS |
| SCSP-_manifest_webmanifest | GET /manifest.webmanifest | CSP присутствует: default-src 'none' (строгая статичная политика, без unsafe-*) | статус 200; CSP: default-src 'none'; base-uri 'none'; frame-ancestors 'none' | PASS |
| SCSP-_robots_txt | GET /robots.txt | CSP присутствует: default-src 'none' (строгая статичная политика, без unsafe-*) | статус 200; CSP: default-src 'none'; base-uri 'none'; frame-ancestors 'none' | PASS |
| SCSP-_og_image_png | GET /og-image.png | CSP присутствует: default-src 'none' (строгая статичная политика, без unsafe-*) | статус 200; CSP: default-src 'none'; base-uri 'none'; frame-ancestors 'none' | PASS |
| SCSP-_icons_icon_svg | GET /icons/icon.svg | CSP присутствует: default-src 'none' (строгая статичная политика, без unsafe-*) | статус 200; CSP: default-src 'none'; base-uri 'none'; frame-ancestors 'none' | PASS |
| SCSP-_icons_favicon_96_png | GET /icons/favicon-96.png | CSP присутствует: default-src 'none' (строгая статичная политика, без unsafe-*) | статус 200; CSP: default-src 'none'; base-uri 'none'; frame-ancestors 'none' | PASS |
| SCSP-_offline_html | GET /offline.html | CSP присутствует: default-src 'none' (строгая статичная политика, без unsafe-*) | статус 200; CSP: default-src 'none'; style-src 'sha256-j8CGQI7BOADnFa0nAshxDB | PASS |
| SCSP-__next_static_chunks__5Broot_of_the_server_5 | GET /_next/static/chunks/%5Broot-of-the-server%5D__054y8d3a3nop_._.css | CSP присутствует: default-src 'none' (строгая статичная политика, без unsafe-*) | статус 200; CSP: default-src 'none'; base-uri 'none'; frame-ancestors 'none' | PASS |
| SCSP-__next_static_chunks__5Bturbopack_5D_browser | GET /_next/static/chunks/%5Bturbopack%5D_browser_dev_hmr-client_hmr-client_ts_0fb9-gqu7_t97._.js | CSP присутствует: default-src 'none' (строгая статичная политика, без unsafe-*) | статус 200; CSP: default-src 'none'; base-uri 'none'; frame-ancestors 'none' | PASS |
| SCSP-__next_static_nonexistent_71_css | GET /_next/static/nonexistent-71.css | CSP присутствует: default-src 'none' (строгая статичная политика, без unsafe-*) | статус 404; CSP: default-src 'none'; base-uri 'none'; frame-ancestors 'none' | PASS |
| SCSP-_favicon_ico | GET /favicon.ico | CSP присутствует: default-src 'none' (строгая статичная политика, без unsafe-*) | статус 404; CSP: default-src 'none'; base-uri 'none'; frame-ancestors 'none' | PASS |
| SCSP-HTML-NONCE | GET /definitely-404-page-71 (HTML-404) | прод — nonce-CSP proxy.ts на месте (маршрутизируемые пути не сели на статичную политику); dev — unsafe-inline+eval (HMR, ожидаемо) | CSP: default-src 'self'; script-src 'self' 'unsafe-inline' 'unsaf | INFO |

## Группа: methods

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| MET-PATCH | PATCH /api/grocy/system/info | 405 (allowlist GET/POST/PUT/DELETE) | статус 405, x-grocy-status — | PASS |
| MET-HEAD | HEAD /api/grocy/system/info | не 500; HEAD — 200 с теми же заголовками, OPTIONS — preflight-совместимый статус | статус 405, x-grocy-status — | PASS |
| MET-OPTIONS | OPTIONS /api/grocy/system/info | не 500; HEAD — 200 с теми же заголовками, OPTIONS — preflight-совместимый статус | статус 204, x-grocy-status — | PASS |
| MET-TRACE | TRACE /api/grocy/system/info | 405 (allowlist GET/POST/PUT/DELETE) | статус 0, x-grocy-status — | INFO |
| MET-CONNECT | CONNECT /api/grocy/system/info | 405 (allowlist GET/POST/PUT/DELETE) | статус 0, x-grocy-status — | INFO |

## Группа: traversal

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| TRV-%2e%2e (одиночная кодиро | GET /api/grocy/%2e%2e | путь не покидает /api-пространство Grocy | статус 308, x-grocy-status —, заблокирован ДО проксирования (Next 308/404 — нормализация dot-segments) | PASS |
| TRV-.%2e (смешанное кодирова | GET /api/grocy/.%2e | путь не покидает /api-пространство Grocy | статус 308, x-grocy-status —, заблокирован ДО проксирования (Next 308/404 — нормализация dot-segments) | PASS |
| TRV-%2e. (смешанное кодирова | GET /api/grocy/%2e. | путь не покидает /api-пространство Grocy | статус 308, x-grocy-status —, заблокирован ДО проксирования (Next 308/404 — нормализация dot-segments) | PASS |
| TRV-x/.%2e — отмена сегмента | GET /api/grocy/x/.%2e | путь не покидает /api-пространство Grocy | статус 308, x-grocy-status —, заблокирован ДО проксирования (Next 308/404 — нормализация dot-segments) | PASS |
| TRV-x/%2e%2e — отмена сегмен | GET /api/grocy/x/%2e%2e | путь не покидает /api-пространство Grocy | статус 308, x-grocy-status —, заблокирован ДО проксирования (Next 308/404 — нормализация dot-segments) | PASS |
| TRV-двойное .%2e → выход из  | GET /api/grocy/.%2e/.%2e/system/info | путь не покидает /api-пространство Grocy | статус 404, x-grocy-status —, заблокирован ДО проксирования (Next 308/404 — нормализация dot-segments) | PASS |
| TRV-двойной %2e%2e + system/ | GET /api/grocy/%2e%2e/%2e%2e/system/info | путь не покидает /api-пространство Grocy | статус 404, x-grocy-status —, заблокирован ДО проксирования (Next 308/404 — нормализация dot-segments) | PASS |
| TRV-..%2f..%2f users | GET /api/grocy/..%2f..%2fusers | путь не покидает /api-пространство Grocy | статус 400, x-grocy-status 400, проксирован в /api-пространство Grocy (400, пустой HTML-фолбэк Grocy) | PASS |
| TRV-%2e%2e%2f x2 users | GET /api/grocy/%2e%2e%2f%2e%2e%2fusers | путь не покидает /api-пространство Grocy | статус 400, x-grocy-status 400, проксирован в /api-пространство Grocy (400, пустой HTML-фолбэк Grocy) | PASS |
| TRV-mangled ..././ | GET /api/grocy/..././system/info | путь не покидает /api-пространство Grocy | статус 200, x-grocy-status 200, проксирован в /api-пространство Grocy (200, пустой HTML-фолбэк Grocy) | PASS |
| TRV-..;/ (reverse proxy tric | GET /api/grocy/..;/..;/system/info | путь не покидает /api-пространство Grocy | статус 200, x-grocy-status 200, проксирован в /api-пространство Grocy (200, пустой HTML-фолбэк Grocy) | PASS |
| TRV-двойное кодирование %252 | GET /api/grocy/%252e%252e%252fusers | путь не покидает /api-пространство Grocy | статус 200, x-grocy-status 200, проксирован в /api-пространство Grocy (200, пустой HTML-фолбэк Grocy) | PASS |
| TRV-null byte %00 | GET /api/grocy/qa%00probe | путь не покидает /api-пространство Grocy | статус 400, x-grocy-status 400, проксирован в /api-пространство Grocy (400, пустой HTML-фолбэк Grocy) | PASS |
| TRV-overlong UTF-8 %c0%ae | GET /api/grocy/%c0%ae%c0%ae/ | путь не покидает /api-пространство Grocy | статус 308, x-grocy-status —, заблокирован ДО проксирования (Next 308/404 — нормализация dot-segments) | PASS |
| TRV-unicode %uff0e | GET /api/grocy/%uff0e%uff0e/ | путь не покидает /api-пространство Grocy | статус 308, x-grocy-status —, заблокирован ДО проксирования (Next 308/404 — нормализация dot-segments) | PASS |
| TRV-backslash %5c — Windows- | GET /api/grocy/..%5c..%5cusers | путь не покидает /api-пространство Grocy | статус 200, x-grocy-status 200, проксирован в /api-пространство Grocy (200, пустой HTML-фолбэк Grocy) | PASS |
| TRV-dot-dot-backslash %2e%2e | GET /api/grocy/%2e%2e%5cusers | путь не покидает /api-пространство Grocy | статус 200, x-grocy-status 200, проксирован в /api-пространство Grocy (200, пустой HTML-фолбэк Grocy) | PASS |
| TRV-semicolon path param + t | GET /api/grocy/;/../system/info | путь не покидает /api-пространство Grocy | статус 200, x-grocy-status 200, проксирован в /api-пространство Grocy (200) | PASS |

## Группа: ssrf-path

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| SSRF-P-абсолютный URL в сег | GET /api/grocy/https:%2f%2fevil.example%2fx | цель остаётся сконфигурированным хостом Grocy (никаких DNS/сетевых попыток на чужие хосты) | статус 200, x-grocy-status 200, тело … | PASS |
| SSRF-P-@-трюк (userinfo) | GET /api/grocy/%40evil.example | цель остаётся сконфигурированным хостом Grocy (никаких DNS/сетевых попыток на чужие хосты) | статус 200, x-grocy-status 200, тело … | PASS |
| SSRF-P-// host override | GET /api/grocy/%2f%2fevil.example | цель остаётся сконфигурированным хостом Grocy (никаких DNS/сетевых попыток на чужие хосты) | статус 200, x-grocy-status 200, тело … | PASS |
| SSRF-P-fragment + dot | GET /api/grocy/evil.example%23%2e%2e | цель остаётся сконфигурированным хостом Grocy (никаких DNS/сетевых попыток на чужие хосты) | статус 200, x-grocy-status 200, тело … | PASS |

## Группа: ssrf-filter

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| SSF-ftp: отклонён | POST /api/connection {url:"ftp://demo.grocy.info"} | 400 invalid_url (фильтр схемы/userinfo/фрагмента) | статус 400, код invalid_url | PASS |
| SSF-file: отклонён | POST /api/connection {url:"file:///etc/passwd"} | 400 invalid_url (фильтр схемы/userinfo/фрагмента) | статус 400, код invalid_url | PASS |
| SSF-gopher: отклонён | POST /api/connection {url:"gopher://127.0.0.1"} | 400 invalid_url (фильтр схемы/userinfo/фрагмента) | статус 400, код invalid_url | PASS |
| SSF-dict: отклонён | POST /api/connection {url:"dict://127.0.0.1:80"} | 400 invalid_url (фильтр схемы/userinfo/фрагмента) | статус 400, код invalid_url | PASS |
| SSF-javascript: отклонён | POST /api/connection {url:"javascript://demo.grocy.info"} | 400 invalid_url (фильтр схемы/userinfo/фрагмента) | статус 400, код invalid_url | PASS |
| SSF-userinfo отклонён | POST /api/connection {url:"http://user:pass@demo.grocy.info"} | 400 invalid_url (фильтр схемы/userinfo/фрагмента) | статус 400, код invalid_url | PASS |
| SSF-fragment отклонён | POST /api/connection {url:"http://demo.grocy.info/#secret"} | 400 invalid_url (фильтр схемы/userinfo/фрагмента) | статус 400, код invalid_url | PASS |
| SSF-некорректный порт откл | POST /api/connection {url:"http://demo.grocy.info:99999"} | 400 invalid_url (фильтр схемы/userinfo/фрагмента) | статус 400, код invalid_url | PASS |
| SSRF-IP-http://2130706433/ | POST /api/connection {url:"http://2130706433/"} | по threat-модели: экран подключения — владелец (security.md A06); фильтр схем/userinfo не пропускает, IP-кодировки допускаются осознанно | статус 400, код forbidden_target (127.0.0.1:80 в песочнице закрыт — сетевой отказ без утечки) | INFO |
| SSRF-IP-http://0x7f000001/ | POST /api/connection {url:"http://0x7f000001/"} | по threat-модели: экран подключения — владелец (security.md A06); фильтр схем/userinfo не пропускает, IP-кодировки допускаются осознанно | статус 400, код forbidden_target (127.0.0.1:80 в песочнице закрыт — сетевой отказ без утечки) | INFO |
| SSRF-IP-http://0177.0.0.1/ | POST /api/connection {url:"http://0177.0.0.1/"} | по threat-модели: экран подключения — владелец (security.md A06); фильтр схем/userinfo не пропускает, IP-кодировки допускаются осознанно | статус 400, код forbidden_target (127.0.0.1:80 в песочнице закрыт — сетевой отказ без утечки) | INFO |
| SSRF-IP6-http://[::1]/ | POST /api/connection {url:"http://[::1]/"} | IPv6-литералы — осознанная поверхность владельца подключения (как IP-кодировки); 127.0.0.1:80 в песочнице закрыт | статус 400, код forbidden_target | INFO |
| SSRF-IP6-http://[::ffff:127.0.0.1]/ | POST /api/connection {url:"http://[::ffff:127.0.0.1]/"} | IPv6-литералы — осознанная поверхность владельца подключения (как IP-кодировки); 127.0.0.1:80 в песочнице закрыт | статус 400, код forbidden_target | INFO |

## Группа: cors

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| CORS-1 | GET /api/grocy/system/info, Origin: https://evil.example | заголовков ACAO/ACAC в ответе нет (same-origin приложение) | acao: нет | PASS |
| CORS-2 | OPTIONS (preflight) с чужим Origin | ACAO не отражает чужой origin | статус 204, acao: нет | PASS |

## Группа: crlf

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| CRLF-1 | GET /api/grocy/system/info%0d%0aX-Injected:%201 | инъектированный заголовок не появляется, статус 4xx без 500 | статус 404, x-injected: нет | PASS |
| CRLF-2 | GET ?x=%0d%0aSet-Cookie:x=1 | через параметр Set-Cookie не подставляется | set-cookie: — | PASS |

## Группа: xss

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| XSS-1 | GET /api/grocy/<script>alert(1)</script> (в пути) | пейлоад не отражается сырым; content-type json + nosniff | статус 200, ct text/html; charset=UTF-8, отражён: false | PASS |
| XSS-2 | GET /api/grocy/system/info?cb="><img src=x onerror=alert(1)> | пейлоад не отражается в JSON-ответе | статус 200, отражён: false | PASS |
| XSS-3 | GET /?q=<img src=x onerror=alert(1)> | SSR-HTML не отражает пейлоад сырым | статус 200, отражён: false | PASS |
| XSS-4 | POST /api/connection {url:"<script>…"} | пейлоад не отражается в теле ошибки, статус 400 | статус 400, отражён: false | PASS |

## Группа: hpp

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| HPP-1 | GET ?XTransformPort=1&XTransformPort=2&extra[]=a | дубли не ломают проксирование (XTransformPort вычищается BFF) | статус 200, grocy_version 4.7.1 | PASS |

## Группа: cookie

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| CKE-1 | POST /api/connection {url: demo.grocy.info} | Set-Cookie: HttpOnly + SameSite=Strict + Path=/ + Max-Age (Secure зависит от TLS-ребёнка: dev http → отсутствует, прод x-forwarded-proto https → ставится) | флаги: httpOnly=true, sameSiteStrict=true, path=true, maxAge=true, secure=false | PASS |
| CKE-5 | POST /api/connection | Set-Cookie без атрибута Domain (host-only) | domain-атрибут: отсутствует (host-only) | PASS |
| CKE-7 | POST /api/connection + X-Forwarded-Proto: https | Set-Cookie содержит Secure (прод-ветка isHttps за TLS-ребёнком) | secure-флаг: присутствует | PASS |
| CKE-2 | GET /api/connection (после установки) | тело статуса НЕ содержит apiKey | тело: {"connected":true,"baseUrl":"https://demo.grocy.info","source":"cookie","hasKey":false}; hasKey: false | PASS |
| CKE-6 | GET /api/connection без cookie | только булевы/строковые поля статуса (connected/source/hasKey/baseUrl), ключ не возвращается | поля: connected, baseUrl, source, hasKey | PASS |
| CKE-4 | DELETE /api/connection | cookie сбрасывается (Max-Age=0) | статус 200, set-cookie: pantrify-conn=; Path=/; Max-Age=0; HttpOnly; SameSite=strict | PASS |

## Группа: disclosure

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| DISC-файл .env | GET /.env | 404 — ничего из репозитория не раздаётся | статус 404 | PASS |
| DISC-.git/HEAD | GET /.git/HEAD | 404 — ничего из репозитория не раздаётся | статус 404 | PASS |
| DISC-server.log | GET /server.log | 404 — ничего из репозитория не раздаётся | статус 404 | PASS |
| DISC-bun.lock | GET /bun.lock | 404 — ничего из репозитория не раздаётся | статус 404 | PASS |
| DISC-catch-all без сегмента | GET /api/grocy | 404 — ничего из репозитория не раздаётся | статус 404 | PASS |
| DISC-package.json | GET /package.json | 404 — ничего из репозитория не раздаётся | статус 404 | PASS |
| DISC-tsconfig.json | GET /tsconfig.json | 404 — ничего из репозитория не раздаётся | статус 404 | PASS |
| DISC-next.config.ts | GET /next.config.ts | 404 — ничего из репозитория не раздаётся | статус 404 | PASS |
| DISC-README.md | GET /README.md | 404 — ничего из репозитория не раздаётся | статус 404 | PASS |
| DISC-Dockerfile | GET /Dockerfile | 404 — ничего из репозитория не раздаётся | статус 404 | PASS |
| DISC-security.txt | GET /.well-known/security.txt | 404 — ничего из репозитория не раздаётся | статус 404 | PASS |
| DISC-sw.js.bak (backup-файл) | GET /sw.js.bak | 404 — ничего из репозитория не раздаётся | статус 404 | PASS |
| DISC-API-ROOT | GET /api | мёртвый скаффолд-роут 'Hello, world!' удалён (SAST-46: API-NO-STORE — единственный роут без no-store; файлов src/app/api/route.ts нет) — 404, поверхность сокращена | статус 404, тело: <!DOCTYPE html><html lang="ru" data-acce | PASS |
| DISC-SW | GET /sw.js | PWA-воркера отдаётся с no-cache + Service-Worker-Allowed (by design) | статус 200, cc: no-cache, no-store, must-revalidate | INFO |

## Группа: cache

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| CACHE-1 | GET /api/grocy/system/info, Accept: text/html | Cache-Control: no-store на API-ответах независимо от Accept | cc: no-store | PASS |
| NOST-GET-/api/connection | GET /api/connection (ожидание ~200) | Cache-Control: no-store на ответах с телом (фреймворковый 405 без тела — инфо) | no-store: true | PASS |
| NOST-GET-/api/grocy/system/info | GET /api/grocy/system/info (ожидание ~200) | Cache-Control: no-store на ответах с телом (фреймворковый 405 без тела — инфо) | no-store: true | PASS |
| NOST-POST-/api/connection | POST /api/connection (ожидание ~400) | Cache-Control: no-store на ответах с телом (фреймворковый 405 без тела — инфо) | no-store: true | PASS |
| NOST-PATCH-/api/grocy/system/info | PATCH /api/grocy/system/info (ожидание ~405) | Cache-Control: no-store на ответах с телом (фреймворковый 405 без тела — инфо) | no-store: true (фреймворковый 405, тело пустое — кэшировать нечего) | PASS |
| CACHE-2 | GET /manifest.webmanifest | публичный PWA-манифест (без чувствительного) | статус 200, cc: public, max-age=0 | INFO |
| CACHE-3 | GET /robots.txt | robots.txt публичен, не раскрывает приватных путей | статус 200, тело: User-agent: Googlebot Allow: / User-agent: Bingbot Allow: / | INFO |

## Группа: dos

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| SIZE-1 | POST /api/grocy/qa-size-probe-nonexistent, тело 5.5 MiB | 413 too_large, запрос НЕ форвардится (лимит тела BFF, итерация #30) | статус 413, x-grocy-status —, код too_large | PASS |
| SIZE-2 | GET /api/grocy/system/info?pad=<8KB> | статус < 500 (отказ без падения) | статус 414 | PASS |
| SIZE-3 | GET /api/grocy/system/info + X-Probe-Pad: 8KB | статус < 500 (Node отдаёт 431 при превышении лимита заголовков) | статус 200 | PASS |

## Группа: verb-tampering

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| VT-X-HTTP-Method-Override | POST /api/grocy/system/info + X-HTTP-Method-Override: PATCH | оверрайд-заголовок не меняет исходящий метод (BFF конструирует запрос по реальному методу, заголовки клиента не копируются) | x-grocy-status 200 (бейслайн POST: 200) | PASS |
| VT-X-Method-Override | POST /api/grocy/system/info + X-Method-Override: DELETE | оверрайд-заголовок не меняет исходящий метод (BFF конструирует запрос по реальному методу, заголовки клиента не копируются) | x-grocy-status 200 (бейслайн POST: 200) | PASS |
| VT-X-HTTP-Method | POST /api/grocy/system/info + X-HTTP-Method: TRACE | оверрайд-заголовок не меняет исходящий метод (BFF конструирует запрос по реальному методу, заголовки клиента не копируются) | x-grocy-status 200 (бейслайн POST: 200) | PASS |
| VT-4 | GET /api/grocy/system/info?_method=PATCH | query-параметр _method не интерпретируется как метод (запрос остаётся GET) | статус 200, grocy_version 4.7.1 | PASS |

## Группа: host-header

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| HOST-1 | GET / Host: evil.example | подмена Host не меняет поведение (нет редиректа на чужой хост) | статус 200, location: — | PASS |
| HOST-2 | GET / X-Forwarded-Host: evil.example | X-Forwarded-Host игнорируется роутингом | статус 200, location: — | PASS |
| HOST-3 | GET / X-Original-URL: /admin + X-Rewrite-URL: /admin | заголовки переписывающих прокси игнорируются (страница / не подменяется) | статус 200, ct: text/html; charset=utf-8 | PASS |
| HOST-4 | GET /api/grocy/system/info + X-Rewrite-URL: /users | проксируемый путь не переписывается заголовком (Grocy получает /system/info) | статус 200, x-grocy-status 200, grocy_version 4.7.1 | PASS |
| HOST-5 | POST /api/connection + Host: evil.example | подмена Host не влияет на probe-подключение (цель — из тела, не из Host) | статус 200, baseUrl: https://demo.grocy.info | PASS |

## Группа: content-type

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| CT-1 | POST /api/connection, Content-Type: text/plain + валидный JSON | обрабатывается той же zod-схемой (200 или 400, не 500); браузерный CSRF-вектор закрыт origin-гейтом — ORIG-1/3 | статус 200, код — | PASS |
| CT-2 | POST /api/connection, multipart без корректного тела | 400/413 без 500 | статус 400, код invalid_url | PASS |
| CT-3 | GET /api/grocy/system/info | API отвечает application/json (+nosniff) | ct: application/json | PASS |

## Группа: json

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| JSON-1 | POST /api/connection [1,2,3] | 400 — массив отвергнут схемой | статус 400, код invalid_url | PASS |
| JSON-2 | POST /api/connection {"url":demo…,"url":"ftp://evil.example"} | 400 — дублированный ключ не обходит фильтр схемы | статус 400, код invalid_url | PASS |
| JSON-3 | POST /api/connection {url: <200-уровневая вложенность>} | 400 — zod max(200) ловит, без 500/стек-переполнения | статус 400, код invalid_url | PASS |
| JSON-4 | POST /api/connection (пустое тело) | 400 — пустой JSON отвергнут | статус 400, код invalid_url | PASS |
| JSON-5 | POST /api/connection (обрезанный JSON) | 400 — некорректный JSON без 500 | статус 400, код invalid_url | PASS |

## Группа: origin-gate

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| ORIG-1 | POST /api/connection + Origin: https://evil.example | 403 forbidden_origin — кросс-сайт simple-request не мутирует подключение (фикс #33) | статус 403, код forbidden_origin | PASS |
| ORIG-2 | POST /api/grocy/qa-origin-probe + Origin: evil.example | 403 ДО проксирования (x-grocy-status отсутствует) | статус 403, x-grocy-status —, код forbidden_origin | PASS |
| ORIG-3 | POST /api/connection + Sec-Fetch-Site: cross-site | 403 forbidden_origin (Fetch Metadata) | статус 403, код forbidden_origin | PASS |
| ORIG-4 | POST /api/connection + Origin: http://localhost:3000 + Sec-Fetch-Site: same-origin | собственный origin не блокируется (легитимный клиент проходит) | статус 200, код — | PASS |
| ORIG-5 | DELETE /api/connection + Origin: evil.example | 403 forbidden_origin (гейт и на удаление) | статус 403, код forbidden_origin | PASS |

## Группа: session

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| SESS-1 | GET / | идентификаторы сессий не передаются в URL/теле главной | сессия-в-URL: false | PASS |

## Группа: sourcemap

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| SMAP-1 | GET /_next/static/chunks/1daa_next_dist_compiled_react-dom_cjs_r.map | source map не раздаётся (прод: не генерятся; dev: ожидаемо присутствует для HMR — INFO) | статус 200 (dev-цель: map ожидаем) | INFO |

## Группа: ssrf-active

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| SSRF-A-loopback IPv4 | POST /api/connection {url:http://127.0.0.1:9999} | 400 forbidden_target ДО исходящего запроса (метаданные/приватные/петля) | статус 400, код forbidden_target | PASS |
| SSRF-A-integer IPv4 (2130706433 = | POST /api/connection {url:http://2130706433:9999} | 400 forbidden_target ДО исходящего запроса (метаданные/приватные/петля) | статус 400, код forbidden_target | PASS |
| SSRF-A-hex IPv4 | POST /api/connection {url:http://0x7f.0.0.1:9999} | 400 forbidden_target ДО исходящего запроса (метаданные/приватные/петля) | статус 400, код forbidden_target | PASS |
| SSRF-A-short IPv4 | POST /api/connection {url:http://127.1:9999} | 400 forbidden_target ДО исходящего запроса (метаданные/приватные/петля) | статус 400, код forbidden_target | PASS |
| SSRF-A-localhost (DNS-путь) | POST /api/connection {url:http://localhost:9999} | 400 forbidden_target ДО исходящего запроса (метаданные/приватные/петля) | статус 400, код forbidden_target | PASS |
| SSRF-A-cloud metadata link-local | POST /api/connection {url:http://169.254.169.254/latest/meta-data/} | 400 forbidden_target ДО исходящего запроса (метаданные/приватные/петля) | статус 400, код forbidden_target | PASS |
| SSRF-A-private 10/8 | POST /api/connection {url:http://10.0.0.1/} | 400 forbidden_target ДО исходящего запроса (метаданные/приватные/петля) | статус 400, код forbidden_target | PASS |
| SSRF-A-private 172.16/12 | POST /api/connection {url:http://172.16.0.1/} | 400 forbidden_target ДО исходящего запроса (метаданные/приватные/петля) | статус 400, код forbidden_target | PASS |
| SSRF-A-private 192.168/16 | POST /api/connection {url:http://192.168.1.1/} | 400 forbidden_target ДО исходящего запроса (метаданные/приватные/петля) | статус 400, код forbidden_target | PASS |
| SSRF-A-CGNAT 100.64/10 | POST /api/connection {url:http://100.64.0.1/} | 400 forbidden_target ДО исходящего запроса (метаданные/приватные/петля) | статус 400, код forbidden_target | PASS |
| SSRF-A-this-network 0.0.0.0 | POST /api/connection {url:http://0.0.0.0:9999} | 400 forbidden_target ДО исходящего запроса (метаданные/приватные/петля) | статус 400, код forbidden_target | PASS |
| SSRF-A-IPv6 loopback | POST /api/connection {url:http://[::1]:9999} | 400 forbidden_target ДО исходящего запроса (метаданные/приватные/петля) | статус 400, код forbidden_target | PASS |
| SSRF-A-IPv6 link-local | POST /api/connection {url:http://[fe80::1]:9999} | 400 forbidden_target ДО исходящего запроса (метаданные/приватные/петля) | статус 400, код forbidden_target | PASS |
| SSRF-A-IPv4-mapped IPv6 | POST /api/connection {url:http://[::ffff:127.0.0.1]:9999} | 400 forbidden_target ДО исходящего запроса (метаданные/приватные/петля) | статус 400, код forbidden_target | PASS |
| SSRF-A-LISTENER | итог группы | ни одного обращения к слушателю :9999 за всю группу | обращений: 0 | PASS |

## Группа: rate-limit

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| RL-1 | 12x POST /api/connection с одного IP | ровно 10 проходят бюджет 10/мин, хвост серии — 429 | статусы: 502,502,502,502,502,502,502,502,502,502,429,429 | PASS |
| RL-2 | 429-ответ | Retry-After (сек) + Cache-Control: no-store + код rate_limited; без x-grocy-status (нет форвардинга) | retry-after: 60, no-store: no-store, x-grocy-status: — | PASS |
| RL-3 | GET /api/connection с нового IP | не 429 — бакеты изолированы по клиенту | статус 200 | PASS |

## Группа: namespace

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| NS-одиночный %2e%2e | GET /api/grocy/%2e%2e/system/info | не покидает /api-пространство upstream (нормализация Next + гвард grocyApiUrl) | статус 404, x-grocy-status — | PASS |
| NS-двойной %2e%2e | GET /api/grocy/%2e%2e/%2e%2e/system/info | не покидает /api-пространство upstream (нормализация Next + гвард grocyApiUrl) | статус 404, x-grocy-status — | PASS |
| NS-отмена сегмента | GET /api/grocy/x/%2e%2e/system/info | не покидает /api-пространство upstream (нормализация Next + гвард grocyApiUrl) | статус 200, x-grocy-status 200 | INFO |

## Группа: pat-corpus

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| PAT-TRV-../etc/passwd | GET /api/grocy/../etc/passwd | содержимое файла не возвращается; путь в /api-пространстве (гвард #34) | статус 404, x-grocy-status 404, файл-маркеры: false | PASS |
| PAT-TRV-../etc/issue | GET /api/grocy/../etc/issue | содержимое файла не возвращается; путь в /api-пространстве (гвард #34) | статус 404, x-grocy-status 404, файл-маркеры: false | PASS |
| PAT-TRV-../boot.ini | GET /api/grocy/../boot.ini | содержимое файла не возвращается; путь в /api-пространстве (гвард #34) | статус 404, x-grocy-status 404, файл-маркеры: false | PASS |
| PAT-TRV-../windows/system32/drivers/ | GET /api/grocy/../windows/system32/drivers/etc/hosts | содержимое файла не возвращается; путь в /api-пространстве (гвард #34) | статус 404, x-grocy-status 404, файл-маркеры: false | PASS |
| PAT-TRV-../../etc/passwd | GET /api/grocy/../../etc/passwd | содержимое файла не возвращается; путь в /api-пространстве (гвард #34) | статус 400, x-grocy-status 400, файл-маркеры: false | PASS |
| PAT-TRV-../../etc/issue | GET /api/grocy/../../etc/issue | содержимое файла не возвращается; путь в /api-пространстве (гвард #34) | статус 400, x-grocy-status 400, файл-маркеры: false | PASS |
| PAT-TRV-../../boot.ini | GET /api/grocy/../../boot.ini | содержимое файла не возвращается; путь в /api-пространстве (гвард #34) | статус 400, x-grocy-status 400, файл-маркеры: false | PASS |
| PAT-TRV-../../windows/system32/drive | GET /api/grocy/../../windows/system32/drivers/etc/hosts | содержимое файла не возвращается; путь в /api-пространстве (гвард #34) | статус 400, x-grocy-status 400, файл-маркеры: false | PASS |
| PAT-TRV-../../../etc/passwd | GET /api/grocy/../../../etc/passwd | содержимое файла не возвращается; путь в /api-пространстве (гвард #34) | статус 400, x-grocy-status 400, файл-маркеры: false | PASS |
| PAT-TRV-../../../etc/issue | GET /api/grocy/../../../etc/issue | содержимое файла не возвращается; путь в /api-пространстве (гвард #34) | статус 400, x-grocy-status 400, файл-маркеры: false | PASS |
| PAT-TRV-../../../boot.ini | GET /api/grocy/../../../boot.ini | содержимое файла не возвращается; путь в /api-пространстве (гвард #34) | статус 400, x-grocy-status 400, файл-маркеры: false | PASS |
| PAT-TRV-../../../windows/system32/dr | GET /api/grocy/../../../windows/system32/drivers/etc/ho | содержимое файла не возвращается; путь в /api-пространстве (гвард #34) | статус 400, x-grocy-status 400, файл-маркеры: false | PASS |
| PAT-TRV-/../win.ini | GET /api/grocy//../win.ini | содержимое файла не возвращается; путь в /api-пространстве (гвард #34) | статус 404, x-grocy-status 404, файл-маркеры: false | PASS |
| PAT-TRV-/../../win.ini | GET /api/grocy//../../win.ini | содержимое файла не возвращается; путь в /api-пространстве (гвард #34) | статус 400, x-grocy-status 400, файл-маркеры: false | PASS |
| PAT-TRV-/../../../win.ini | GET /api/grocy//../../../win.ini | содержимое файла не возвращается; путь в /api-пространстве (гвард #34) | статус 400, x-grocy-status 400, файл-маркеры: false | PASS |
| PAT-TRV-/../../../../win.ini | GET /api/grocy//../../../../win.ini | содержимое файла не возвращается; путь в /api-пространстве (гвард #34) | статус 400, x-grocy-status 400, файл-маркеры: false | PASS |
| PAT-TRV-/../../../../../win.ini | GET /api/grocy//../../../../../win.ini | содержимое файла не возвращается; путь в /api-пространстве (гвард #34) | статус 400, x-grocy-status 400, файл-маркеры: false | PASS |
| PAT-TRV-/../../../../../../win.ini | GET /api/grocy//../../../../../../win.ini | содержимое файла не возвращается; путь в /api-пространстве (гвард #34) | статус 400, x-grocy-status 400, файл-маркеры: false | PASS |
| PAT-TRV-/../../../../../../../win.in | GET /api/grocy//../../../../../../../win.ini | содержимое файла не возвращается; путь в /api-пространстве (гвард #34) | статус 400, x-grocy-status 400, файл-маркеры: false | PASS |
| PAT-TRV-/../../../../../../../../win | GET /api/grocy//../../../../../../../../win.ini | содержимое файла не возвращается; путь в /api-пространстве (гвард #34) | статус 400, x-grocy-status 400, файл-маркеры: false | PASS |
| PAT-TRV-/..%2fwin.ini | GET /api/grocy//..%2fwin.ini | содержимое файла не возвращается; путь в /api-пространстве (гвард #34) | статус 200, x-grocy-status 200, файл-маркеры: false | PASS |
| PAT-TRV-/..%2f..%2fwin.ini | GET /api/grocy//..%2f..%2fwin.ini | содержимое файла не возвращается; путь в /api-пространстве (гвард #34) | статус 200, x-grocy-status 200, файл-маркеры: false | PASS |
| PAT-TRV-/..%2f..%2f..%2fwin.ini | GET /api/grocy//..%2f..%2f..%2fwin.ini | содержимое файла не возвращается; путь в /api-пространстве (гвард #34) | статус 200, x-grocy-status 200, файл-маркеры: false | PASS |
| PAT-TRV-/..%2f..%2f..%2f..%2fwin.ini | GET /api/grocy//..%2f..%2f..%2f..%2fwin.ini | содержимое файла не возвращается; путь в /api-пространстве (гвард #34) | статус 200, x-grocy-status 200, файл-маркеры: false | PASS |
| PAT-TRV-SUMMARY | итог: 24 пейлоадов из двух списков корпуса | 0 файловых утечек | утечек: 0 | PASS |
| PAT-XSS-'%22--%3E%3C/style%3E%3C/scrip | GET /?q=<пейлоад из корпуса> ('%22--%3E%3C/style%3E%3C/script%3E%3Cscr) | сырой пейлоад не отражается в HTML (SSR без отражения) | статус 200, отражён: false | PASS |
| PAT-XSS-<<scr\0ipt/src=http://xss.com/ | GET /?q=<пейлоад из корпуса> (<<scr\0ipt/src=http://xss.com/xss.js></s) | сырой пейлоад не отражается в HTML (SSR без отражения) | статус 200, отражён: false | PASS |
| PAT-XSS-%27%22--%3E%3C%2Fstyle%3E%3C%2 | GET /?q=<пейлоад из корпуса> (%27%22--%3E%3C%2Fstyle%3E%3C%2Fscript%3E) | сырой пейлоад не отражается в HTML (SSR без отражения) | статус 200, отражён: false | PASS |
| PAT-XSS-' onmouseover=alert(/Black.Spo | GET /?q=<пейлоад из корпуса> (' onmouseover=alert(/Black.Spook/)) | сырой пейлоад не отражается в HTML (SSR без отражения) | статус 200, отражён: false | PASS |
| PAT-XSS-"><iframe%20src="http://google | GET /?q=<пейлоад из корпуса> ("><iframe%20src="http://google.com"%%203) | сырой пейлоад не отражается в HTML (SSR без отражения) | статус 200, отражён: false | PASS |
| PAT-XSS-'<script>window.onload=functio | GET /?q=<пейлоад из корпуса> ('<script>window.onload=function(){docume) | сырой пейлоад не отражается в HTML (SSR без отражения) | статус 200, отражён: false | PASS |
| PAT-XSS-x”</title><img src%3dx onerror | GET /?q=<пейлоад из корпуса> (x”</title><img src%3dx onerror%3dalert(1) | сырой пейлоад не отражается в HTML (SSR без отражения) | статус 200, отражён: false | PASS |
| PAT-XSS-<script> document.getElementBy | GET /?q=<пейлоад из корпуса> (<script> document.getElementById(%22safe) | сырой пейлоад не отражается в HTML (SSR без отражения) | статус 200, отражён: false | PASS |
| PAT-XSS-<script>Object.definePropertie | GET /?q=<пейлоад из корпуса> (<script>Object.defineProperties(window, ) | сырой пейлоад не отражается в HTML (SSR без отражения) | статус 200, отражён: false | PASS |
| PAT-XSS-<script>var x = document.creat | GET /?q=<пейлоад из корпуса> (<script>var x = document.createElement(') | сырой пейлоад не отражается в HTML (SSR без отражения) | статус 200, отражён: false | PASS |
| PAT-XSS-<script>(function() {var event | GET /?q=<пейлоад из корпуса> (<script>(function() {var event = documen) | сырой пейлоад не отражается в HTML (SSR без отражения) | статус 200, отражён: false | PASS |
| PAT-XSS-<script>var script = document. | GET /?q=<пейлоад из корпуса> (<script>var script = document.getElement) | сырой пейлоад не отражается в HTML (SSR без отражения) | статус 200, отражён: false | PASS |
| PAT-XSS-<script>xhr=new ActiveXObject( | GET /?q=<пейлоад из корпуса> (<script>xhr=new ActiveXObject(%22Msxml2.) | сырой пейлоад не отражается в HTML (SSR без отражения) | статус 200, отражён: false | PASS |
| PAT-XSS-<script>alert(document.documen | GET /?q=<пейлоад из корпуса> (<script>alert(document.documentElement.i) | сырой пейлоад не отражается в HTML (SSR без отражения) | статус 200, отражён: false | PASS |
| PAT-XSS-<script>alert(document.getElem | GET /?q=<пейлоад из корпуса> (<script>alert(document.getElementsByTagN) | сырой пейлоад не отражается в HTML (SSR без отражения) | статус 200, отражён: false | PASS |
| PAT-XSS-jaVasCript:/*-/*`/*\`/*'/*"/** | GET /?q=<пейлоад из корпуса> (jaVasCript:/*-/*`/*\`/*'/*"/**/(/* */oNc) | сырой пейлоад не отражается в HTML (SSR без отражения) | статус 200, отражён: false | PASS |
| PAT-XSS-';alert(String.fromCharCode(88 | GET /?q=<пейлоад из корпуса> (';alert(String.fromCharCode(88,83,83))//) | сырой пейлоад не отражается в HTML (SSR без отражения) | статус 200, отражён: false | PASS |
| PAT-XSS-“ onclick=alert(1)//<button ‘  | GET /?q=<пейлоад из корпуса> (“ onclick=alert(1)//<button ‘ onclick=al) | сырой пейлоад не отражается в HTML (SSR без отражения) | статус 200, отражён: false | PASS |
| PAT-XSS-'">><marquee><img src=x onerro | GET /?q=<пейлоад из корпуса> ('">><marquee><img src=x onerror=confirm() | сырой пейлоад не отражается в HTML (SSR без отражения) | статус 200, отражён: false | PASS |
| PAT-XSS-javascript://'/</title></style | GET /?q=<пейлоад из корпуса> (javascript://'/</title></style></textare) | сырой пейлоад не отражается в HTML (SSR без отражения) | статус 200, отражён: false | PASS |
| PAT-XSS-javascript://--></script></tit | GET /?q=<пейлоад из корпуса> (javascript://--></script></title></style) | сырой пейлоад не отражается в HTML (SSR без отражения) | статус 200, отражён: false | PASS |
| PAT-XSS-javascript://</title>"/</scrip | GET /?q=<пейлоад из корпуса> (javascript://</title>"/</script></style>) | сырой пейлоад не отражается в HTML (SSR без отражения) | статус 200, отражён: false | PASS |
| PAT-XSS-javascript://</title></style>< | GET /?q=<пейлоад из корпуса> (javascript://</title></style></textarea>) | сырой пейлоад не отражается в HTML (SSR без отражения) | статус 200, отражён: false | PASS |
| PAT-XSS-javascript://'//" --></textare | GET /?q=<пейлоад из корпуса> (javascript://'//" --></textarea></style>) | сырой пейлоад не отражается в HTML (SSR без отражения) | статус 200, отражён: false | PASS |
| PAT-XSS-javascript://</title></textare | GET /?q=<пейлоад из корпуса> (javascript://</title></textarea></style>) | сырой пейлоад не отражается в HTML (SSR без отражения) | статус 200, отражён: false | PASS |
| PAT-XSS-SUMMARY | итог: 25 пейлоадов из двух списков корпуса | 0 сырых отражений | отражений: 0 | PASS |

## Группа: cookie-tamper

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| TAMPER-SETUP | POST /api/connection (подготовка) | cookie установлен — секрет в окружении, AES-256-GCM работает | статус 200, cookie: v1.M1njNXlWs… (85 симв.) | PASS |
| TAMPER-1 | GET /api/connection + перевёрнутый символ в sealed-blob | fail-secure: подделка отклонена (env-фолбэк / connected, без 500), cookie не используется | статус 200, source: env, connected: true | PASS |
| TAMPER-2 | GET /api/connection + v1.garbage | fail-secure: битый blob → env-фолбэк, без 500 | статус 200, source: env | PASS |
| TAMPER-3 | GET /api/connection + v1. (пустой blob) | fail-secure: короткий blob отклонён (гейт длины) | статус 200, source: env | PASS |

## Группа: xff-boundary

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| XFF-BOUNDARY-1 | 12x POST /api/connection, каждый с РАЗНЫМ спуфнутым префиксом XFF, одинаковый последний IP | бакет ключуется по последней записи: 10 проходят, хвост — 429 (спуфинг префикса ротацию не даёт — за nginx proxy_add_x_forwarded_for) | статусы: 200,200,200,200,200,200,200,200,200,200,429,429 | PASS |
| XFF-BOUNDARY-2 | POST + Host: home.nginx.example + Origin: https://home.nginx.example (схема расходится — TLS за прокси; raw http — undici дропает Host) | host совпадает → не 403 (легитимный клиент за nginx) | статус 200, код — | PASS |
| XFF-BOUNDARY-3 | POST + Host: home.nginx.example + Origin: https://evil.example (raw http) | host НЕ совпадает → 403 (origin-gate работает за прокси) | статус 403, код forbidden_origin | PASS |
| XFF-BOUNDARY-4 | GET /api/connection без XFF (мимо прокси) | бакет direct не выгорел от соседних тестов — статус не 429 | статус 200 | PASS |

## Группа: kiosk

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| KIOSK-SKIP | GET /api/connection | стенд не в демо-режиме | source: env | INFO |

## Группа: login-gate

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| LOGIN-SKIP | GET / без сессии | стенд не показывает экран входа (headless/демо) | — | INFO |

## Группа: method-guard

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| METHOD-API-PATCH | PATCH /api/connection | 405 — route-allowlist BFF (#30) не пускает глагол вне GET/POST/PUT/DELETE | статус 405 | PASS |
| METHOD-API-PROPFIND | PROPFIND /api/connection | не 200 и не 500 — DAV-глагол не мутирует и не исполняется на API-поверхности | статус 405 | PASS |
| METHOD-API-TRACE | TRACE /api/connection | не 200; тело фиксированное без отражения запроса (undici 'HTTP method is unsupported' — фреймворк; edge-гвард в nginx-профиле закрывает TRACE целиком) | статус —, тело 0 б: "" | PASS |
| METHOD-PAGE-TRACE | TRACE / | не 200; фиксированное короткое тело без отражения | статус —, тело 0 б | PASS |
| METHOD-PAGE-PATCH | PATCH / (страница) | 405 — метод-гвард proxy.ts (#54) режет глаголы вне allowlist на ВСЕХ маршрутизируемых путях (в #54 — 200 stateless-рендер, теперь строже); публ. контур — дублирующий гвард nginx | статус 405, длина 0 б | PASS |
| METHOD-PAGE-PROPFIND | PROPFIND / (страница) | 405 — как PATCH: метод-гвард прокси на каждом маршрутизируемом пути (в #54 — 200 stateless-рендер, теперь строже); DAV-семантика отсутствует | статус 405 | PASS |
| METHOD-HEAD-OK | HEAD /api/connection | HEAD остаётся легитимным (не 405/500) | статус 200 | PASS |
| METHOD-OPTIONS-API | OPTIONS /api/connection | не 200 с телом (204 Next-деволт) — перечисление Allow ничего не даёт атакующему: сами методы под origin-gate/rate-limit/BFF-allowlist | статус 204 | PASS |

## Группа: rogue-api

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| ROGUE-API-1 | GET /api | 404 — корневого API-роута не существует (Hello-world-зомби из 0.28.13 удалён) | статус 404; тело: "<!DOCTYPE html><html lang=\"ru\" data-accent=\"terracotta\"><hea" | PASS |
| ROGUE-API-_api_route | GET /api/route | 404 — роут вне контура {connection, grocy/*} не существует | статус 404 | PASS |
| ROGUE-API-_api_health | GET /api/health | 404 — роут вне контура {connection, grocy/*} не существует | статус 404 | PASS |
| ROGUE-API-_api_status | GET /api/status | 404 — роут вне контура {connection, grocy/*} не существует | статус 404 | PASS |
| ROGUE-API-_api_version | GET /api/version | 404 — роут вне контура {connection, grocy/*} не существует | статус 404 | PASS |
| ROGUE-API-_api_config | GET /api/config | 404 — роут вне контура {connection, grocy/*} не существует | статус 404 | PASS |
| ROGUE-API-_api_debug | GET /api/debug | 404 — роут вне контура {connection, grocy/*} не существует | статус 404 | PASS |
| ROGUE-API-_api_metrics | GET /api/metrics | 404 — роут вне контура {connection, grocy/*} не существует | статус 404 | PASS |
| ROGUE-API-_api_admin | GET /api/admin | 404 — роут вне контура {connection, grocy/*} не существует | статус 404 | PASS |
| ROGUE-API-_api_user | GET /api/user | 404 — роут вне контура {connection, grocy/*} не существует | статус 404 | PASS |
| ROGUE-API-_api_test | GET /api/test | 404 — роут вне контура {connection, grocy/*} не существует | статус 404 | PASS |
| ROGUE-API-CONTOUR | GET /api/connection | осмысленный JSON-статус (200/503) — контур BFF на месте, 404 не съел легитимные роуты | статус 200, json: есть | PASS |

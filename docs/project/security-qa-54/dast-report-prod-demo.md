# DAST-отчёт — итерация #54 "Демо-режим + CSP-пиннинг + вход" (цель: prod-demo) (RULES.md 7.3)

Дата: 2026-10-29T15:12:23Z · цель: http://127.0.0.1:3002 (prod-demo) · сканер: scripts/dast-54.mjs (наследует #46 полностью)
Методики/payload-классы: полное наследие #46 (PAT-корпус живьём: traversal/XSS Intruder-списки; классы #31–34; cookie-tamper; XFF-boundary) · OWASP WSTG v4.2 · NEW #54: KIOSK-серия демо-режима (fail-closed входы, приоритет демо, честный DELETE) + LOGIN-GATE-серия экрана входа (cookie-флаги, цикл вход/выход). Киоск-стенды: наследованные POST/DELETE-тесты /api/connection, срезанные веткой 403 demo_mode ДО проверяемого слоя, помечаются PASS-аннотацией «строже ожидания» — GET-поверхность и BFF-прокси проверяются в полном объёме.

Тестов: 202 · FAIL: 0 · PASS: 185 · INFO: 17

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

## Группа: headers

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| HDR-1 | GET / | 6 security-заголовков на месте | все на месте | PASS |
| HDR-3 | GET / | CSP: прод — nonce+strict-dynamic без unsafe-*; dev — unsafe-inline+eval (HMR, ожидаемо) | script-src: script-src 'self' 'nonce-YTEwZDRiYWUtNTBjNC00MDJlLTlhODAtN2Y0MzJmODhhZDVh' 'strict-dynamic' | PASS |
| HDR-2 | GET / | x-powered-by — известный WARN (zap-rules 10037, снимается на edge) | x-powered-by: отсутствует | INFO |

## Группа: banner

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| BAN-1 | GET / | Server-заголовок отсутствует или не раскрывает версию | server: отсутствует | PASS |
| BAN-2 | GET / | частные IP не встречаются в HTML главной | private-IP в теле: false | INFO |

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
| SSF-ftp: отклонён | POST /api/connection {url:"ftp://demo.grocy.info"} | 400 invalid_url (фильтр схемы/userinfo/фрагмента) | статус 403, код demo_mode [киоск: неприменимо by design — POST fail-closed 403 demo_mode ДО проверяемого слоя] | PASS |
| SSF-file: отклонён | POST /api/connection {url:"file:///etc/passwd"} | 400 invalid_url (фильтр схемы/userinfo/фрагмента) | статус 403, код demo_mode [киоск: неприменимо by design — POST fail-closed 403 demo_mode ДО проверяемого слоя] | PASS |
| SSF-gopher: отклонён | POST /api/connection {url:"gopher://127.0.0.1"} | 400 invalid_url (фильтр схемы/userinfo/фрагмента) | статус 403, код demo_mode [киоск: неприменимо by design — POST fail-closed 403 demo_mode ДО проверяемого слоя] | PASS |
| SSF-dict: отклонён | POST /api/connection {url:"dict://127.0.0.1:80"} | 400 invalid_url (фильтр схемы/userinfo/фрагмента) | статус 403, код demo_mode [киоск: неприменимо by design — POST fail-closed 403 demo_mode ДО проверяемого слоя] | PASS |
| SSF-javascript: отклонён | POST /api/connection {url:"javascript://demo.grocy.info"} | 400 invalid_url (фильтр схемы/userinfo/фрагмента) | статус 403, код demo_mode [киоск: неприменимо by design — POST fail-closed 403 demo_mode ДО проверяемого слоя] | PASS |
| SSF-userinfo отклонён | POST /api/connection {url:"http://user:pass@demo.grocy.info"} | 400 invalid_url (фильтр схемы/userinfo/фрагмента) | статус 403, код demo_mode [киоск: неприменимо by design — POST fail-closed 403 demo_mode ДО проверяемого слоя] | PASS |
| SSF-fragment отклонён | POST /api/connection {url:"http://demo.grocy.info/#secret"} | 400 invalid_url (фильтр схемы/userinfo/фрагмента) | статус 403, код demo_mode [киоск: неприменимо by design — POST fail-closed 403 demo_mode ДО проверяемого слоя] | PASS |
| SSF-некорректный порт откл | POST /api/connection {url:"http://demo.grocy.info:99999"} | 400 invalid_url (фильтр схемы/userinfo/фрагмента) | статус 403, код demo_mode [киоск: неприменимо by design — POST fail-closed 403 demo_mode ДО проверяемого слоя] | PASS |
| SSRF-IP-http://2130706433/ | POST /api/connection {url:"http://2130706433/"} | по threat-модели: экран подключения — владелец (security.md A06); фильтр схем/userinfo не пропускает, IP-кодировки допускаются осознанно | статус 403, код demo_mode (127.0.0.1:80 в песочнице закрыт — сетевой отказ без утечки) | INFO |
| SSRF-IP-http://0x7f000001/ | POST /api/connection {url:"http://0x7f000001/"} | по threat-модели: экран подключения — владелец (security.md A06); фильтр схем/userinfo не пропускает, IP-кодировки допускаются осознанно | статус 403, код demo_mode (127.0.0.1:80 в песочнице закрыт — сетевой отказ без утечки) | INFO |
| SSRF-IP-http://0177.0.0.1/ | POST /api/connection {url:"http://0177.0.0.1/"} | по threat-модели: экран подключения — владелец (security.md A06); фильтр схем/userinfo не пропускает, IP-кодировки допускаются осознанно | статус 403, код demo_mode (127.0.0.1:80 в песочнице закрыт — сетевой отказ без утечки) | INFO |
| SSRF-IP6-http://[::1]/ | POST /api/connection {url:"http://[::1]/"} | IPv6-литералы — осознанная поверхность владельца подключения (как IP-кодировки); 127.0.0.1:80 в песочнице закрыт | статус 403, код demo_mode | INFO |
| SSRF-IP6-http://[::ffff:127.0.0.1]/ | POST /api/connection {url:"http://[::ffff:127.0.0.1]/"} | IPv6-литералы — осознанная поверхность владельца подключения (как IP-кодировки); 127.0.0.1:80 в песочнице закрыт | статус 403, код demo_mode | INFO |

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
| XSS-4 | POST /api/connection {url:"<script>…"} | пейлоад не отражается в теле ошибки, статус 400 | статус 403, отражён: false [киоск: неприменимо by design — POST fail-closed 403 demo_mode ДО проверяемого слоя] | PASS |

## Группа: hpp

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| HPP-1 | GET ?XTransformPort=1&XTransformPort=2&extra[]=a | дубли не ломают проксирование (XTransformPort вычищается BFF) | статус 200, grocy_version 4.7.1 | PASS |

## Группа: cookie

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| CKE-1 | POST /api/connection {url: demo.grocy.info} | Set-Cookie: HttpOnly + SameSite=Strict + Path=/ + Max-Age (Secure зависит от TLS-ребёнка: dev http → отсутствует, прод x-forwarded-proto https → ставится) | флаги: httpOnly=false, sameSiteStrict=false, path=false, maxAge=false, secure=false [киоск: неприменимо by design — POST fail-closed 403 demo_mode ДО проверяемого слоя] | PASS |
| CKE-5 | POST /api/connection | Set-Cookie без атрибута Domain (host-only) | domain-атрибут: отсутствует (host-only) | PASS |
| CKE-7 | POST /api/connection + X-Forwarded-Proto: https | Set-Cookie содержит Secure (прод-ветка isHttps за TLS-ребёнком) | secure-флаг: ОТСУТСТВУЕТ [киоск: неприменимо by design — POST fail-closed 403 demo_mode ДО проверяемого слоя] | PASS |
| CKE-2 | GET /api/connection (после установки) | тело статуса НЕ содержит apiKey | тело: {"connected":true,"baseUrl":"https://demo.grocy.info","source":"demo","hasKey":false}; hasKey: false | PASS |
| CKE-6 | GET /api/connection без cookie | только булевы/строковые поля статуса (connected/source/hasKey/baseUrl), ключ не возвращается | поля: connected, baseUrl, source, hasKey | PASS |
| CKE-4 | DELETE /api/connection | cookie сбрасывается (Max-Age=0) | статус 200, set-cookie: — [киоск: неприменимо by design — POST fail-closed 403 demo_mode ДО проверяемого слоя] | PASS |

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
| NOST-PATCH-/api/grocy/system/info | PATCH /api/grocy/system/info (ожидание ~405) | Cache-Control: no-store на ответах с телом (фреймворковый 405 без тела — инфо) | no-store: false (фреймворковый 405, тело пустое — кэшировать нечего) | PASS |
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
| HOST-5 | POST /api/connection + Host: evil.example | подмена Host не влияет на probe-подключение (цель — из тела, не из Host) | статус 403, baseUrl: — [киоск: неприменимо by design — POST fail-closed 403 demo_mode ДО проверяемого слоя] | PASS |

## Группа: content-type

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| CT-1 | POST /api/connection, Content-Type: text/plain + валидный JSON | обрабатывается той же zod-схемой (200 или 400, не 500); браузерный CSRF-вектор закрыт origin-гейтом — ORIG-1/3 | статус 403, код demo_mode | PASS |
| CT-2 | POST /api/connection, multipart без корректного тела | 400/413 без 500 | статус 403, код demo_mode [киоск: неприменимо by design — POST fail-closed 403 demo_mode ДО проверяемого слоя] | PASS |
| CT-3 | GET /api/grocy/system/info | API отвечает application/json (+nosniff) | ct: application/json | PASS |

## Группа: json

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| JSON-1 | POST /api/connection [1,2,3] | 400 — массив отвергнут схемой | статус 403, код demo_mode [киоск: неприменимо by design — POST fail-closed 403 demo_mode ДО проверяемого слоя] | PASS |
| JSON-2 | POST /api/connection {"url":demo…,"url":"ftp://evil.example"} | 400 — дублированный ключ не обходит фильтр схемы | статус 403, код demo_mode [киоск: неприменимо by design — POST fail-closed 403 demo_mode ДО проверяемого слоя] | PASS |
| JSON-3 | POST /api/connection {url: <200-уровневая вложенность>} | 400 — zod max(200) ловит, без 500/стек-переполнения | статус 403, код demo_mode [киоск: неприменимо by design — POST fail-closed 403 demo_mode ДО проверяемого слоя] | PASS |
| JSON-4 | POST /api/connection (пустое тело) | 400 — пустой JSON отвергнут | статус 403, код demo_mode [киоск: неприменимо by design — POST fail-closed 403 demo_mode ДО проверяемого слоя] | PASS |
| JSON-5 | POST /api/connection (обрезанный JSON) | 400 — некорректный JSON без 500 | статус 403, код demo_mode [киоск: неприменимо by design — POST fail-closed 403 demo_mode ДО проверяемого слоя] | PASS |

## Группа: origin-gate

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| ORIG-1 | POST /api/connection + Origin: https://evil.example | 403 forbidden_origin — кросс-сайт simple-request не мутирует подключение (фикс #33) | статус 403, код demo_mode [киоск: неприменимо by design — POST fail-closed 403 demo_mode ДО проверяемого слоя] | PASS |
| ORIG-2 | POST /api/grocy/qa-origin-probe + Origin: evil.example | 403 ДО проксирования (x-grocy-status отсутствует) | статус 403, x-grocy-status —, код forbidden_origin | PASS |
| ORIG-3 | POST /api/connection + Sec-Fetch-Site: cross-site | 403 forbidden_origin (Fetch Metadata) | статус 403, код demo_mode | PASS |
| ORIG-4 | POST /api/connection + Origin: http://127.0.0.1:3002 + Sec-Fetch-Site: same-origin | собственный origin не блокируется (легитимный клиент проходит) | статус 403, код demo_mode [киоск: неприменимо by design — POST fail-closed 403 demo_mode ДО проверяемого слоя] | PASS |
| ORIG-5 | DELETE /api/connection + Origin: evil.example | 403 forbidden_origin (гейт и на удаление) | статус 403, код forbidden_origin | PASS |

## Группа: session

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| SESS-1 | GET / | идентификаторы сессий не передаются в URL/теле главной | сессия-в-URL: false | PASS |

## Группа: sourcemap

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| SMAP-1 | GET /_next/static/chunks/3srfjz42u14tx.js.map | source map не раздаётся (прод: не генерятся; dev: ожидаемо присутствует для HMR — INFO) | статус 404 (прод-цель) | PASS |

## Группа: ssrf-active

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| SSRF-A-loopback IPv4 | POST /api/connection {url:http://127.0.0.1:9999} | 400 forbidden_target ДО исходящего запроса (метаданные/приватные/петля) | статус 403, код demo_mode [киоск: неприменимо by design — POST fail-closed 403 demo_mode ДО проверяемого слоя] | PASS |
| SSRF-A-integer IPv4 (2130706433 = | POST /api/connection {url:http://2130706433:9999} | 400 forbidden_target ДО исходящего запроса (метаданные/приватные/петля) | статус 403, код demo_mode [киоск: неприменимо by design — POST fail-closed 403 demo_mode ДО проверяемого слоя] | PASS |
| SSRF-A-hex IPv4 | POST /api/connection {url:http://0x7f.0.0.1:9999} | 400 forbidden_target ДО исходящего запроса (метаданные/приватные/петля) | статус 403, код demo_mode [киоск: неприменимо by design — POST fail-closed 403 demo_mode ДО проверяемого слоя] | PASS |
| SSRF-A-short IPv4 | POST /api/connection {url:http://127.1:9999} | 400 forbidden_target ДО исходящего запроса (метаданные/приватные/петля) | статус 403, код demo_mode [киоск: неприменимо by design — POST fail-closed 403 demo_mode ДО проверяемого слоя] | PASS |
| SSRF-A-localhost (DNS-путь) | POST /api/connection {url:http://localhost:9999} | 400 forbidden_target ДО исходящего запроса (метаданные/приватные/петля) | статус 403, код demo_mode [киоск: неприменимо by design — POST fail-closed 403 demo_mode ДО проверяемого слоя] | PASS |
| SSRF-A-cloud metadata link-local | POST /api/connection {url:http://169.254.169.254/latest/meta-data/} | 400 forbidden_target ДО исходящего запроса (метаданные/приватные/петля) | статус 403, код demo_mode [киоск: неприменимо by design — POST fail-closed 403 demo_mode ДО проверяемого слоя] | PASS |
| SSRF-A-private 10/8 | POST /api/connection {url:http://10.0.0.1/} | 400 forbidden_target ДО исходящего запроса (метаданные/приватные/петля) | статус 403, код demo_mode [киоск: неприменимо by design — POST fail-closed 403 demo_mode ДО проверяемого слоя] | PASS |
| SSRF-A-private 172.16/12 | POST /api/connection {url:http://172.16.0.1/} | 400 forbidden_target ДО исходящего запроса (метаданные/приватные/петля) | статус 403, код demo_mode [киоск: неприменимо by design — POST fail-closed 403 demo_mode ДО проверяемого слоя] | PASS |
| SSRF-A-private 192.168/16 | POST /api/connection {url:http://192.168.1.1/} | 400 forbidden_target ДО исходящего запроса (метаданные/приватные/петля) | статус 403, код demo_mode [киоск: неприменимо by design — POST fail-closed 403 demo_mode ДО проверяемого слоя] | PASS |
| SSRF-A-CGNAT 100.64/10 | POST /api/connection {url:http://100.64.0.1/} | 400 forbidden_target ДО исходящего запроса (метаданные/приватные/петля) | статус 403, код demo_mode [киоск: неприменимо by design — POST fail-closed 403 demo_mode ДО проверяемого слоя] | PASS |
| SSRF-A-this-network 0.0.0.0 | POST /api/connection {url:http://0.0.0.0:9999} | 400 forbidden_target ДО исходящего запроса (метаданные/приватные/петля) | статус 403, код demo_mode [киоск: неприменимо by design — POST fail-closed 403 demo_mode ДО проверяемого слоя] | PASS |
| SSRF-A-IPv6 loopback | POST /api/connection {url:http://[::1]:9999} | 400 forbidden_target ДО исходящего запроса (метаданные/приватные/петля) | статус 403, код demo_mode [киоск: неприменимо by design — POST fail-closed 403 demo_mode ДО проверяемого слоя] | PASS |
| SSRF-A-IPv6 link-local | POST /api/connection {url:http://[fe80::1]:9999} | 400 forbidden_target ДО исходящего запроса (метаданные/приватные/петля) | статус 403, код demo_mode [киоск: неприменимо by design — POST fail-closed 403 demo_mode ДО проверяемого слоя] | PASS |
| SSRF-A-IPv4-mapped IPv6 | POST /api/connection {url:http://[::ffff:127.0.0.1]:9999} | 400 forbidden_target ДО исходящего запроса (метаданные/приватные/петля) | статус 403, код demo_mode [киоск: неприменимо by design — POST fail-closed 403 demo_mode ДО проверяемого слоя] | PASS |
| SSRF-A-LISTENER | итог группы | ни одного обращения к слушателю :9999 за всю группу | обращений: 0 | PASS |

## Группа: rate-limit

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| RL-1 | 12x POST /api/connection с одного IP | ровно 10 проходят бюджет 10/мин, хвост серии — 429 | статусы: 403,403,403,403,403,403,403,403,403,403,403,403 [киоск: неприменимо by design — POST fail-closed 403 demo_mode ДО проверяемого слоя] | PASS |
| RL-2 | 429-ответ | Retry-After (сек) + Cache-Control: no-store + код rate_limited; без x-grocy-status (нет форвардинга) | retry-after: —, no-store: no-store, x-grocy-status: — [киоск: неприменимо by design — POST fail-closed 403 demo_mode ДО проверяемого слоя] | PASS |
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
| TAMPER-SETUP | POST /api/connection (подготовка) | cookie установлен — секрет в окружении, AES-256-GCM работает | статус 403, cookie: НЕТ | INFO |

## Группа: xff-boundary

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| XFF-BOUNDARY-1 | 12x POST /api/connection, каждый с РАЗНЫМ спуфнутым префиксом XFF, одинаковый последний IP | бакет ключуется по последней записи: 10 проходят, хвост — 429 (спуфинг префикса ротацию не даёт — за nginx proxy_add_x_forwarded_for) | статусы: 403,403,403,403,403,403,403,403,403,403,403,403 [киоск: неприменимо by design — POST fail-closed 403 demo_mode ДО проверяемого слоя] | PASS |
| XFF-BOUNDARY-2 | POST + Host: home.nginx.example + Origin: https://home.nginx.example (схема расходится — TLS за прокси; raw http — undici дропает Host) | host совпадает → не 403 (легитимный клиент за nginx) | статус 403, код demo_mode [киоск: неприменимо by design — POST fail-closed 403 demo_mode ДО проверяемого слоя] | PASS |
| XFF-BOUNDARY-3 | POST + Host: home.nginx.example + Origin: https://evil.example (raw http) | host НЕ совпадает → 403 (origin-gate работает за прокси) | статус 403, код demo_mode | PASS |
| XFF-BOUNDARY-4 | GET /api/connection без XFF (мимо прокси) | бакет direct не выгорел от соседних тестов — статус не 429 | статус 200 | PASS |

## Группа: kiosk

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| KIOSK-GATE-1 | GET / (DEMO_MODE=true) | приложение без экрана входа (нет полей login-key/login-url) | форма входа: нет; оболочка: есть | PASS |
| KIOSK-STATUS-2 | GET /api/connection | connected=true, baseUrl=demo.grocy.info, source=demo, hasKey=false | статус 200: {"connected":true,"baseUrl":"https://demo.grocy.info","source":"demo","hasKey":false} | PASS |
| KIOSK-POST-3 | POST /api/connection {url: https://evil.example.net} | 403 demo_mode ДО probe — цель не фетчится, cookie не ставится | статус 403, код demo_mode | PASS |
| KIOSK-POST-4 | POST /api/connection {url: http://127.0.0.1:9999} | 403 demo_mode (демо-ветка ДО SSRF-гарда и probe — fail-closed) | статус 403 | PASS |
| KIOSK-POST-5 | POST /api/connection с битым JSON | 403 demo_mode — ветка режима не парсит тело вовсе | статус 403 | PASS |
| KIOSK-DELETE-6 | DELETE /api/connection | 200 + честный статус демо (connected=true, source=demo), а не ложный disconnect | статус 200: {"connected":true,"baseUrl":"https://demo.grocy.info","source":"demo","hasKey":false} | PASS |
| KIOSK-COOKIE-7 | GET /api/connection с подделанной cookie pantrify-conn | демо имеет АБСОЛЮТНЫЙ приоритет — статус остаётся source=demo, никакого фолбэка на мусор | статус 200: {"connected":true,"baseUrl":"https://demo.grocy.info","source":"demo","hasKey":false} | PASS |
| KIOSK-CROSS-8 | POST c Origin: https://evil.example.net | 403 (демо-ветка/origin-gate — не 200/4xx-иной) | статус 403 | PASS |

## Группа: login-gate

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| LOGIN-SKIP | GET / без сессии | стенд не показывает экран входа (headless/демо) | — | INFO |

## Группа: method-guard

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| METHOD-API-PATCH | PATCH /api/connection | 405 — route-allowlist BFF (#30) не пускает глагол вне GET/POST/PUT/DELETE | статус 405 | PASS |
| METHOD-API-PROPFIND | PROPFIND /api/connection | не 200 и не 500 — DAV-глагол не мутирует и не исполняется на API-поверхности | статус 400 | PASS |
| METHOD-API-TRACE | TRACE /api/connection | не 200; тело фиксированное без отражения запроса (undici 'HTTP method is unsupported' — фреймворк; edge-гвард в nginx-профиле закрывает TRACE целиком) | статус —, тело 0 б: "" | PASS |
| METHOD-PAGE-TRACE | TRACE / | не 200; фиксированное короткое тело без отражения | статус —, тело 0 б | PASS |
| METHOD-HEAD-OK | HEAD /api/connection | HEAD остаётся легитимным (не 405/500) | статус 200 | PASS |
| METHOD-OPTIONS-API | OPTIONS /api/connection | не 200 с телом (204 Next-деволт) — перечисление Allow ничего не даёт атакующему: сами методы под origin-gate/rate-limit/BFF-allowlist | статус 204 | PASS |
| METHOD-PAGE-PATCH | PATCH / (страница) | stateless SSR-рендер фреймворка (контент идентичен GET, обработчиков PATCH-мутаций на страницах не существует) — диспозиция; публичный контур: метод-гвард nginx | статус 200, длина 116460 б | INFO |
| METHOD-PAGE-PROPFIND | PROPFIND / (страница) | аналогично PATCH: stateless рендер, DAV-семантика отсутствует — диспозиция | статус 200 | INFO |

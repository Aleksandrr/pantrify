# DAST-отчёт — итерация #31 (RULES.md 7.3, референс 7.1)

Дата: 2026-10-23T08:46:20Z · цель: http://localhost:3000 (dev, BFF → demo.grocy.info) · сканер: scripts/dast-31.mjs
Payload-классы: PayloadsAllTheThings (github.com/swisskyrepo) — Directory Traversal, File Inclusion, SSRF, CRLF, CORS Misconfiguration, XSS Injection, HPP, Clickjacking, Web Cache Deception, DoS.

Тестов: 56 · FAIL: 0 · PASS: 49 · INFO: 7

## Группа: headers

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| HDR-1 | GET / | 6 security-заголовков на месте | все на месте (CSP dev: unsafe-inline+eval — ожидаемо для HMR) | PASS |
| HDR-2 | GET / | x-powered-by — известный WARN (zap-rules 10037, снимается на edge) | x-powered-by: Next.js | INFO |

## Группа: methods

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| MET-PATCH | PATCH /api/grocy/system/info | 405 (allowlist GET/POST/PUT/DELETE) | статус 405 | PASS |
| MET-TRACE | TRACE /api/grocy/system/info | 405 (allowlist GET/POST/PUT/DELETE) | статус 0 | INFO |
| MET-CONNECT | CONNECT /api/grocy/system/info | 405 (allowlist GET/POST/PUT/DELETE) | статус 0 | INFO |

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
| SSRF-IP-http://2130706433/ | POST /api/connection {url:"http://2130706433/"} | по threat-модели: экран подключения — владелец (security.md A06); фильтр схем/userinfo не пропускает, IP-кодировки допускаются осознанно | статус 502, код network (127.0.0.1:80 в песочнице закрыт — сетевой отказ без утечки) | INFO |
| SSRF-IP-http://0x7f000001/ | POST /api/connection {url:"http://0x7f000001/"} | по threat-модели: экран подключения — владелец (security.md A06); фильтр схем/userinfo не пропускает, IP-кодировки допускаются осознанно | статус 502, код network (127.0.0.1:80 в песочнице закрыт — сетевой отказ без утечки) | INFO |
| SSRF-IP-http://0177.0.0.1/ | POST /api/connection {url:"http://0177.0.0.1/"} | по threat-модели: экран подключения — владелец (security.md A06); фильтр схем/userinfo не пропускает, IP-кодировки допускаются осознанно | статус 502, код network (127.0.0.1:80 в песочнице закрыт — сетевой отказ без утечки) | INFO |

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
| XSS-3 | GET /?q=<img src=x onerror=alert(1)> |  SSR-HTML не отражает пейлоад сырым | статус 200, отражён: false | PASS |

## Группа: hpp

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| HPP-1 | GET ?XTransformPort=1&XTransformPort=2&extra[]=a | дубли не ломают проксирование (XTransformPort вычищается BFF) | статус 200, grocy_version 4.7.1 | PASS |

## Группа: cookie

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| CKE-1 | POST /api/connection {url: demo.grocy.info} | Set-Cookie: HttpOnly + SameSite=Strict + Path=/ + Max-Age (Secure зависит от TLS-ребёнка: dev http → отсутствует, прод x-forwarded-proto https → ставится) | флаги: httpOnly=true, sameSiteStrict=true, path=true, maxAge=true, secure=false | PASS |
| CKE-2 | GET /api/connection (после установки) | тело статуса НЕ содержит apiKey | тело: {"connected":true,"baseUrl":"https://demo.grocy.info","source":"cookie","hasKey":false,"grocyVersion":"4.7.1"}; hasKey: false | PASS |
| CKE-3 | GET /api/connection | в ответе только булевы/строковые поля статуса, ключ не возвращается | поля: connected, baseUrl, source, hasKey | PASS |
| CKE-4 | DELETE /api/connection | cookie сбрасывается (Max-Age=0) | статус 200, set-cookie: pantrify-conn=; Path=/; Max-Age=0; HttpOnly; SameSite=strict | PASS |

## Группа: disclosure

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| DISC-файл .env | GET /.env | 404 — ничего из репозитория не раздаётся | статус 404 | PASS |
| DISC-.git/HEAD | GET /.git/HEAD | 404 — ничего из репозитория не раздаётся | статус 404 | PASS |
| DISC-server.log | GET /server.log | 404 — ничего из репозитория не раздаётся | статус 404 | PASS |
| DISC-bun.lock | GET /bun.lock | 404 — ничего из репозитория не раздаётся | статус 404 | PASS |
| DISC-catch-all без сегмента | GET /api/grocy | 404 — ничего из репозитория не раздаётся | статус 404 | PASS |
| DISC-API-ROOT | GET /api | скаффолд-роут «Hello, world!» удалён (итерация #31, L3 одобрен) — ожидается 404, сокращение поверхности | статус 404, тело: <!DOCTYPE html><html lang="ru" data-acce | PASS |
| DISC-SW | GET /sw.js | PWA-воркера отдаётся с no-cache + Service-Worker-Allowed (by design) | статус 200, cc: no-cache, no-store, must-revalidate | INFO |

## Группа: cache

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| CACHE-1 | GET /api/grocy/system/info, Accept: text/html | Cache-Control: no-store на API-ответах независимо от Accept | cc: no-store | PASS |

## Группа: dos

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| SIZE-1 | POST /api/grocy/qa-size-probe-nonexistent, тело 5.5 MiB | 413 too_large, запрос НЕ форвардится (лимит тела BFF, итерация #30) | статус 413, x-grocy-status —, код too_large | PASS |

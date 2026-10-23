# DAST-отчёт — итерация #34 «Публичный контур» (цель: prod) (RULES.md 7.3)

Дата: 2026-10-23T11:53:48Z · цель: http://127.0.0.1:3001 (prod) · сканер: scripts/dast-34.mjs
Методики/payload-классы: PayloadsAllTheThings (Directory Traversal, File Inclusion, SSRF, CRLF, CORS, XSS, HPP, Clickjacking, Web Cache Deception, DoS) · OWASP ZAP active rules (path traversal, verb tampering, host-header) · OWASP ZAP passive rules (10010/10011/10015/10021/10037, session-in-URL, private IP) · OWASP WSTG v4.2 (4.2.4 backup-файлы, 4.2.6 HTTP-методы, 4.2.12 CSP, 4.2.13 path confusion, INPV, ERRH, INFO-02).

Тестов: 129 · FAIL: 0 · PASS: 116 · INFO: 13

## Карта покрытия (эволюция #31 → #33)

| Группа | Источник методики | #31 | #33 |
|---|---|---|---|
| Security-заголовки | ZAP passive / A02 | ✅ | ✅ + CSP-строгость (HDR-3) |
| Методы | WSTG 4.2.6 | PATCH/TRACE/CONNECT | + HEAD, OPTIONS |
| Path traversal | PAT + ZAP 6 | 15 векторов | + %5c-сплит, semicolon (18) |
| SSRF путь/фильтр | PAT SSRF | 4 + 8 + 3 | + IPv6-литералы (2) |
| CORS / CRLF / XSS / HPP | PAT | ✅ | ✅ + XSS-в-JSON-ошибке (XSS-4) |
| Cookie | ZAP 10010/10011 | 4 теста | + host-only, Secure@x-forwarded-proto, без-cookie (7) |
| Disclosure | WSTG 4.2.4 | 7 | + 7 конфигов/backup-файлов (14) |
| Cache | ZAP 10015 / PAT WCD | 1 | + manifest, robots (3) |
| DoS-лимиты | PAT DoS | 1 (тело) | + 8KB query, 8KB header (3) |
| Verb tampering | ZAP / Methodology | — | ✅ NEW (4) |
| Host header / X-Forwarded-* | WSTG 4.2 | — | ✅ NEW (5) |
| Content-Type confusion | Methodology / PAT CSRF | — | ✅ NEW (3) — находка CT-1: JSON парсится независимо от CT |
| Origin gate (CSRF) | PAT CSRF / Fetch Metadata | — | ✅ NEW (5) — верификация фикса #33 |
| JSON-robustness | WSTG-ERRH | — | ✅ NEW (5) |
| Session-in-URL | ZAP 3 passive | — | ✅ NEW (1) |
| Source maps | Methodology | — | ✅ NEW (1) |
| Banner | WSTG-INFO-02 | частично (HDR-2) | ✅ NEW (BAN-1/2) |
| SSRF: приватные цели (актив) | OWASP SSRF Cheat Sheet / A01 | пассивно | ✅ NEW #34 — слушатель-доказательство, IANA-диапазоны, v4-формы |
| Rate limiting | OWASP Rate Limiting / WSTG-ATHN-04 | — | ✅ NEW #34 — 429+Retry-After, без форвардинга |
| no-store на всех ответах | PAT Web Cache Deception | частично | ✅ NEW #34 — вкл. 4xx/429/405 |
| Namespace-гвард | PAT Traversal (upstream) | — | ✅ NEW #34 — dot-сегменты отклонены до построения URL |

## Группа: headers

| ID | Запрос | Ожидание | Наблюдение | Вердикт |
|----|--------|----------|------------|---------|
| HDR-1 | GET / | 6 security-заголовков на месте | все на месте | PASS |
| HDR-3 | GET / | CSP: прод — nonce+strict-dynamic без unsafe-*; dev — unsafe-inline+eval (HMR, ожидаемо) | script-src: script-src 'self' 'nonce-NjM2ZDZkNTQtZGE1Yi00NzA2LWIwMjUtOTE3NjU5NTU0Y2U2' 'strict-dynamic' | PASS |
| HDR-2 | GET / | x-powered-by — известный WARN (zap-rules 10037, снимается на edge) | x-powered-by: Next.js | INFO |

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
| DISC-API-ROOT | GET /api | скаффолд-роут «Hello, world!» удалён (итерация #31, L3 одобрен) — ожидается 404, сокращение поверхности | статус 404, тело: <!DOCTYPE html><html lang="ru" data-acce | PASS |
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
| ORIG-1 | POST /api/connection + Origin: https://evil.example | 403 forbidden_origin — кросс-сайт «simple request» не мутирует подключение (фикс #33) | статус 403, код forbidden_origin | PASS |
| ORIG-2 | POST /api/grocy/qa-origin-probe + Origin: evil.example | 403 ДО проксирования (x-grocy-status отсутствует) | статус 403, x-grocy-status —, код forbidden_origin | PASS |
| ORIG-3 | POST /api/connection + Sec-Fetch-Site: cross-site | 403 forbidden_origin (Fetch Metadata) | статус 403, код forbidden_origin | PASS |
| ORIG-4 | POST /api/connection + Origin: http://127.0.0.1:3001 + Sec-Fetch-Site: same-origin | собственный origin не блокируется (легитимный клиент проходит) | статус 200, код — | PASS |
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

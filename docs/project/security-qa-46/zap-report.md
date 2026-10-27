# ZAP-отчёт — итерация #46 «Аудит: SAST/DAST/ZAP/PAT + nginx-контур» (RULES.md 7.3)

Дата: 2026-10-27 · сканер: **настоящий OWASP ZAP 2.16.0** (java -jar, quick-scan: traditional spider → passive rules → active rules) · скрипт: scripts/zap-46.sh · цели: dev http://localhost:3000 и прод standalone http://127.0.0.1:3001 (обе живые, BFF → demo.grocy.info).

Сырые отчёты: /tmp/zap-{dev,prod}.json (site[].alerts).

## Сводка

| Цель | Алертов | High/Critical | Medium | Low | Info |
|---|---|---|---|---|---|
| dev :3000 | 8 | **0** | 4 (CSP-dev) | 2 | 3 |
| prod :3001 | 6 | **0** | 2 (CSP) | 1 | 3 |

Ворота RULES.md 7.3 (0 критичных и high): **ПРОЙДЕНЫ** на обеих целях. Активное сканирование (attack mode) завершилось без падений цели (стенды живы после атаки).

## Сверка с zap-rules.tsv (baseline)

| Pluginid | Правило tsv | Наблюдение #46 | Вердикт |
|---|---|---|---|
| 10021 | FAIL (nosniff обязателен) | **не сработал** — X-Content-Type-Options: nosniff на всех путях (next.config.ts) | ✅ гейт держится |
| 10038 | WARN (CSP nonce; статики вне matcher) | не сработал как отдельный алерт; CSP-директивы разобраны правилом 10055 (см. ниже) | ✅ |
| 10035 | WARN (HSTS на TLS-edge) | не сработал (HTTP-localhost — by design CI-цели) | ✅ |
| 10037 | WARN (X-Powered-By, снимается на edge) | Low, 3 инстанса (dev+prod): `X-Powered-By: Next.js` | ✅ известный WARN |
| 10015 | WARN (cache-control по классам) | не сработал | ✅ |
| 10096 | WARN (Unix-timestamps в хеш-URL) | Low, 2 инстанса — только dev (прод-map без dev-чанков) | ✅ известный WARN |
| **10055** | — (NEW) | Medium: CSP Wildcard Directive — `img-src 'self' blob: data: https:` | ⚠️ NEW WARN — см. диспозицию |
| **10055** | — (NEW) | Medium: CSP style-src unsafe-inline (dev: + script-src unsafe-inline/eval — HMR) | ⚠️ NEW WARN — см. диспозицию |
| 10027 | — (NEW) | Info: Suspicious Comments — 21–110 инстансов, «evidence: from» — ложные срабатывания на минифицированных бандлах | ✅ INFO-шум |
| 10109 | — (NEW) | Info: Modern Web Application — SPA-детект (Next.js чанки) | ✅ INFO |
| 10104 | — (NEW) | Info: User Agent Fuzzer — 61–72 инстанса, все ответы устойчивы | ✅ INFO |

## Диспозиции новых находок

### 10055 CSP: Wildcard Directive — `img-src … https:` (Medium → WARN, осознанный трейд-офф)

Картинки товаров/пользовательские вложения приходят с **произвольного https-хоста Grocy-инстанса, который пользователь конфигурирует в рантайме** (экран подключения, cookie/env) — список хостов заранее неизвестен, поэтому `img-src` не может быть конечным allowlist'ом хостов. Угроза от wildcard `img-src`: XSS через `<img>` не исполняет скрипт (не script-src); максимум — пиксель-трекинг/сетевой зонд на чужие хосты из браузера пользователя. Скольжение не критично: script-src остаётся `nonce + strict-dynamic` (XSS-вектор закрыт), connect-src `'self'` (данные наружу не утекут fetch'ем). Альтернатива — проксирование картинок через BFF (`/api/grocy/…`) — трейд-офф пропускной способности сервера; отклонён в пользу `https:`. Оформляется строкой 10055 WARN в zap-rules.tsv.

### 10055 CSP: style-src unsafe-inline (Medium → WARN, ограничение фреймворка)

Прод-CSP: `script-src 'self' 'nonce-…' 'strict-dynamic'` — скриптовый (XSS-релевантный) вектор закрыт nonce. `style-src 'self' 'unsafe-inline'` — следствие Next.js: инлайн-стили гидратации/критический CSS и style-атрибуты компонентов (Tailwind-мутации DOM через style) не подписываются nonce (фреймворк не проставляет nonce на style-теги). CSS-инъекция черезunsafe-inline style имеет существенно меньший вектор (украденные данные через attr-селекторы ограничены same-origin политикой connect-src 'self'). Dev-дополнительно: script-src unsafe-inline+unsafe-eval — HMR/React-refresh, только dev-стенд (зафиксировано HDR-3 в dast-отчётах). Оформляется строкой 10055 WARN.

### 10027 / 10109 / 10104 (Info)

10027 «Suspicious Comments» срабатывает на слова «from/select/where» в минифицированном JS-коде бандлов — ложное срабатывание на коде, не на комментариях разработчика (в проде карты кода не раздаются, SMAP-1 PASS). 10109 — констатация «современное SPA-приложение» (не уязвимость). 10104 — устойчивость ответов на User-Agent-фаззинг (все инстансы — вариации одного и того же 200/4xx, падений нет). Все три — INFO-шум реального сканера, в baseline не попадают (правило tsv не требуется).

## Отличие от #34 (когда ZAP был недоступен)

В #34 ZAP-правила эмулировались собственным DAST-сканером (dast-34.mjs, 129 тестов на цель). В #46 запущен настоящий ZAP 2.16.0 (скачан в песочницу, java 21) — quick-scan покрывает spider+passive+active; собственный DAST-46 (188 тестов) сохранён как надстройка (PAT-корпус, cookie-tamper, XFF-boundary — то, чего нет в правилах ZAP из коробки). Сверка: эмулированные правила #34 (10021/10015/10037/10096) дают те же вердикты, что и настоящий ZAP — методика #34 валидна.

## Артефакты

- scripts/zap-46.sh — обёртка запуска (java -jar … -quickurl … -quickout JSON, парсер site[].alerts)
- /tmp/ZAP_2.16.0/ — дистрибутив ZAP (235 МБ, вне проекта)
- /tmp/zap-{dev,prod}.json — сырые отчёты (копии: docs/project/security-qa-46/zap-{dev,prod}.json)
- zap-rules.tsv — дополнен строками 10055 (два обоснованных WARN)

# ZAP max-profile — итерация #68 «Фулл SAST/DAST, 0 vul» (RULES.md 7.3)

Дата: 2026-11-07 · ZAP 2.16.0 (daemon, API без ключа, 127.0.0.1:9095) · цель: прод standalone `http://127.0.0.1:3003` (env-пиннинг на мок Grocy `:9201`, zap-52-mock-grocy — никаких запросов на публичные инстансы).

## Конфигурация

- Политика **max-profile** (zap-54-configure.mjs): 79 активных правил (release + beta + alpha аддоны из маркетплейса), порог **Low**, сила **Insane** — каждому сканеру.
- Инъекции во все RPC-форматы (`TargetParamsEnabledRPC=127`: JSON/XML/multipart/GWT/GraphQL/JSON-RPC/CRS) + `AddQueryParam` + `ScanHeadersAllRequests`.
- Посев (zap-54-seed.mjs): спайдер + 31 GET-узел (BFF-API, PWA-файлы, deep-links, 404) + 3 POST/PUT-узла через прокси ZAP (origin-gate соблюдён) — дерево 74 узлов.
- Активный скан: **39 736 запросов**, FINISHED, ~7 минут.

## Итог: 0 реальных уязвимостей

| Класс | Правило | Уровень | Инстансов | Диспозиция |
|---|---|---|---|---|
| SQLi Time-Based | 40024 | **High** ×8 | 8 | **FP-класс с живым доказательством**: дельты 37–577 мс под параллельной INSANE-нагрузкой; `randomblob(1e7)` в реальном SQLite исполнялся бы секундами; дубли URL дают несовместимые дельты (106/37 мс — шум по определению); один инстанс сработал на СТАТИЧЕСКОМ `.js`-чанке. Контрольный замер на тихом сервере: пейлоад `randomblob(10MB)` → **13–15 мс, БЫСТРЕЕ базлайна** (24–191 мс) — исполнение исключено. BFF не имеет SQL-слоя (чистый HTTP-прокси до Grocy, zod на входах) |
| HTTP Only Site | 10106 | Medium | 1 | CI-стенд — plain HTTP localhost by design; прод терминирует TLS на reverse-прокси (README-DEPLOY) |
| ZAP Out of Date | 10116 | Low | 1 | Мета-инструментальная: ZAP запинен на 2.16.0 для преемственности с #46/#50/#52/#54 |
| Suspicious Comments | 10027 | Info | 7 | Слова-маркеры («query» и пр.) в webpack/turbopack-чанках Next.js — артефакты сборки без секретов |
| User-Controllable HTML Attr | 10031 | Info | 2 | Параметры deep-link НЕ отражаются в отданный HTML (маркер-проба DAST-68 G8: совпадений 0; RSC-пейлоад не несёт searchParams) — FP, conf Low |
| Session Mgmt Identified | 10112 | Info | 1 | `pantrify-conn` опознан как сессия — дескриптивно (это дизайн BFF) |
| Cookie Slack Detector | 90027 | Info | 1 | Cookie на GET /api/connection реально управляет ответом (source: cookie vs env) — сессия воплощена |
| Modern Web Application | 10109 | Info | 8 | SPA-эвристика — дескриптивно |

Сравнение с #54: находки-классы сузились — **исчезли** 10095 Backup File Disclosure (×122, тогда шум 429), 42 SVN Disclosure (×24), 20012 Anti-CSRF (×4), 90028 Insecure Method (Medium; в #68 метод-гвард proxy.ts закрывает и страницы — DAST-68: PATCH/PROPFIND → 405), 10038 CSP-статика (Medium; не сработал), 40046 SSRF (все приватные цели — 400 forbidden_target в scan-посеве). Диспозиции обновлены в `zap-rules.tsv` (+10027/90027/10112/10109, 40024 усилен живым замером).

## Живое доказательство FP-класса 40024 (тихий сервер, после скана)

```
baseline (?view=assets…):                    24–191 мс
randomblob(10000000) в entity-параметре:      13–15 мс  ← быстрее базлайна
static chunk + randomblob в query:             3.6 мс
```

Вывод: пейлоад не исполняется нигде (реальное исполнение 10 МБ blob ≈ секунды); алерты — тайминг-шум под нагрузкой скана. Класс закреплён за FP в `zap-rules.tsv` начиная с #52; #68 добавил контрольный замер как стандарт доказательства.

## Артефакты

- `zap-68-daemon.sh` — рестарт демона со щадящим heap (1g; 2g-вариант умер на старте скана при 4 Next-серверах в песочнице).
- Сырые алерты: `alerts.json` (рядом с этим отчётом).

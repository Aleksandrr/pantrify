# ZAP-отчёт — итерация #52 «OWASP ZAP: максимальный профиль» (RULES.md 7.3)

Дата: 2026-10-29 · скрипты: scripts/zap-52-{daemon.sh,configure.mjs,seed.mjs,status.mjs} · цель: прод standalone http://127.0.0.1:3001 (0.26.4 → фикс на 0.26.5).

## Методика — чем «максимальный профиль» отличается от прежних quick-scan'ов

| Параметр | #46/#50 (quick) | #52 (max) |
|---|---|---|
| Правила активного скана | дефолтный набор | **79 ВСЕ** (47 release + 27 beta + 5 alpha; аддоны ascanrulesBeta/ascanrulesAlpha доустановлены из маркетплейса ZAP) |
| Порог срабатывания | Medium | **Low** (рапортует даже слабые сигналы) |
| Сила атаки | Medium | **Insane** (максимальные векторные переборы) |
| Инъектируемые цели | дефолт | **все RPC-форматы** (JSON/XML/multipart/GWT/GraphQL/JSON-RPC/CRS, bitmask 127) + заголовки всех запросов + авто- query-параметры |
| Разведка | spider по корню | spider + **ручной посев 31 URL** (API BFF, PWA, deep-links, 404) + POST/PUT-узлы через прокси ZAP (JSON-тела под фаззингом, origin-gate под ударом) |
| Запросов за скан | ~1-2 тыс. | **~72 700** |

Три прогона: скан-1 (0.26.4, 72 729 запросов) → фикс → скан-2 верификация (69 707) → фикс-2 → финальный скан-3 (72 695). Сырые алерты: `zap-max-alerts-{scan1,scan2,final}.json`.

Стенд: GROCY_BASE_URL → **локальный мок Grocy** (scripts/zap-52-mock-grocy.mjs, 36 роутов, без рефлексии запросных данных) — Insane-фаззинг из ~73 тыс. запросов направлять на публичный demo.grocy.info неприемлемо; предмет аудита (наш BFF/SSR-код) при этом не меняется. RATE_LIMIT_PROXY_PER_5MINUTES поднят для стенда — лимитер сам по себе закрыт тестами DAST-46; PUBLIC_APP_URL нейтрален (https://pantrify.example.com, урок #50).

## Сводка по финальному скану

| Уровень | Алертов | Разбор |
|---|---|---|
| Critical/High (реальные) | **0** | — |
| Medium (реальные) | **0** | 10038+10055 на offline.html закрыты (см. ниже) |
| High 40024 SQLi SQLite ×13 | FP | тайминговый шум (см. ниже) |
| High 40046 SSRF ×1 | by-design | connection-probe (см. ниже) |
| Medium 10106 HTTP Only ×1 | диспозиция | CI-стенд plain HTTP; TLS на edge в проде |
| Info/Low прочие | шум | 10027/10031/10104/10109/10116 (диспозиции в zap-rules.tsv) |

Ворота RULES.md 7.3: **ПРОЙДЕНЫ** — цель выдержала 72 695 запросов без падений, 5xx от атак нет.

## Реальная находка и фикс (единственная)

**10038 Medium: CSP Header Not Set — `/offline.html`** (единственный HTML без CSP: страница из public/ исключена из nonce-матчера proxy.ts осознанно — статике негде взять per-request nonce; в quick-scan'ах не всплывала, т.к. spider не ходил в PWA-файлы — всплыла только с ручным посевом).

**Фикс (двухступенчатый, оба шага подтверждены ре-сканами):**
1. Шаг-1: статический CSP `default-src 'none'; style/script-src 'unsafe-inline'` → 10038 исчез, но скан-2 поднял 3 × 10055 Medium (unsafe-inline + отсутствие frame-ancestors/form-action, которые не наследуются от default-src).
2. Шаг-2 (итоговый): **hash-locked CSP** — onclick заменён инлайн-скриптом, хеши инлайн-блоков считаются в next.config.ts **из самого файла при каждой сборке** (`'sha256-…'` для style и script; + `base-uri/form-action/frame-ancestors 'none'`). Свойства: любое изменение offline.html автоматически пересчитывает хеши; переструктурированная страница (пропал блок) валит сборку громко; unsafe-inline исчез как класс; страница осталась самодостаточной для офлайн-показа (0 внешних запросов).
3. Живая проверка (Chromium, agent-browser): кнопка «Обновить» работает (location.reload), **0 CSP-violation в консоли, 0 ошибок**; корень приложения не задет. Скриншоты: scripts/iter52-offline-{page,hash-csp}.png.

## Диспозиции некодовых алертов

- **40024 SQL Injection SQLite (Time Based), High/Medium conf, ×8→13**: дельты времени ответа 8–992 мс при payloads `randomblob(1e6..1e9)`, исполнение которых заняло бы секунды; в BFF **нет SQL-слоя вообще** (чистый HTTP-прокси к Grocy). Классический FP тайминговых правил под нагрузкой скана на пороге Low. Скан-1: 38 мс против 22 мс базлайна на POST-фаззинге — шум узловой очереди.
- **40046 SSRF, High/Medium**: OAST-коллбек ZAP получил `GET /api/system/info` — probe соединения фетчит **публичные** URL, что и есть его функция (коннектор к серверу пользователя). Гард проверен в этом же скане: приватная цель (127.0.0.1) → 400 `forbidden_target`; наружу уходит только GET без кредов, 8 с таймаут, без редиректов, POST за origin-gate и rate-limit 10/мин. Дизайн задокументирован (security.md A01/A10, PAT-корпус #34).
- **10031 User Controllable HTML Attribute, Info/Low ×2**: маркерный тест `?id=ZAPMARKER777` — 0 отражений в отданном HTML (searchParams не сериализуются в SSR-разметку; роутер читает их на клиенте). FP.
- **10106 HTTP Only Site, Medium**: стенд CI — plain HTTP localhost; в проде TLS терминируется на реверс-прокси (README-DEPLOY).
- **10116 ZAP Out of Date, Low**: метасобытие инструмента — версия аудита запинена на 2.16.0 (преемственность с #46/#50).
- **10027/10109/10104** — прежний шум #46/#50 (минифицированные бандлы, констатация SPA, устойчивость к UA-фаззингу ×133 узлов).

## Артефакты

- scripts/zap-52-daemon.sh — демон (API :9095, double-fork)
- scripts/zap-52-configure.mjs — политика max-profile: 79 правил, enableAll, Low/Insane по-сканерно, верификация состояния
- scripts/zap-52-seed.mjs — спайдер + посев 31 URL + POST/PUT-узлы сырым сокетом через прокси ZAP
- scripts/zap-52-status.mjs — монитор прогресса
- scripts/zap-52-mock-grocy.mjs — локальный Grocy-мок (36 роутов, без рефлексии)
- docs/project/security-qa-52/zap-max-alerts-{scan1,scan2,final}.json — сырые алерты трёх прогонов
- zap-rules.tsv — 10038 → PASS; новые строки 10106/10031/40024/40046/10116

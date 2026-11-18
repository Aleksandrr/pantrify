# Модель безопасности

## Границы доверия

1. **Браузер ↔ BFF** (same-origin): ввод пользователя (формы, URL подключения) — недоверенный, валидируется zod на обеих сторонах.
2. **BFF ↔ Grocy**: ответы Grocy — внешние данные, парсятся zod-схемами перед использованием (fail-secure: невалидный ответ = ошибка, а не «лучше угадать»).
3. **Cookie подключения** (httpOnly, Secure, SameSite=Strict, зашифрована AES-256-GCM) — единственное состояние с секретом; ключ API никогда не попадает в JS-контекст, localStorage не используется для секретов.

## Реализованные митигации (OWASP Top 10:2025)

| Код | Митигация в проекте |
|-----|---------------------|
| A01 Broken Access Control | BFF deny-by-default: без валидного конфига — 503, проксирование невозможно; cookie SameSite=Strict + **origin-гейт на мутациях** (итерация #33: Sec-Fetch-Site/Origin-проверка на POST/PUT/DELETE обоих роутов — кросс-сайт «simple request» (PAT CSRF, text/plain без preflight) не мутирует подключение; 403 forbidden_origin до чтения тела); метод-allowlist GET/POST/PUT/DELETE; **SSRF-гвард приватных целей** (итерация #34, публичный контур: POST /api/connection отклоняет IANA special-purpose v4/v6-диапазоны — loopback/private/link-local+метаданные 169.254.169.254/CGNAT/TEST-NET/reserved, v4-mapped/v4-translated — плюс DNS-резолв всех адресов hostname; 400 forbidden_target ДО probe; env-цель — доверенная граница деплойера) |
| A02 Security Misconfiguration | Security-заголовки (CSP, X-Frame-Options=DENY, Referrer-Policy, X-Content-Type-Options, Permissions-Policy, COOP) в next.config; отладка только в dev; CSP с per-request nonce + `strict-dynamic` для script-src в прод-сборке (`src/proxy.ts` — с #48 конвенция Next 16, без unsafe-inline); **#50: `img-src 'self' blob: data:` без wildcard** (все картинки Grocy — через same-origin BFF), **style-src сплит: `'self'` + `style-src-attr 'unsafe-inline'`** (инлайн <style>-элементы заблокированы — прод-CSS внешний с nonce; style-атрибуты React/Radix разрешены); `poweredByHeader: false` (X-Powered-By не отдаётся); закрытие находок ZAP #46 подтверждено живым re-scan ZAP 2.16.0 — 0 Medium/Low (`docs/project/security-qa-50/`); **#52: ZAP максимальный профиль (79 правил Low/Insane, все RPC-инъекции, ~73 тыс. запросов × 3 прогона): offline.html получил hash-locked CSP** (default-src 'none' + sha256 инлайн-блоков из файла при сборке + base-uri/form-action/frame-ancestors 'none' — без unsafe-inline как класса); 0 реальных уязвимостей, находки-диспозиции в zap-rules.tsv (`docs/project/security-qa-52/`); корс-заголовки не выставляем (same-origin) |
| A03 Supply Chain | lock-файл коммитится; `bun pm audit`/`npm audit` = 0 vulns в воротах; SBOM (CycloneDX) генерируется скриптом из lock-файла на релиз; базовый образ пинится по digest |
| A04 Cryptographic Failures | API-ключ Grocy — AES-256-GCM в cookie, ключ шифрования в env `SESSION_SECRET` (не в коде/логах); TLS к Grocy; http допускается только для LAN-инстансов (осознанный выбор владельца, фиксируется в UI предупреждением) |
| A05 Injection | zod-валидация всех входов; React экранирует вывод; URL подключения нормализуется (без userinfo, без фрагментов); CSV-экспорт нейтрализует формулы (ведущие `= + - @`/таб/CR → апостроф, итерация #30 по PAT CSV Injection; XLSX безопасен конструктивно — inline-строки `<is><t>` без `<f>`); Grocy-HTML санитизируется DOMPurify до `dangerouslySetInnerHTML` (итерация #31: on*-хендлеры/script/javascript:-URI/style вырезаны, ссылки — target=_blank+noopener; 40 негативных PAT-тестов) |
| A06 Insecure Design | Границы доверяния описаны; fail-secure BFF; угроза SSRF на BFF осознана и принята (single-tenant, вводит владелец): only http/https, no redirects, таймаут 15с, лимит тела запроса И ответа 5 МБ (итерация #30) |
| A07 Authentication Failures | Собственной аутентификации нет — делегировано Grocy (API-ключ/сессия); 401 от Grocy → экран подключения; N/A для самописных протоколов; **rate limiting** (итерация #34: connection 10/мин и proxy 600/5 мин на клиента — брутфорс-оракул probe задушен квотой до первого исходящего запроса; 429+Retry-After+no-store, без форвардинга; env-ручки) |
| A08 Software or Data Integrity Failures | SHA256 релизных архивов (SHA256SUMS.txt); lock-файл; десериализация только через zod (никаких eval/Function) |
| A09 Logging & Alerting Failures | BFF логирует метод/путь/статус/длительность — без тел и ключей (контроль LOG-NO-SECRETS, итерация #34); клиентские ошибки — через error boundary, без PII; rate limiting как защита от исчерпания ресурсов (A09-DoS-грань) |
| A10 Mishandling of Exceptional Conditions | Ошибки наружу — нормализованный JSON без стека; таймауты (AbortController) и лимит размера на прокси; error boundary на вьюхах |

## dangerouslySetInnerHTML — инвентарь осознанных мест (итерация #31)

До итерации #30 этот файл заявлял «dangerouslySetInnerHTML отсутствует/запрещён линтом» — декларация протухла; #30 заменила её честным инвентарём, #31 закрыла два из трёх мест санитизацией DOMPurify (L3 одобрено человеком):

| Файл | Источник HTML | Вердикт |
|------|---------------|---------|
| `src/modules/household/rich-text.tsx` | описания дел/оборудования/батарей из Grocy | **санитизировано** DOMPurify (`sanitizeGrocyHtml`, итерация #31): on*-хендлеры, `<script>`/`<iframe>`, `javascript:`-URI, инлайн-стили и DOM-clobbering вырезаны до рендера; ссылки получают `target=_blank rel=noopener noreferrer` (табнаббинг); fail-secure фолбэк без DOM |
| `src/modules/recipes/recipe-detail.tsx` | описания рецептов из Grocy | тот же вердикт — санитизировано DOMPurify |
| `src/modules/assets/qr-label.tsx` | SVG из `uqr` renderSVG по строго валидированному пейлоуду `kladovaya://asset/<slug>/<id>` | safe-by-construction: недоверенный ввод в строку SVG не попадает (санитизация не требуется) |

## SAST/DAST-сканеры (RULES.md 7.2/7.3)

- `scripts/sast-31.mjs` (#31) → `sast-33` → `sast-34` → `sast-46` → `sast-54` → `sast-68` → **`scripts/sast-70.mjs` (актуальная — контрольный re-audit стека 0.28.15 после обновлений #69, все 102 контроля #68 as-is)**: статический скан — всё наследие #31–#54 (DOM-XSS-стоки с классификацией санитизации, динамический код, tabnabbing, секреты, CSV-формулы, лимиты BFF, command/SQL/proto/postMessage/CORS/redirect-паттерны, eslint-plugin-security/semgrep/gitleaks-методики, SSRF/RateLimit/XFF/cookie-крипто публичного контура, демо-киоск, CSP-пиннинг, серверный гейт входа) + NEW #68: **ZOMBIE-FILE** (граф импортов от точек входа — волна песочницы №9 занесла в релиз 0.28.13 rogue GET /api «Hello, world!» и 27 мёртвых модулей, включая легаси middleware.ts, ронявший dev/build; все удалены, контроль регрессит это), **API-ROUTE-ALLOWLIST** (инвентарь роутов строго {connection, grocy/[...path]}), харднинг читателей XLSX/CSV (лимиты файла/entry/total/строк/колонок/ячейки, DTD/billion-laughs, zip-бомбы declared/actual, отсутствие исполнения формул), **SAFE-HREF-COVERAGE** (каждый динамический href с данными Grocy/импорта — через isSafeHref либо same-origin-относительную конструкцию /api/grocy/files/… с кодированием сегмента), экспорт всех полей с нейтрализацией формул (inline <is><t> без <f>, FORMULA_PREFIXES), импорт-валидация (доверенные ключи присваивания — прото-заголовки unmapped, isSafeHref на link-значениях, гигиена ячеек, PAT-батарея в тестах). Итог #68: 0 C/H/M, 102/102 контролей, 0 сломанных; находка ReDoS-класса закрыта в коде (`\d+\.?\d*` → `\d+(?:\.\d*)?` — измерено 535 мс → 0 мс на ячейке 32 767 симв., scripts/redox-bench.mjs, регрессионный тест). Отчёт #68: docs/project/security-qa-68/sast-report.md; re-audit #70 — docs/project/security-qa-70/sast-report.md (0 C/H/M, 102/102, те же 12 LOW + 2 INFO диспозиции — регрессий поверхности от 13 пакетов обновлений нет).
- `scripts/dast-31.mjs` → `dast-33` → `dast-34` → `dast-46` → `dast-54` → `dast-68` → **`scripts/dast-70.mjs` (актуальная — re-audit 0.28.15, все серии #68 as-is)**: динамический прогон против живой сборки — всё наследие #31–#54 (PAT-корпус живьём, WSTG v4.2, ZAP active/passive-методики, SSRF-пробник с доказательным слушателем, rate-limit, cookie-tamper, XFF-boundary, KIOSK/LOGIN-GATE/METHOD-GUARD) + NEW #68: **ROGUE-API-серия** (GET /api → 404 — динамический инвариант «руже́йных эндпоинтов не существует»; веер /api/{health,status,version,config,debug,metrics,admin,user,test,route}; живость легитимного контура BFF). Итог #68: 215 тестов × 2 цели (dev :3000 / прод standalone :3001), 0 FAIL; re-audit #70: 210 × 2 цели (0 FAIL, 17/15 INFO) — тот же инвентарь, дельта = условные kiosk-тесты стенда. Клиентская поверхность #55–#67 (импорт/экспорт XLSX, safe-href, ReDoS-фикс) HTTP-эндпоинтов не добавила — закрыта SAST-68 и 830+ юнит/интеграционных тестов. Отчёты #68: docs/project/security-qa-68/dast-report-{dev,prod}.md; #70 — docs/project/security-qa-70/dast-report-{dev,prod}.md.
- `scripts/zombie-scan.mjs` (#68, быстрый аудит дерева): достижимость всех ts/tsx в src/ от точек входа (app/**, proxy.ts, instrumentation, i18n) по графу импортов — детектор волн зомби-файлов песочницы (восстанавливают удалённые модули из снапшота; волна №9 частично пролезла в коммит релиза 0.28.13). Полный контроль — ZOMBIE-FILES-NONE в sast-68.mjs.
- `scripts/redox-bench.mjs` (#68): замер языка-эквивалентности и бэктрекинга числовых регэкспов — обоснование линеаризации формы числа.
- **ZAP 2.17.0** (#70 — обновление сканера по обещанию #69; ранее 2.16.0 в #46/#50/#52/#54/#68): max-profile — 80 правил (release+beta+alpha) Low/Insane, все RPC-инъекции + заголовки, посев (спайдер + 31 GET + 3 POST/PUT через прокси), активный скан 84 924 запроса на прод standalone :3003 с env-пиннингом на мок Grocy :9201 — **0 реальных уязвимостей**: 17×High 40024 SQLi-TB = FP-класс с контрольным замером на тихом сервере (randomblob(1e8) → avg 10 мс против базлайна 16 мс — быстрее базлайна, SQL-слоя в BFF нет); 90028 ×35 = allow-эхо Next-роутера (верб-allowlist BFF by design, CORS-заголовков нет, чужой Origin → 403 живьём); 42 ×24 SVN-FP; 20012 ×1 origin-gate+SameSite; NEW 10104 (Info-шум UA-фаззера 2.17.0). Дельта классов против #68 — поведение правил новой версии сканера, не приложения. Отчёт: docs/project/security-qa-70/zap-report.md + alerts.json.
- Payload-корпус (7.1): [PayloadsAllTheThings](https://github.com/swisskyrepo/PayloadsAllTheThings), скачивается вне репозитория: `mkdir -p security && curl -sL https://codeload.github.com/swisskyrepo/PayloadsAllTheThings/tar.gz/refs/heads/master | tar -xz -C security --strip-components=1` (каталог `security/` в .gitignore/eslint-ignores; песочница затирает его при перезапуске сессии — перекачать перед прогоном сканеров).
- Диспозиция dev-зависимостей (#68, перепроверено #69 на eslint 10.14.0 / eslint-config-next 16.4.5): полный `npm audit` — 10 moderate, все в цепочке линтера (@eslint/config-array ≥0.23.0 / typescript-eslint * / minimatch 7–11 ReDoS-класс, dev-transitive). Advisories покрывают ВСЕ текущие мажор-линии: npm-«фикс» = даунгрейд eslint→9.39.5 и eslint-config-next→15.5.29, несовместимый с Next 16 — принят как dev-only митигация. Векторы требуют недоверенные glob-паттерны в конвейере — отсутствуют. Прод-поверхность не затронута.
- Диспозиция picomatch-chain (#70, NEW 2026-11-17): advisory GHSA-fc5q-39xc-vjpf (ReDoS single-branch repeated extglobs; published 2026-10-19, DB-обновление 2026-11-17 вскрыл его в `npm audit --omit=dev`) — 2 high: picomatch ≤4.0.7 (ВСЕ версии, фикса не существует: first_patched null) + @parcel/watcher ≥2.5.4 через зависимость. Цепочка в npm-«prod»-closure: next-intl@4.14.9 объявляет @parcel/watcher как обычную зависимость (инструментарий), но: (а) **в поставку не входит** — Next standalone трейсит фактические импорты, инвентарь рантайма = 11 пакетов (@img/@next/@swc/client-only/detect-libc/next/react/react-dom/semver/sharp/styled-jsx), picomatch/@parcel отсутствуют; src/ не импортирует ни то ни другое; Docker runtime-stage копирует только standalone; (б) вектор ReDoS = недоверенный glob-ПАТТЕРН на вызове picomatch — в рантайме вызовов нет (пакета нет). Принято как документированная митигация с доказательством инвентаря поставки; перетрясти next-intl (4.15.1 всё равно тянет @parcel/watcher ^2.4.1) — бессмысленно. Перепроверять на каждом аудите: при выходе фикса picomatch — bump и закрытие.

## Секреты

- Хранятся только в env: `GROCY_BASE_URL`, `GROCY_API_KEY`, `SESSION_SECRET`. Коммитится лишь `.env.example` без реальных значений (исключение добавлено в .gitignore).
- Утечка секрета = инцидент: немедленное сообщение человеку, ротация (RULES.md 7.4).

## Самоаудит перед релизом

Заполняется в момент релиза (итоговые статусы по каждой категории, включая N/A с обоснованием) — см. раздел «Самоаудит релиза» внизу файла.

## Самоаудит релиза 0.1.0 build 1 (2026-10-17)

| Код | Категория | Статус | Детали |
|-----|-----------|--------|--------|
| A01 | Broken Access Control | ✅ | BFF deny-by-default (503 без конфига); SameSite=Strict на мутационной cookie; метод-allowlist GET/POST/PUT/DELETE; IDOR неприменим (объекты — на стороне Grocy, фронт без собственной авторизации); исходящие запросы только к сконфигурированному URL |
| A02 | Security Misconfiguration | ✅ | CSP/XFO/Referrer-Policy/Permissions-Policy/COOP в next.config; отладка только dev; CORS не открываем (same-origin); CSP script-src 'unsafe-inline' — известное ограничение встроенного бутстрапа Next (без nonce-middleware) — в планах ужесточения (docs/plans) |
| A03 | Supply Chain Failures | ✅ | `npm audit --omit=dev` = **0 уязвимостей**; bun.lock коммитится; базовый образ пинится digest'ом; SBOM CycloneDX (677 компонентов) в релизе; CI-гейт аудита. Отклонение: 5 high в dev-зависимостях линтера (braces→eslint-config-next) — фикса не существует (уязвимы все версии braces), вектор требует недоверенные glob-паттерны, которых нет в конвейере; принято как dev-only митигация (RULES.md 4.2) |
| A04 | Cryptographic Failures | ✅ | API-ключ — AES-256-GCM в httpOnly-cookie, ключ шифрования в env; TLS к Grocy; http для LAN — осознанный выбор владельца (предупреждение в UI) |
| A05 | Injection | ✅ | zod на всех внешних входах; React экранирует вывод; dangerouslySetInnerHTML отсутствует (grep-проверка); URL нормализуется (no userinfo/scheme-инъекций); прокси параметризован |
| A06 | Insecure Design | ✅ | Границы доверия задокументированы; fail-secure (при невалидном ответе/cookie — ошибка, не «угадать»); SSRF-поверхность BFF осознана и принята (single-tenant, ввод владельцем): только http/https, no redirects, таймаут 15с, лимит 5МБ |
| A07 | Authentication Failures | ✅/N/A | Собственной аутентификации нет — делегировано Grocy; 401 → экран подключения; самодельных протоколов нет |
| A08 | Software or Data Integrity Failures | ✅ | SHA256 релизных архивов (SHA256SUMS.txt); lock-файл frozen в Docker/CI; десериализация только zod |
| A09 | Logging & Alerting Failures | ✅ | BFF логирует метод/путь/статус/длительность без тел и ключей; ошибки клиента — граничные, без стека наружу; alerting — на стороне эксплуатации (runbook) |
| A10 | Mishandling of Exceptional Conditions | ✅ | Ошибки наружу — нормализованный JSON; таймауты/лимиты на прокси; error boundary на вьюхах; stack-трейсы Grocy (error_details) клиентом не рендерятся — только error_message |

**Payload-тесты (RULES.md 7.1)**: инъекции схемы URL (ftp/file/javascript/userinfo — tests/unit/grocy-config.test.ts), XSS-поверхность — отсутствие dangerouslySetInnerHTML + экранирование React, CSRF — SameSite=Strict + same-origin fetch, path traversal — неприменим (нет файлового API наружу), открытые редиректы — отсутствуют (редиректов нет).

**Проверки не проводились / ограничение**: активный DAST (OWASP ZAP full/active) и semgrep/gitleaks в песочнице не запускались — инструментов нет (нет docker/pip-пакетов). Компенсировано: payload-негативные юнит-тесты, ручная проверка заголовков/CSP, аудит зависимостей, типизированные границы. С итерации #2 пассивный DAST закреплён в CI: OWASP ZAP baseline (docker, `zap-rules.tsv`) по собранному приложению — FAIL-правила ломают гейт, WARN собираются в артефакт `zap-baseline-report` (`.github/workflows/ci.yml`).

## Самоаудит релиза 0.2.0 build 1 (2026-10-17)

| Код | Категория | Статус | Детали |
|-----|-----------|--------|--------|
| A01 | Broken Access Control | ✅ | Без изменений 0.1.0: deny-by-default BFF, SameSite=Strict, метод-allowlist. Новых эндпоинтов нет — очередь офлайн живёт целиком на клиенте (IndexedDB), не расширяя серверную поверхность |
| A02 | Security Misconfiguration | ✅ | Ужесточено против 0.1.0: CSP script-src теперь per-request nonce + `strict-dynamic` (prod), `unsafe-inline` для скриптов — только dev; прод-сборка проверена вживую (страница работает, console без CSP-нарушений). ZAP baseline в CI: FAIL на 10021 (nosniff), WARN-политика задокументирована в `zap-rules.tsv` |
| A03 | Supply Chain Failures | ✅ | `npm audit --omit=dev` = 0 уязвимостей (проверено при релизе); SBOM CycloneDX (704 компонента); digest-pin базового образа; dev-only braces (см. 0.1.0) — без изменений |
| A04 | Cryptographic Failures | ✅ | Без изменений: AES-256-GCM cookie, SESSION_SECRET в env |
| A05 | Injection | ✅ | Новая поверхность — очередь офлайн: строки очереди валидируются zod-схемой при каждом чтении (битые — discard), executors параметризованы, ничего не интерпретируется |
| A06 | Insecure Design | ✅ | Офлайн-очередь спроектирована fail-safe: сетевая ошибка останавливает проход синка (строки остаются), серверное отклонение не удаляет строку (attempts/lastError видны пользователю), строки переразрешаются свежим GET перед мутацией |
| A07 | Authentication Failures | ✅/N/A | Без изменений: делегировано Grocy |
| A08 | Software or Data Integrity Failures | ✅ | IndexedDB-очередь: zod-граница на строках при чтении и на операциях при исполнении (unknown kind → discard); SHA256 архивов релиза |
| A09 | Logging & Alerting Failures | ✅ | Без изменений; тосты синка не содержат PII |
| A10 | Mishandling of Exceptional Conditions | ✅ | Регрессия networkMode закрыта тестом (мутация не зависает молча при офлайне); исполнение очереди изолирует сетевые/серверные ошибки по классам |

## Самоаудит релиза 0.13.0 (2026-10-20)

| Код | Категория | Статус | Детали |
|-----|-----------|--------|--------|
| A01 | Broken Access Control | ✅ | Без изменений 0.12.0: deny-by-default BFF, права Grocy гейтят UI-действия; новые мутации (инлайн-создание товара, инструкции оборудования) идут через те же проверенные эндпоинты с серверными гейтами Grocy |
| A02 | Security Misconfiguration | ✅ | CSP nonce+strict-dynamic в проде (проверено на сборке 0.13.0); новых эндпоинтов BFF нет |
| A03 | Supply Chain Failures | ✅ | Новых зависимостей НОЛЬ (графики — собственный CSS/SVG, без chart-библиотек); `npm audit --omit=dev` = 0; SBOM 704 |
| A04 | Cryptographic Failures | ✅ | Без изменений: AES-256-GCM cookie |
| A05 | Injection | ✅ | Загрузка PDF инструкций: raw-байты через существующий PUT /files (Content-Type octet-stream, имя b64, без интерпретации); файл инпут ограничен accept=application/pdf; размер — лимит BFF 5 МБ |
| A06 | Insecure Design | ✅ | Manual-flow: строка пишется до файла (как аватар) — отказ загрузки оставляет консистентную ссылку отсутствующей (404 картинки-фолбэк), удаление старого файла — после успешной PUT |
| A07 | Authentication Failures | ✅/N/A | Делегировано Grocy |
| A08 | Software or Data Integrity Failures | ✅ | zod-границы без изменений; SHA256 архивов |
| A09 | Logging & Alerting Failures | ✅ | Без изменений |
| A10 | Mishandling of Exceptional Conditions | ✅ | Обнаружено и задокументировано: demo.grocy.info /stock/log может отдавать 200+text/html+пусто — клиент показывает «неожиданный формат» с retry (gotchas №38), MSW-тесты журнала независимы от стенда |

## Самоаудит релиза 0.25.4 (2026-10-23) — SAST/DAST-аудит по PayloadsAllTheThings (RULES.md 7.1–7.3)

| Код | Категория | Статус | Детали |
|-----|-----------|--------|--------|
| A01 | Broken Access Control | ✅ | DAST: 15 traversal-векторов (все формы кодирования dot-segments, включая смешанное `.%2e` — расхождение парсеров) — ни один не покидает /api-пространство Grocy (Next 308/404-нормализация + encodeURIComponent сегментов); host-override через путь невозможен (4 теста); deny-by-default 503 покрыт интеграционным тестом; IDOR неприменим (объекты в Grocy) |
| A02 | Security Misconfiguration | ✅ | 6 security-заголовков на месте (тест); CORS-заголовки отсутствуют и не отражают чужой Origin (2 теста); TRACE — 500 на уровне фреймворка (Next метод не поддерживает, тело — стандартная страница без внутренностей; INFO); x-powered-by — известный WARN (снимается на edge) |
| A03 | Supply Chain Failures | ✅ | npm audit --omit=dev 0 vulns; SBOM 636; PAT-корпус вне репозитория (security/ в .gitignore и eslint-ignores) |
| A04 | Cryptographic Failures | ✅ | Без изменений: AES-256-GCM cookie, SESSION_SECRET в env; DAST: Set-Cookie HttpOnly+SameSite=Strict+Path+Max-Age (Secure — по TLS-ребёнку: dev http отсутствует, прод x-forwarded-proto https ставит); ключ не возвращается из /api/connection (3 теста) |
| A05 | Injection | ✅ | CSV-формулы нейтрализованы (фикс итерации #30: апостроф-префикс ведущих `= + - @`/таб/CR; 6 регрессионных PAT-тестов); XSS-рефлексии нет (3 теста: путь/query/SSR-HTML); dSIH — 3 осознанных места (инвентарь выше), CSP блокирует инлайн-исполнение |
| A06 | Insecure Design | ✅ | BFF: лимит ТЕЛА запроса 5 МБ добавлен (фикс #30: 413 до форвардинга; регресс DAST SIZE-1 413+нет x-grocy-status + интеграционный тест 413/не-форвардится); SSRF-фильтр схем/userinfo/фрагментов — 8 негативных тестов PASS; IP-кодировки (decimal/hex/octal 127.0.0.1) допускаются осознанно — экран подключения вводит владелец (threat-модель выше) |
| A07 | Authentication Failures | ✅/N/A | Без изменений: делегировано Grocy |
| A08 | Software or Data Integrity Failures | ✅ | Без изменений: zod-границы, SHA256 архивов |
| A09 | Logging & Alerting Failures | ✅ | BFF-логи фиксируют факт 413 без тел; формат логов не расширялся |
| A10 | Mishandling of Exceptional Conditions | ✅ | Ошибки BFF — нормализованный JSON; таймауты/лимиты теперь с обеих сторон прокси |

**Итог сканеров**: SAST — 3 находки, все dSIH с ручной классификацией «осознанный дизайн» (инвентарь выше), 19/19 позитивных контролей зелёные (CSV-нейтрализация и request-cap закрыты фиксами). DAST — 56 тестов, 0 FAIL, 8 INFO (известные/задокументированные: dev-CSP unsafe-inline для HMR, x-powered-by, TRACE-500 фреймворка, IP-кодировки, Secure-флаг в dev-http, скаффолд /api «Hello, world!», sw.js by-design, дубли-параметры). Критичных и high — 0: ворота 2.2 №6 (SAST) и №7 (DAST) пройдены.

**Докá-дрейф закрыт**: прежние декларации «dangerouslySetInnerHTML отсутствует/запрещён линтом» (0.1.0) заменены честным инвентарём 3 мест с обоснованием доверия; ограничение «активный DAST не запускался — инструментов нет» снято: собственные сканеры sast-30/dast-30 выполняются локально на живой сборке, ZAP-baseline остаётся в CI.

## Самоаудит релиза 0.25.5 (2026-10-23) — DOMPurify-санитизация + сокращение поверхности (RULES.md 7.7)

| Код | Категория | Статус | Детали |
|-----|-----------|--------|--------|
| A01 | Broken Access Control | ✅ | Сокращение поверхности: скаффолд-роут `/api` «Hello, world!» (create-next-app) удалён по L3-одобрению — DAST DISC-API-ROOT инвертирован и PASS (404 живьём); остальное без изменений #30: deny-by-default BFF, SameSite=Strict, метод-allowlist, IDOR N/A (объекты в Grocy) |
| A02 | Security Misconfiguration | ✅ | Без изменений #30: 6 security-заголовков (HDR-1 PASS), CSP nonce+strict-dynamic в проде; CORS-заголовков нет (CORS-1/2 PASS); x-powered-by — известный INFO |
| A03 | Supply Chain Failures | ✅ | Новые зависимости: dompurify 3.4.17 (prod, L3 одобрён) + jsdom 30.1.3 (dev-only, для PAT-тестов — happy-dom ломает обход DOMPurify); `npm audit --omit=dev` = 0 vulns; SBOM перегенерирован; lock-файлы синхронизированы |
| A04 | Cryptographic Failures | ✅ | Без изменений: AES-256-GCM cookie, SESSION_SECRET в env; dompurify не касается криптоконтура |
| A05 | Injection | ✅ | **Усилено**: Grocy-HTML (описания дел/оборудования/батарей/рецептов) санитизируется DOMPurify до dSIH — on*-хендлеры, script/iframe/object/embed/base, javascript:/vbscript:/data:text/html-URI, инлайн-стили, DOM-clobbering, mXSS-мутации вырезаны; ссылки — target=_blank+noopener noreferrer (табнаббинг); 40 негативных PAT-тестов (jsdom) + верификация в Chromium (agent-browser); SAST: 0 medium по dSIH (было 3), контроль DSIH-SANITIZED зелёный |
| A06 | Insecure Design | ✅ | Fail-secure обёртка sanitizeGrocyHtml: без DOM (SSR) — экранирование в текст, не fail-open sanitize; кэш знаний docs/lib/dompurify (гоччи окружений) |
| A07 | Authentication Failures | ✅/N/A | Без изменений: делегировано Grocy |
| A08 | Software or Data Integrity Failures | ✅ | Без изменений: zod-границы, SHA256 архивов; dompurify запинен в bun.lock |
| A09 | Logging & Alerting Failures | ✅ | Без изменений; санитайзер в логи ничего секретного не пишет |
| A10 | Mishandling of Exceptional Conditions | ✅ | Без DOM DOMPurify не бросает — ветка isSupported покрывает отказ экранированием; SSR-гидрация громко сигнализирует (mismatch), а не молчит |

**Итог сканеров #31**: SAST — 5 находок, все LOW (3 dSIH-стока санитизированы DOMPurify + qr-label safe-by-construction + упоминание в комментарии sanitize-html.ts), 0 critical/high/medium, 22/22 позитивных контролей. DAST — 56 тестов, 0 FAIL, 7 INFO (DISC-API-ROOT перешёл из INFO в PASS — роут удалён). Ворота 2.2 №6 (SAST) и №7 (DAST) пройдены с усилением против #30.

## Самоаудит релиза 0.25.7 (2026-10-23) — методики SAST/DAST по отраслевым стандартам (итерация #33)

| Код | Категория | Статус | Детали |
|-----|-----------|--------|--------|
| A01 | Broken Access Control | ✅ | **Усилено**: DAST-находка CT-1 (req.json() парсит тело независимо от Content-Type → CSRF «simple request» по PAT CSRF «JSON POST - Simple Request»: text/plain без preflight мог перенастроить подключение жертвы drive-by — SameSite=Strict защищает cookie в транзите, но не мешает свежему Set-Cookie) закрыта **origin-гейтом** `src/lib/http-origin-guard.ts`: Sec-Fetch-Site (same-origin/same-site/none — доверены) + Origin-сверка с Host (host-часть — за TLS-ребёнком схемы расходятся legitimately); Origin: null и cross-site — 403 forbidden_origin до чтения тела/форвардинга; не-браузерные клиенты без заголовков — проходят (совместимость). POST/PUT/DELETE BFF + POST/DELETE connection; 9 юнит-тестов + 4 интеграционных + 5 DAST-тестов живьём (ORIG-1..5: evil-Origin 403, cross-site 403, same-origin 200, DELETE 403, BFF-мутация не форвардится). Прочее без изменений: deny-by-default, метод-allowlist, IDOR N/A |
| A02 | Security Misconfiguration | ✅ | DAST-33: 6 security-заголовков (HDR-1); **двуцелевой прогон**: dev (CSP unsafe-inline/eval — HMR, INFO) и прод standalone :3001 — CSP nonce+strict-dynamic БЕЗ unsafe (HDR-3 PASS), source maps 404 (SMAP-1 PASS); verb tampering нейтрален (VT-1..4: X-HTTP-Method-Override/X-Method-Override/X-HTTP-Method/_method не меняют исходящий метод — BFF конструирует запрос по реальному методу, заголовки клиента не копируются); Host/X-Forwarded-Host/X-Original-URL/X-Rewrite-URL игнорируются (HOST-1..5); x-powered-by — известный INFO |
| A03 | Supply Chain Failures | ✅ | Новых зависимостей 0 (фикс — чистый код); `npm audit --omit=dev` = 0 vulns; SBOM 672 без изменений |
| A04 | Cryptographic Failures | ✅ | SAST-33: WEAK-CRYPTO-NONE (md5/sha1/des/rc4/aes-128/rejectUnauthorized:false отсутствуют; cookie aes-256-gcm, nonce CSP crypto.randomUUID, IV randomBytes); PSEUDO-RANDOM: оба Math.random — не криптоцели (имена файлов, паритет RandomString() Grocy), CRYPTO-USE-UUID зелёный; CKE-7: Secure-флаг через x-forwarded-proto https — прод-ветка верифицирована живьём |
| A05 | Injection | ✅ | SAST-33: REGEXP-LITERAL-ONLY (new RegExp из переменных — 0, ReDoS-поверхности нет) + REGEXP-NO-CATASTROPHIC (эвристика вложенных квантификаторов — 0); JSON-robustness DAST: дубли ключей не обходят фильтр схем (JSON-2), массив/глубина/обрезанный JSON — 400 без 500; XSS-рефлексии нет (4 теста: путь/query/SSR-HTML/JSON-ошибка); XLSX-INLINE-STRINGS, CSV-FORMULA-NEUTRALIZED — зелёные |
| A06 | Insecure Design | ✅ | Origin-гейт спроектирован fail-secure: неизвестный/отсутствующий Sec-Fetch-Site при ЯВНОМ чужом Origin — блок; оба заголовка отсутствуют — допуск не-браузерных клиентов (документированный трейд-офф совместимости); GET не гейтится (read-only); гочча happy-dom (теряет заголовки Request) поймана и закэширована — тесты гейта под jsdom |
| A07 | Authentication Failures | ✅/N/A | Без изменений: делегировано Grocy |
| A08 | Software or Data Integrity Failures | ✅ | SAST-33: ENV-CLIENT-SURFACE — только NEXT_PUBLIC_APP_VERSION в клиентских модулях, серверные env за server-only; BUFFER-MODERN (new Buffer/noAssert — 0); SHA256 архивов релиза |
| A09 | Logging & Alerting Failures | ✅ | BFF-логи без тел/ключей; тайминг-сравнений секретов нет (TIMING-COMPARE — 2 INFO с разбором: username/password URL-поля и тернарник источника — не секреты, ключ передаётся заголовком в Grocy, не сравнивается локально) |
| A10 | Mishandling of Exceptional Conditions | ✅ | DAST-33 ERRH-серия: 8KB query, 8KB header, глубокий JSON, text/plain, multipart, обрезанный JSON — всё < 500 (400/413/200); FS-NONE-IN-APP (node:fs в src/ отсутствует — файловая система сервера недоступна из кода приложения) |

**Итог сканеров #33**: SAST — 12 находок (0 critical/high/medium, 10 LOW + 2 INFO, все — классифицированные дSIH/PSEUDO-RANDOM-NONCRYPTO/DOC-COOKIE-UI/TIMING-разбор), **31/31 позитивных контролей** (было 22) — расширение на 9 классов eslint-plugin-security/semgrep/gitleaks без единой находки выше LOW. DAST — **104 теста × 2 цели** (dev :3000 — 0 FAIL/14 INFO; прод standalone :3001 — 0 FAIL/12 INFO), 9 новых групп по ZAP/WSTG-методике; находка CT-1 (CSRF) закрыта в той же итерации фикс+тесты. Ворота 2.2 №6/№7 пройдены с усилением против #31 по каждой позиции.


## Самоаудит релиза 0.25.8 (2026-10-23) — публичный контур (итерация #34)

Триггер: человек объявил «приложение будет публично» — модель угроз сменилась с single-tenant/self-hosted на интернет-развертывание BFF с BYO-инстансом. Pre-fix evidence: scripts/probe-public-34.mjs (доказательный слушатель: 19 обращений сервера к петлевому слушателю по пользовательскому URL, включая integer-запись 2130706433; 15 быстрых POST — 0×429; метаданные/приватные диапазоны опрашивались без фильтра).

| Код | Категория | Статус | Детали |
|-----|-----------|--------|--------|
| A01 | Broken Access Control | ✅ | **Усилено (публичный профиль)**: SSRF-гвард `src/lib/grocy/private-network-guard.ts` — POST /api/connection отклоняет IANA special-purpose v4/v6 (loopback, private, link-local 169.254.0.0/16 — метаданные облака, CGNAT 100.64/10, TEST-NET-1/2/3, 0.0.0.0/8, 240/4, ULA fc00::/7, fe80::/10, 2001:db8::/32, ::, ::1) + v4-mapped `::ffff:0:0/96` и v4-translated `64:ff9b::/96` с проверкой встроенного IPv4; hostname — dns.lookup({all}) с проверкой всех адресов; 400 forbidden_target ДО probe (DAST SSRF-A-LISTENER: обращений к слушателю 0); parseSealed отклоняет старые cookie с приватными литералами; env-цель — доверенная граница деплойера; ALLOW_PRIVATE_GROCY — осознанный LAN-профиль. Namespace-гвард grocyApiUrl (dot-сегменты + verify-after-build /api/) — defense-in-depth поверх нормализации Next |
| A02 | Security Misconfiguration | ✅ | **Усилено**: публичный профиль развёртывания — README-DEPLOY (TLS reverse-прокси обязателен, пример Caddy с HSTS, XFF/X-Forwarded-Proto, лимиты, multi-replica-оговорка); .env.example и docker-compose — ALLOW_PRIVATE_GROCY=false + оба rate-лимита с дефолтами; Caddyfile песочницы (XTransformPort) в архивы не входит (allowlist 11.2); все JSON-ответы API-роутов — Cache-Control: no-store (API-NO-STORE, вкл. 4xx/429/5xx) — общие прокси/CDN не кэшируют |
| A03 | Supply Chain Failures | ✅ | Новых зависимостей 0 (лимитер — собственный код, гвард — node:dns/node:net); npm audit --omit=dev = 0 vulns; SBOM без изменений (672); tsconfig target ES2020 (L2, обосновано BigInt-литералами гварда) |
| A04 | Cryptographic Failures | ✅ | Без изменений: cookie aes-256-gcm, SESSION_SECRET ≥32 байт, WEAK-CRYPTO-NONE; SW-CACHE-NO-CREDS — sw.js не оперирует секретами |
| A05 | Injection | ✅ | Без изменений: zod-валидация, DOMPurify, CSV-нейтрализация; наследие #33 целиком (12 находок LOW/INFO — без изменений) |
| A06 | Insecure Design | ✅ | **Усилено**: границы доверия разведены явно — env-цель (деплойер) ≠ cookie-цель (пользователь, SSRF-гвард); rate-limiter ДО origin-гейта и ДО probe (враждебный шум выжигает собственный бюджет); residual-риски задокументированы: DNS-rebinding TOCTOU (валидация на подключении; redirect:manual закрывает redirect-вариант), in-memory лимитер на процесс (multi-replica → Redis/edge), XFF-спуфинг при прямом открытии 3000 без прокси (мисконфигурация, README запрещает) |
| A07 | Authentication Failures | ✅ | **Усилено**: rate limiting (OWASP Rate Limiting Cheat Sheet / WSTG-ATHN-04) — connection 10/мин, proxy 600/5 мин на клиента (XFF-последняя запись, за которую расписывается наш прокси); брутфорс-оракул probe (401 vs 502) задушен квотой до исходящего запроса; DAST RL-1: 502×10 → 429×2, Retry-After, no-store, без x-grocy-status |
| A08 | Software or Data Integrity Failures | ✅ | Без изменений: SHA256 архивов, lock-файлы, zod-десериализация |
| A09 | Logging & Alerting Failures | ✅ | **Усилено**: LOG-NO-SECRETS (console.* не касается apiKey/Authorization/secret; исключение логирования ИМЕНИ секрета оттриажено — значение не выводится); лимиты как DoS-грань |
| A10 | Mishandling of Exceptional Conditions | ✅ | Без изменений: нормализованные JSON-ошибки без стека, таймауты, 5 МБ капсы; SW-purge — best-effort с фолбэками (нет контроллера — чистить нечего) |

**Итог сканеров #34**: SAST-34 — 12 находок (0 C/H/M; инвентарь #33 без изменений), **51/51 позитивных контролей** (было 31) — 20 новых классов публичного профиля без единой находки выше LOW. DAST-34 — **129 тестов × 2 цели** (dev :3000 — 0 FAIL/15 INFO; прод standalone :3001 — 0 FAIL/13 INFO): SSRF-ACTIVE (14 целей, слушатель 0 обращений), RATE-LIMIT (RL-1..3), NOST (no-store 200/400/405), NAMESPACE (нормализация Next подтверждена). Ворота 2.2 №6/№7 пройдены с усилением против #33 по каждой позиции; дым релизной сборки: root 200, BFF 200, /api 404, CSRF-проба 403, SSRF-проба 400, oversize 413.

## Самоаудит релиза 0.28.0 (2026-10-29) — демо-режим + CSP-пиннинг + вход (итерация #54)

Триггер: запрос «демо-режим в .env — true/false — без экрана входа — только демо» + живые консольные ошибки CSP/metadataBase/next-intl с прод-стенда пользователя (0.26.1 — сборка до серии фиксов 0.26.2–0.27.0). Источники найдены до символа: инлайн-скрипт next-themes без nonce (блокировался `script-src 'nonce-…' 'strict-dynamic'`), три легитимные `<style>`-инъекции (пустая + css sonner, transitions-гвард next-themes — хэши совпали с логом), ENVIRONMENT_FALLBACK от дефолтного onError use-intl.

| Код | Категория | Статус | Детали |
|-----|-----------|--------|-------|
| A01 | Broken Access Control | ✅ | **DEMO_MODE-киоск fail-closed**: POST /api/connection в демо-режиме — 403 demo_mode ДО rate-limit/probe/SSRF-гарда (без единого исходящего запроса — SAST DEMO-FAIL-CLOSED, DAST KIOSK-POST-3/4); резолвер: демо имеет АБСОЛЮТНЫЙ приоритет над cookie/env — запечатанная/подделанная cookie не переподключит публичный стенд (KIOSK-COOKIE-7); DELETE отдаёт честный статус вместо ложного disconnect; «Выйти»/форма подключения в UI скрыты |
| A02 | Security Misconfiguration | ✅ | **CSP style-пиннинг**: три sha256-хэша легитимных библиотечных `<style>`-инъекций в `style-src` (пустая sonner, css sonner, transitions next-themes) — без возврата unsafe-inline; guard-тест пересчитывает хэши из node_modules (апгрейд зависимостей краснит сюиту); **темы-скрипт next-themes получает request-nonce** (x-nonce → page.tsx → Providers → ThemeProvider) — инлайн-скрипт исполняется, консоль без единого CSP-violation (живая проверка Chromium: вход, оболочка, смена темы, демо); эдж-гвард методов в proxy.ts (defense-in-depth) + метод-гвард в nginx-профиле README-DEPLOY (TRACE→500 фреймворка закрыт на edge); metadataBase из runtime PUBLIC_APP_URL (generateMetadata) |
| A03 | Supply Chain Failures | ✅ | Новых зависимостей 0; npm audit 0 (dev+prod); SBOM без изменений |
| A04 | Cryptographic Failures | ✅ | Без изменений: cookie aes-256-gcm; SESSION_SECRET-гейт; nonce CSP crypto.randomUUID |
| A05 | Injection | ✅ | Без изменений: диспозиции dSIH/DOMPurify; отражений нет (DAST-маркеры, ZAP 10031 — Info) |
| A06 | Insecure Design | ✅ | Демо-киоск спроектирован закрытым: входы отключены, цель зафиксирована (DEMO_GROCY_URL — единственный литерал, client-safe модуль); киоск не расширяет поверхность — только сужает |
| A07 | Authentication Failures | ✅ | Экран входа #53: серверный гейт (page.tsx) — оболочка на несконфигурированном BFF не монтируется; probe проверяет ключ живьём (401 → unauthorized); cookie httpOnly/SameSite=strict/Secure@https; 20012 (Anti-CSRF на форму входа) — диспозиция: origin-gate + SameSite=Strict закрывают login-CSRF (живые DAST-доказательства) |
| A08 | Data Integrity | ✅ | Без изменений: SHA256 архивов, lock-файлы, zod |
| A09 | Logging & Alerting | ✅ | next-intl ENVIRONMENT_FALLBACK демотирован кастомным onError в обоих корнях (серверный лог чист); nonce нигде не логируется (SAST NONCE-NEVER-LOGGED) |
| A10 | Exceptional Conditions | ✅ | TRACE → 405 на edge (nginx-профиль); фреймворковый 500 на standalone-стенде — диспозиция (тело 21 байт, без отражения; API-роуты держат собственный 405-allowlist) |

**Итог сканеров #54**: SAST-54 — 14 находок (0 C/H/M; 12 LOW + 2 INFO — наследованные диспозиции + safe-by-construction общего QR-диалога), **83/83 позитивных контролей** (+12 новых: DEMO-серия, CSP-хэши, NONCE-серия, LOGIN-серия, METADATA-BASE, INTL-DEMOTE). DAST-54 — **203/202/203 теста × 3 стенда** (мок-апстрим / демо-киоск / login key-режим — 0 FAIL): KIOSK-серия (8), LOGIN-GATE-серия (6), METHOD-GUARD-серия (8). ZAP 2.16.0 max-profile (79 правил Low/Insane, все RPC, Insane): **85 772 + 94 225 запросов, 0 Critical/High, 0 реальных Medium** — новые группы 10095/90028/42/20012/10038 закрыты диспозициями (zap-rules.tsv; alpha-правило на 429-ответах лимитера, stateless-рендер страниц, SVN-FP, origin-gate на login-форме, 404-заглушка статики). Живая браузерная верификация: консоль без единого CSP-violation во всех сценариях (вход, оболочка, смена темы ×2, демо-киоск, мобильный 360px).

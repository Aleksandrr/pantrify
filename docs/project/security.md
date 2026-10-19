# Модель безопасности

## Границы доверия

1. **Браузер ↔ BFF** (same-origin): ввод пользователя (формы, URL подключения) — недоверенный, валидируется zod на обеих сторонах.
2. **BFF ↔ Grocy**: ответы Grocy — внешние данные, парсятся zod-схемами перед использованием (fail-secure: невалидный ответ = ошибка, а не «лучше угадать»).
3. **Cookie подключения** (httpOnly, Secure, SameSite=Strict, зашифрована AES-256-GCM) — единственное состояние с секретом; ключ API никогда не попадает в JS-контекст, localStorage не используется для секретов.

## Реализованные митигации (OWASP Top 10:2025)

| Код | Митигация в проекте |
|-----|---------------------|
| A01 Broken Access Control | BFF deny-by-default: без валидного конфига — 503, проксирование невозможно; cookie SameSite=Strict (CSRF-защита мутаций); метод-allowlist GET/POST/PUT/DELETE |
| A02 Security Misconfiguration | Security-заголовки (CSP, X-Frame-Options=DENY, Referrer-Policy, X-Content-Type-Options, Permissions-Policy, COOP) в next.config; отладка только в dev; CSP с per-request nonce + `strict-dynamic` для script-src в прод-сборке (`src/middleware.ts`, без unsafe-inline); корс-заголовки не выставляем (same-origin) |
| A03 Supply Chain | lock-файл коммитится; `bun pm audit`/`npm audit` = 0 vulns в воротах; SBOM (CycloneDX) генерируется скриптом из lock-файла на релиз; базовый образ пинится по digest |
| A04 Cryptographic Failures | API-ключ Grocy — AES-256-GCM в cookie, ключ шифрования в env `SESSION_SECRET` (не в коде/логах); TLS к Grocy; http допускается только для LAN-инстансов (осознанный выбор владельца, фиксируется в UI предупреждением) |
| A05 Injection | zod-валидация всех входов; React экранирует вывод; `dangerouslySetInnerHTML` запрещён линтом; URL подключения нормализуется (без userinfo, без фрагментов) |
| A06 Insecure Design | Границы доверяния описаны; fail-secure BFF; угроза SSRF на BFF осознана и принята (single-tenant, вводит владелец): only http/https, no redirects, таймаут 15с, лимит тела 5 МБ |
| A07 Authentication Failures | Собственной аутентификации нет — делегировано Grocy (API-ключ/сессия); 401 от Grocy → экран подключения; N/A для самописных протоколов |
| A08 Software or Data Integrity Failures | SHA256 релизных архивов (SHA256SUMS.txt); lock-файл; десериализация только через zod (никаких eval/Function) |
| A09 Logging & Alerting Failures | BFF логирует метод/путь/статус/длительность — без тел и ключей; клиентские ошибки — через error boundary, без PII |
| A10 Mishandling of Exceptional Conditions | Ошибки наружу — нормализованный JSON без стека; таймауты (AbortController) и лимит размера на прокси; error boundary на вьюхах |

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

# worklog.md — журнал работы

> Append-only. Переписывать и удалять историю запрещено (RULES.md 5.7).

---

Task ID: 0
Agent: main (Z.ai)
Task: Разведка и согласование проекта «Grocy Frontend»

Work Log:
- 2026-10-17: пользователь запросил фронтенд для Grocy: user-friendly, адаптивный, PWA, последние библиотеки, полное покрытие API, OWASP Top 10. Загружен RULES.md v1.7.0 build 8 — принят как обязательный свод правил.
- Скачана OpenAPI-спека релизной ветки Grocy 4.7.1 в docs/lib/grocy/grocy.openapi.json (OAS 3.1, 74 путей / 87 операций; авторизация — заголовок GROCY-API-KEY).
- CORS проверен вживую на demo.grocy.info: preflight 204, Access-Control-Allow-Origin: *, методы GET/POST/PUT/DELETE/OPTIONS, заголовки *.
- Установлено: demo.grocy.info работает в demo-режиме БЕЗ авторизации (GET /api/stock, /api/users доступны без ключа) — стенд для превью.
- В песочнице нет docker/php — локальный Grocy поднять нельзя.
- Через AskUserQuestion согласовано: архитектура BFF (Next.js 16 server-mode, ключ в зашифрованной httpOnly-cookie), MVP-модуль «Склад», RU+EN, PWA «шелл+кэш», сканер штрихкодов в MVP, стенд demo.grocy.info, паритет десктоп/мобайл, современный стиль, релизные архивы по RULES.md 11 — в первую очередь.
- Проектное окружение инициализировано (Next.js 16.1.1, React 19, Tailwind 4, shadcn/ui, next-intl, TanStack Query 5, zod 4). Обнаружено ослабление strict-режима в tsconfig/eslint — будет ужесточено по Приложению А RULES.md.

Stage Summary:
- Решения зафиксированы в docs/tz.md; план итерации #1 представлен и запущен.
- Ключевые технические факты: 87 операций API; CORS открыт; демо без ключа; single-route app-shell из-за ограничения песочницы (превью только `/`) — совместимо с PWA-архитектурой.

---
Task ID: 1
Agent: main (Z.ai)
Task: Итерация #1 — фундамент (docs, strict-конфиги, BFF, клиент API на 87 операций)

Work Log:
- Репо приведён к структуре RULES.md: RULES.md в корне, docs/tz.md, docs/project/* (architecture, design, security, setup, runbook, adr/0001), docs/lib/grocy/* (README, api, gotchas, спека, fixtures), docs/plans/002-006.
- tsconfig ужесточён: strict + noImplicitAny + noUncheckedIndexedAccess + noFallthroughCasesInSwitch (exactOptionalPropertyTypes отклонён — см. Stage Summary). examples/skills/docs исключены из компиляции.
- ESLint перевключён на strict-профиль (no-explicit-any=error, no-unsafe-*=error через projectService, ban-ts-comment=error). next.config: убран ignoreBuildErrors, добавлены security-заголовки (CSP, XFO, Referrer-Policy, Permissions-Policy, COOP) + turbopack.root (фикс ошибки инференса после обновления next 16.1.1→16.4.2).
- Зависимости: next 16.4.2, react/react-dom 19.3.1, vitest 5.0.5, happy-dom 21, @testing-library/*, msw 3.0.3, @zxing/browser 0.2.1, server-only, @types/node.
- BFF: /api/grocy/[...path] (deny-by-default 503, метод-allowlist, redirect:manual, таймаут 15с, лимит 5МБ, без проброса CORS/cookies апстрима) + /api/connection (GET статус, POST валидация+шифрование cookie AES-256-GCM, DELETE сброс). Env: GROCY_BASE_URL/GROCY_API_KEY/SESSION_SECRET (.env на демо, .env.example шаблон).
- Клиент: zod-схемы по реальным ответам демо (fixtures в docs/lib/grocy/fixtures), 87 типизированных операций в 13 модулях, GrocyApiError со стабильными кодами, blob/text хелперы (files/ical).
- Контракты уточнены вживую: мутации стока возвращают массив StockLogEntry (спека врёт), undo → 204, ошибки → {error_message}, POST требует Content-Type (клиент всегда шлёт JSON-тело), due_type int (1/2/3), /user в демо — массив.

Stage Summary:
- tsc --noEmit: 0 ошибок; dev-сервер зелёный (GET / 200).
- Отклонение от Прил. А (зафиксировано): exactOptionalPropertyTypes отключён — даёт ~175 ошибок в вендорных shadcn/Radix компонентах каркаса; массовый патч чужого кода нарушает правило хирургических правок 1.4. Остальные strict-флаги включены. Вернуться к флагу после чистки неиспользуемых ui-компонентов (план итерации #2+).
- Демо-стенд: demo.grocy.info работает без ключа (demo-режим) — превью подключено через env по умолчанию.

---
Task ID: 2
Agent: main (Z.ai)
Task: Итерация #1 «Фундамент + Склад» — реализация, гейты, релиз

Work Log:
- UI: app-shell (сайдбар ≥lg / нижний таббар + FAB сканера <lg, офлайн-баннер), вьюхи через query-params (?view=stock|product|history|scanner|settings|connection), ленивая загрузка вьюх.
- Дизайн-токены Pantrify в globals.css (oklch, тёплая база + изумруд, семантические warning/success/destructive), Inter latin+cyrillic, focus-visible ring.
- i18n next-intl: ru/en словари, переключение через cookie+router.refresh, Intl-форматирование (валюты/даты/плюрализация ru).
- Склад: обзор (сводка, поиск, фильтры, сортировка; таблица/карточки), карточка (entries, цены, инфо), 5 диалогов операций (RHForm+zod), журнал + undo, undo-тосты после мутаций (8с).
- Сканер: BarcodeDetector (native) → ZXing BrowserMultiFormatReader фолбэк; табы списать/пополнить/карточка; обработка ошибок камеры.
- PWA: manifest.webmanifest, иконки (sharp-скрипт), sw.js (precache offline.html; GET /api/grocy → network-first с кэш-фолбэком; навигация → network-first → offline.html; остальное passthrough — HMR-безопасно). SW зарегистрирован и активен (проверено в браузере, в т.ч. dev).
- Контрактные фиксы по живому демо (спека врала): userfields отсутствует во вложенных продуктах (.nullish), /stock/volatile — только 4 массива (счётчики вычисляются), has_childs — boolean, entries без due_type но с priority/stock_id/shopping_location_id, stock_log transfer_from/transfer_to + correlation_id:string, entity магазинов = shopping_locations, BFF 204-ответы требуют тело null.
- Тесты: vitest 5 + happy-dom + msw v3 + testing-library; 45 тестов: stock-logic (due-статусы, фильтры, сортировки), config (URL-нормализация/анти-SSRF негативы, AES-шифрование/подмена), client (маппинг ошибок BFF/Grocy, invalid_data, 204, content-type POST, сеть), интеграция StockOverview (таблица из MSW-моков, error-ветка).
- Чистка мёртвого кода зависимостей (RULES.md 1.7): удалены @mdxeditor, next-auth, prisma-стек, recharts, react-syntax-highlighter, dnd-kit, framer-motion, cmdk, vaul, zustand, uuid, date-fns, sharp (→ при необходимости dev), @tanstack/react-table + файлы-сироты (chart/sidebar/calendar/carousel/input-otp/drawer/command/use-toast/use-mobile/lib/db). Prisma-скрипты и db/ убраны.
- Аудит: prod 0 уязвимостей (исправлены next-intl 4.14.9, source-map-js 1.2.2, picomatch 4.0.7 через override после пересборки bun.lock). Dev: 5 high (braces→eslint-config-next, фикса нет) — зафиксированная митигация в security.md.
- Релиз 0.1.0+build.1: VERSION, CHANGELOG, Dockerfile (node:22-alpine по digest, multi-stage, non-root, HEALTHCHECK, standalone), docker-compose (cap_drop ALL, no-new-privileges), deploy.sh (мастер/--non-interactive, идемпотентный, smoke), README-DEPLOY, CI (lint/tsc/vitest/audit-gate/build/SBOM), gen-sbom.mjs (CycloneDX, 677 компонентов), архивы deploy-0.1.0.zip (142 файла) и github-0.1.0.zip (159 файлов) по allowlist, SHA256SUMS.txt.
- Vision QA (agent-browser, скриншоты в docs/project/vision-qa/): desktop+mobile, все вьюхи, покупка+undo через тост, undo из журнала, тёмная тема, офлайн-режим (SW кэш отдаёт данные при navigator.onLine=false). Камера в headless не эмулируется — проверен UI-каркас, логика укрыта юнит-тестами.
- Отчёт итерации (шаблон 2.3):

Итерация #1 — Фундамент + Склад
Сделано:  BFF-прокси + зашифрованное подключение; клиент API на 87 операций (zod); app-shell (паритет desktop/mobile); модуль Склад (обзор/карточка/5 операций/журнал+undo); сканер; PWA шелл+кэш; i18n ru/en; тёмная тема; strict TS; релизная инфраструктура (Docker/deploy.sh/CI/SBOM/архивы+SHA256)
Ворота:   unit 45/45 · integration (в составе 45) · system: golden path в браузере ✓ · smoke: / + /api/grocy/system/info через BFF на живом демо ✓
          vision: чисто (10 скриншотов desktop/mobile/dark/offline; камера headless — N/A с юнит-покрытием) · SAST: ручные payload-тесты + grep-аудит (semgrep/ZAP недоступны в песочнице — план на CI след. итерации)
          DAST: N/A (см. выше) · deps: prod 0 vulns (dev 5 high — braces/eslint-config-next, фикса нет, митигация в security.md)
Уровни:   L3 согласованы: BFF-архитектура, стек/зависимости, объём итерации (ответы на вопросы), отклонение exactOptionalPropertyTypes (зафиксировано: конфликт с вендорными Radix-типами), dev-only уязвимости линтера (RULES.md 4.2)
Вопросы:  1) CSP 'unsafe-inline' для script — ужесточение через nonce-middleware в след. итерации? 2) Полный офлайн (очередь мутаций) — приоритет итерации #2?
Дальше:  Итерация #2: список покупок (docs/plans/002) + ZAP baseline в CI + чистка unused ui-компонентов с возвратом exactOptionalPropertyTypes

Stage Summary:
- Релиз 0.1.0 build 1 собран и проверен; приложение работает на demo.grocy.info через BFF; все ворота зелёные.
- Ключевые артефакты: download/deploy-0.1.0.zip, download/github-0.1.0.zip, download/SHA256SUMS.txt, download/pantrify-sbom.json.
- SHA256: deploy e52637d0b65a1eaeb3e03c6b26a5ee190094b94e5baaf30ffe98bb20cede1349; github 595cf24018b509dd4a8189ae04b34235f88d8343a95f981ff5ca0d83ece37070.

---

Task ID: 3
Agent: main (Z.ai)
Task: Итерация #2 «Список покупок + полный офлайн» — завершение, критический фикс, релиз 0.2.0

Work Log:
- Сессия возобновлена после обрыва контекста: код итерации #2 (модуль shopping, offline-очередь, тесты, vision-qa-2) существовал, но был незавершён — 14 TS-ошибок в тестах, релиз не собран, ZAP в CI отсутствовал.
- Починены TS-ошибки тестов: shopping-fixtures переведены на z.input<typeof productSchema> (wire-формат 0/1, а не выходной boolean), noUncheckedIndexedAccess-доступ к чекбоксам, добавлен отсутствующий description.
- НАЙДЕНА И ИСПРАВЛЕНА КРИТИЧЕСКАЯ РЕГРЕССИЯ офлайн-очереди (живая проверка agent-browser): React Query v5 с дефолтным networkMode 'online' ставит мутации на паузу при navigator.onLine=false — mutationFn не выполняется, очередь не наполняется, контрол навсегда disabled, операция невидимо теряется. Фикс: фабрика QueryClient вынесена в src/lib/query-client.ts, мутации networkMode 'offlineFirst'. Второй пробел: запрос очереди (IndexedDB, локальный) паузился как сетевой — бейдж «N операций отложено» не показывался; фикс networkMode 'always'. Регрессионный тест tests/integration/offline-mutation.test.tsx (проверено: падает на старом конфиге, зелёный на новом). Убраны debug-логи из use-offline-queue.ts.
- Живая верификация полного цикла в браузере: офлайн → клик → IndexedDB-очередь + оптимистичный патч + бейдж; онлайн → автосинк (GET-разрешение строки → PUT 204 → инвалидация) → очередь пуста. Демо-данные возвращены в исходное состояние.
- CI: добавлен DAST-job — OWASP ZAP baseline (docker --network host по standalone-серверу), zap-rules.tsv (FAIL 10021 nosniff; WARN с обоснованиями), артефакт zap-baseline-report; шаг сборки унифицирован с bun run build (копирование standalone-ассетов).
- Релизный конвейер: build-release.sh теперь кладёт VERSION и .env.example в оба архива (без VERSION прод-сборка из архива получала бы 0.0.0).
- Восстановлен сброшенный песочницей .env (демо-стенд).
- Документация: architecture.md (слои shopping/offline/CSP-nonce, поток мутаций через единый шов, раздел «Офлайн-модель» с networkMode-инвариантом), security.md (A02 актуализована под nonce-CSP, ZAP baseline в CI, самоаудит релиза 0.2.0), plans/002 → done с итогом, CHANGELOG 0.2.0, VERSION 0.2.0+build.1.
- Прод-сборка проверена вживую: standalone-сервер + strict CSP nonce/strict-dynamic — приложение работает, console чистая (скриншоты 13/14 в vision-qa-2).
- Гейты релиза: tsc 0 ошибок; lint 0 ошибок (4 предупреждения react-hooks/incompatible-library — RHF watch, допустимо); vitest 73/73 (было 72 + регрессионный); npm audit --omit=dev = 0 уязвимостей; SBOM 704 компонента; архивы deploy-0.2.0.zip (138 файлов) и github-0.2.0.zip (162 файла) + SHA256SUMS.txt.
- Отчёт итерации (шаблон 2.3):

Итерация #2 — Список покупок + полный офлайн
Сделано:  Модуль «Покупки» (списки, группы, «куплено», поиск, добавление, удаление, до мин. запаса, убрать купленное, «в склад»); офлайн-очередь мутаций (IndexedDB, FIFO, оптимистичные патчи, автосинк, экран отложенных операций, бейдж); единый офлайн-шов для всех мутаций; CSP nonce+strict-dynamic; exactOptionalPropertyTypes; чистка ui до 12 компонентов; ZAP baseline DAST в CI; критический фикс networkMode с регрессионным тестом
Ворота:   unit/integration 73/73 · system: полный офлайн-цикл вживую (очередь→синк→очистка) ✓ · smoke: / + BFF к живому демо ✓ · vision: 14 скриншотов (в т.ч. прод-сборка под strict CSP) · deps: prod 0 vulns (dev 5 high — прежняя митигация braces)
          DAST: ZAP baseline закреплён в CI (в песочнице docker нет — на CI); SAST: payload-тесты + grep (без изменений)
Уровни:   L3: networkMode-фикс меняет семантику всех мутаций (зафиксирован в architecture.md + тест); политика WARN/FAIL ZAP (zap-rules.tsv); VERSION в архивах
Вопросы:  1) Повышать ли ZAP до active-scan в CI (дольше, шумнее)? 2) Итерация #3 — мастер-данные (plans/003) или рецепты (plans/004)?
Дальше:  Итерация #3: справочники (plans/003) + semgrep в CI + кэширование навигации в SW (перезагрузка офлайн отдаёт offline.html вместо шелла)

Stage Summary:
- Релиз 0.2.0 build 1 собран и проверен; офлайн-режим работает полный цикл (мутации не теряются).
- Ключевые артефакты: download/deploy-0.2.0.zip, download/github-0.2.0.zip, download/SHA256SUMS.txt, download/pantrify-sbom.json.
- SHA256: deploy dc137550a2f10b6d936c654a80edc9c21b8e93636a50c21d353fa3ed880ac1ee; github e3c6ad11e0f399f4759bf85579db9065dc8a06aea32e20d836fbfd89c36550aa.

---
Task ID: 4
Agent: main (Z.ai)
Task: Итерация #3 — редизайн UI/UX «Кладовая» + справочники + русские демо-данные

Work Log:
- Перезапущена сессия после обрыва контекста; восстановлена картина по worklog/код-ревизии.
- Исследования: UX Planet (sidebar 240–300px/48–64px rail), shadcn Sidebar, M3 adaptive, grocery-паттерны AnyList/Bring/Out of Milk. VLM-аудит скриншотов «до»: мёртвая зона ~40% справа на 1600px, слабая иерархия статов, пустой сайдбар, дублирующий статус подключения.
- design.md переписан (v2): идентичность, 7 акцентных палитр, каркас, паттерны компонентов, политика тостов/подсказок, VLM-QA-процесс.
- Ребрендинг: Pantrify → «Кладовая»; метаданные, манифест (русские ярлыки), новый BrandMark (терракота, полки+банка/бутылка/коробка), перегенерация всех PWA-иконок/сплэшей/OG (sharp, scripts/generate-icons.mjs).
- Акценты: [data-accent] на <html>, 7 палитр × light/dark в globals.css; cookie kladovaya-accent + SSR-чтение в layout (без FOUC, механизм как у локали); свотчи в Настройках; семантические цвета отвязаны от акцента; вторичные поверхности — тёплый нейтрал.
- App-shell: сворачиваемый сайдбар 256↔56px (useSyncExternalStore + localStorage, без setState-in-effect); активный пункт с акцентной полосой; футер с версией; контент max-w-[1440px]; статус подключения удалён из UI (секция в Настройках, view «connection» удалён); мобильный таббар: Склад/Покупки/FAB-сканер/Журнал/Справочники + шестерёнка настроек в шапке.
- Покупки: прогресс-бар, инлайн-добавление с автокомплитом, степперы количества (офлайн-очередь shopping.setAmount), группы-аккордеоны со счётчиками, секция «Куплено» свёрнута, sticky-сводка на XL (позиции/куплено/примерная стоимость из value/amount — /stock/products на демо отдаёт пусто, от него отказались).
- Склад: StatCard с иконками (2xl числа), hover-строки, мягкие бейджи, действия по hover; подсказки/DialogDescription-пересказы удалены.
- Тосты: только ошибки и события офлайн-очереди; success/undo-тосты удалены везде (склад, сканер, продукт, список, настройки).
- Справочники (plans/003): табы Товары/Локации/Магазины/Группы/Единицы; CRUD поверх /objects/*; форма товара (QU stock/purchase + фактор через quantity_unit_conversions Grocy 4.x, группа, локация, мин. запас, срок, ккал, первый штрихкод); онлайн-мутации без очереди (атомарность составной операции); удаление с подтверждением.
- Демо-данные: scripts/seed-demo.mjs (идемпотентный, построчная идемпотентность списка) — 31 русский товар с ценами/штрихкодами/сроками (просрочка, истекающие, ниже минимума), 4 локации, 7 групп, 3 магазина, 5 единиц, список «Покупки» (7 позиций, 2 куплено, заметка); уборка английских демо-товаров с каскадом; фикс контракта add-product (stock/shoppinglist/add-product + product_amount).
- Инфраструктура сессии: устаревший dev-сервер (мёртвый вотчер, отдавал старую сборку) перезапущен; верификация вьюх делалась одним длинным вызовом (start→warm→screenshots→kill), т.к. платформа убивает фоновые процессы по завершении команды.
- Vision QA (VLM, docs/project/vision-qa-3/, 17 скриншотов): desktop/mobile/dark/rail/акценты; исправления по итогам — счётчик секции «Куплено» (0→все строки), hover-скрытие действий строк (проверено computed opacity=0); ложные срабатывания VLM разобраны кропами (кнопка Сканер за «аватар», панель-переключатель за «книгу»).
- Гейты: tsc 0; eslint 0 ошибок (5 известных предупреждений RHF watch); vitest 73/73 (интеграционный тест покупок обновлён под новый флоу: «Подробно», collapsed-секция, role=checkbox).
- Релиз 0.3.0: CHANGELOG, VERSION 0.3.0+build.1, .env NEXT_PUBLIC_APP_VERSION, README, architecture.md (акцент/справочники/сайдбар), runbook.md (сид демо), plans/003 → done; архивы deploy-0.3.0.zip / github-0.3.0.zip + SHA256SUMS; SBOM → kladovaya-sbom.json (704 компонента).

Итерация #3 — Редизайн + Справочники
Сделано:  Ребрендинг «Кладовая» (иконки/манифест/OG); 7 акцентных палитр с выбором в настройках (cookie, SSR-стабильно); сворачиваемый сайдбар (rail 56px) и заполненный десктоп (max-w-1440, мастер-детейл покупок); статус подключения вынесен в настройки; тосты/подсказки вычищены; страница покупок переработана (прогресс, инлайн-добавление, степперы, аккордеоны, сводка); склад со StatCard; модуль «Справочники» (CRUD 5 сущностей, конверсии единиц, штрихкоды); русские демо-данные (сид 31 товара, уборка английских)
Ворота:   unit/integration 73/73 · tsc 0 · lint 0 ошибок · system: все вьюхи 200, консоль чистая (agent-browser) · vision: VLM-сверка по design.md v2, 17 скриншотов (desktop/mobile/dark/rail/акценты), 2 замечания исправлены и перепроверены · smoke: / + BFF к живому демо ✓
Уровни:   L3: смена названия/бренда; система акцентов (cookie на SSR); мастер-данные онлайн-без-очереди (отказ от атомарности очереди для составных операций); уборка демо-данных стенда; success-тосты удалены как класс (отмена — только в Журнале)
Вопросы:  1) Итерация #4 — рецепты (plans/004) или бытовой блок (plans/005)? 2) Внешний lookup штрихкодов (openfoodfacts) при создании товара?
Дальше:  Итерация #4 по плану; в её объём включить внешние lookup-штрихкоды (хвост plans/003) и SW-кэш навигации (перенос из #3-хвоста)

Stage Summary:
- Релиз 0.3.0 build 1 собран и проверен; приложение «Кладовая» работает на demo.grocy.info с полностью русскими данными.
- Ключевые артефакты: download/deploy-0.3.0.zip, download/github-0.3.0.zip, download/SHA256SUMS.txt, download/kladovaya-sbom.json, scripts/seed-demo.mjs, docs/project/design.md (v2), docs/project/vision-qa-3/.
- SHA256: deploy 3873b19ad27a02b67b620960d5ca059d2912772f2be1fada89aa83ffb3bb1ab2; github 622536b0df39e47a91ce23ecfb5c92b10a0b34d41820af4dc8a7263732518229.

---
Task ID: 5
Agent: main (Z.ai)
Task: Итерация #4 — правки UI по обратной связи + «свои активы и поля» Grocy (userfields/userentities) + релиз 0.4.0

Work Log:
- Зафиксирован стенд пользователя: десктоп 1920×1080 — основной viewport для Vision QA (design.md v2.1 §0).
- Уточнение пользователя: «кастомные активы» = возможности Grocy (userfields + userentities + файлы), а не SVG-иконки. Живые проверки контрактов: /objects/userfields, /objects/userentities, /objects/userobjects (200; «userentity_rows» из спеки — 400, исправлено в EntityName), значения userfields NOT embedded в userobjects → построчные GET /userfields/userentity-{name}/{id} (GET/PUT проверены), продукты встраивают userfields при наличии.
- Каркас: кнопка сворачивания сайдбара перенесена в футер сайдбара (rail — по центру), из шапки удалена; версия из сайдбара удалена (осталась в Настройках, фолбэк «dev»).
- Акценты: оптимистичное переключение — dataset.accent + useSyncExternalStore-стор с событием, cookie+router.refresh() фоном; залипание устранено. BrandMark переведён на currentColor + text-primary (перекрашивается с акцентом).
- Покупки: чипсы-«покупки» со счётчиками + «Новая покупка»/переименовать/удалить; мульти-диалог «Добавить продукты» (чек-лист+степперы, вкладка «Заметка»); «Оформить покупку» — пакетное пополнение склада (кол-во/цена/магазин, срок из товара) с автоуборкой из списка, через офлайн-шов; «Подробно» упразднено.
- Свои данные: endpoints/custom.ts (userfield/userentity/userobject CRUD + значения), schemas/custom.ts, use-custom-data.ts, вкладка «Своё» (custom-data-tab.tsx: сущности слева, записи справа, динамические формы userfield-controls.tsx: 9 типов полей), «Свои поля» в форме товара + показ в карточке (useProductObject), картинка товара через BFF files passthrough.
- Язык: «Локация»→«Место хранения» (в таблице «Место»), глагольные кнопки; ru/en словари расширены (покупки, свои данные, типы полей).
- Версионирование: build-release.sh вычисляет +build.N = git rev-list --count HEAD; VERSION в архивах пишется полный, в репо — 0.4.0+build.7.
- Сид: поля «Поставщик»/«Метка» у 4 товаров; сущность «Домашний инвентарь» («Где лежит», «Состояние» + 3 записи); покупка «Поход в Ленту»; уборка английских списков (с позициями) и exampleuserentity (с полями/записями) — демо полностью русское.
- Vision QA 4 (1920×1080, VLM, 11 скриншотов + пересъёмка 3): склад без мёртвых зон; чипсы+сводка+диалог оформления подтверждены; вкладка «Своё» русская; rail с кнопкой внизу; индиго применился. Ложные срабатывания VLM (терракотовый лого; «обрезанное 1») разобраны пиксельной проверкой (RGB 79,90,172 = индиго) и семантикой (значение = 1).
- Гейты: tsc 0; eslint 0 ошибок (4 известных предупреждения RHF + 1 no-img на картинку товара); vitest 74/74 (обновлён тест покупок под мульти-флоу + новый тест создания покупки).
- Релиз 0.4.0+build.7: архивы deploy/github + SHA256SUMS, SBOM 704 компонента.

Итерация #4 — Свои данные Grocy + покупки-флоу + правки каркаса
Сделано:  Вкладка «Своё» (сущности/поля/записи CRUD, 9 типов полей); «Свои поля» товаров в форме и карточке; картинка товара; чипсы-покупки с управлением; мульти-добавление; пакетное «Оформить покупку»; кнопка сайдбара внизу; версия из UI убрана; оптимистичные акценты + лого-перекраска; «Место хранения»; build из git; русские демо-данные расширены и вычищены
Ворота:   unit/integration 74/74 · tsc 0 · lint 0 ошибок · system: все вьюхи 200, консоль чистая · vision: VLM по design.md v2.1 (§0: 1920×1080), 14 скриншотов (11 + 3 пересъёмки), 2 ложных срабатывания разобраны пиксельно · smoke: BFF к живому демо ✓
Уровни:   L3: трактовка «кастомных активов» (пользовательские поля/сущности Grocy — фикс контрактов вживую); онлайн-без-очереди для списков-«покупок»; optimistic-accent вместо server-round-trip
Вопросы:  1) Итерация #5 — рецепты (plans/004) или бытовой блок (plans/005)? 2) Загрузка/замена картинки товара из формы (PUT /files) — включить в #5?
Дальше:   Итерация #5 по плану; рассмотреть внешний lookup штрихкодов (openfoodfacts) при создании товара

Stage Summary:
- Релиз 0.4.0+build.7 собран и проверен; «свои активы и поля» Grocy полностью редактируются из фронтенда, флоу покупок переработан под «походы в магазин».
- Ключевые артефакты: download/deploy-0.4.0.zip, download/github-0.4.0.zip, download/SHA256SUMS.txt, download/kladovaya-sbom.json, docs/project/vision-qa-4/, scripts/vision-qa-4.sh.
- SHA256: deploy bc53fbcfd5fc7bc3c9fcf28a2cddf4b33ba1639569f2091849b629c29e23f80b; github a6e16c7e820bed2c000bc7bcb7d6c6ec44ac7b115a07427a3bb542ba6eb4f702.

---
Task ID: 6
Agent: main (Z.ai)
Task: Итерация #5 «Рецепты + план питания» (роадмап ТЗ #4, plans/004) — реализация, вороты, релиз 0.5.0

Work Log:
- Живые контракты (важнее спеки): сущность позиций — recipes_pos (recipe_pos из плана НЕ существует); /objects/recipes содержит внутренние рецепты mealplan-shadow/week/day с ОТРИЦАТЕЛЬНЫМИ id; created_object_id всегда СТРОКОЙ; fulfillment.id — мусор; product_names_comma_separated — все продукты, не недостающие; записи плана — recipe/note/product; секция −1 — системная.
- Найден и разобран 400 «Shopping list does not exist» на consume: после списания Grocy проверяет настройку shopping_list_auto_add_below_min_stock_amount и пишет в дефолтный список 1 — наш сид его удалял. Стенд починен через PUT /user/settings/{key} {"value":2} (формат тела — с обёрткой value); сид переведён на переименование списка 1 вместо удаления.
- add-not-fulfilled игнорирует list_id (пишет только в список 1) — принято проектное решение: «недостающее в покупки» считается на клиенте (зеркало SQL recipes_pos_resolved, сверено с исходником v4.7.1: вкусовые позиции выполнены при любом остатке >0, при нуле — полное количество в missing; not_check_stock_fulfillment — только UI) и добавляется через офлайн-шов shopping.add в выбранный список.
- Клиент: schemas/recipes.ts, endpoints/recipes.ts переписан (типизированный fulfillment), objects.ts (+recipes_pos, typed helpers, coerce-фикс created_object_id), query-keys, file-url.ts (base64-имена файлов — прежний encodeURIComponent-URL картинок был латентно сломан), удалены мёртвый list_id и устаревшая неверная схема Recipe из misc.ts.
- Офлайн: op recipe.consume (исполнитель: PUT desired_servings → POST consume), optimistic-ноуп с обоснованием, метка в экране отложенных операций (i18n opRecipeConsume).
- Модуль src/modules/recipes: каталог (сортировка: выполненные → меньше недостающих → due_score → имя), карточка (ингредиенты с наличием/конверсиями, стоимость, шаги, CRUD), диалоги «Приготовить» (список списываемого, степпер порций) и «Недостающее — в покупки», форма рецепта с редактором позиций, план питания (неделя × приёмы, CRUD записей, done, переход в рецепт).
- Каркас: пункт «Рецепты» в сайдбаре; мобильный таббар 6 колонок (Склад, Покупки, FAB, Рецепты, Журнал, Справочники); view=recipe&id=N.
- Сид: 5 русских рецептов (21 позиция), план недели (8 записей, 3 секции), уборка английских рецептов/плана/секций; createdId() — числа для всех created_object_id (старый баг тихих несравнений строк/чисел).
- Тесты 97/97 (было 74): юнит recipes-logic (масштабирование, конверсии, вкусовые позиции, missing, каталог, сетка, −1-секция), интеграция каталога/плана (MSW), регрессия строки created_object_id. Интеграционный тест поймал реальный баг схемы (отрицательные id).
- Песочница сбросила .env (повтор инцидента #2) — восстановлен, съёмка перевыполнена.
- Vision QA 5 (13+2 скриншотов, VLM, 1920×1080 + мобайл + тёмная): находка «пустая секция "Без приёма" в каждом дне» исправлена (fillWeek прячет −1 до использования) + тест; ложные срабатывания разобраны кропом («Ч2/Ч4» = иконка приборов + порции; «не хватает 1 продукта» = бейдж).
- System-гейт вживую: «Недостающее» → Творог 2 упак в «Покупки» (3 нужно − 1 сток); «Приготовить» (Сырники, 4 порции) → списание Творог 1→0, Яйца 2→1.5, Мука 2→1.85 — ровно семантика Grocy; демо-сток восстановлен сидом.
- Прод-сборка: standalone + CSP nonce/strict-dynamic (script-src без unsafe-inline — защита для HTML-описаний рецептов), /api/connection 200 на демо; deps: prod 0 vulns (новых зависимостей нет); SBOM 704 компонента.
- Релиз 0.5.0+build.10: CHANGELOG, VERSION, архивы deploy (162 файла)/github (189) + SHA256SUMS, SBOM; gotchas №14–18, architecture.md «Рецепты и план питания», runbook (сид 0.5.0), plans/004 → done.

Итерация #5 — Рецепты + план питания
Сделано:  Модуль «Рецепты» (каталог с приоритетом «можно приготовить», карточка с наличием ингредиентов и конверсиями единиц, CRUD рецептов/ингредиентов); «Приготовить» через офлайн-шов с подтверждением списываемого и порциями; «Недостающее — в покупки» в выбранный список (клиентское зеркало recipes_pos_resolved, офлайн); план питания неделя×приёмы с done; навигация (сайдбар + 6-колоночный мобильный таббар); картинки через base64-URL; русские демо-рецепты и план недели
Ворота:   unit/integration 97/97 · tsc 0 · lint 0 ошибок (5 известных предупреждений) · system: живой golden path (недостающее→список, приготовление→списание по семантике Grocy) ✓ · smoke: / + BFF к демо + прод-сборка CSP ✓ · vision: 15 скриншотов, 1 находка исправлена, 3 ложных разобраны · deps: prod 0 vulns
Уровни:   L2 (новый модуль) — направление дано человеком («продолжаем основное по плану», роадмап ТЗ #4); контрактные фиксы вживую по устоявшейся практике; латентные баги (created_object_id-строка, base64-URL картинок, отрицательные id) исправлены как контракты
Вопросы:  1) Итерация #6 — бытовой блок chores/tasks/batteries/equipment (plans/005)? 2) Загрузка картинки товара/рецепта из UI (PUT /files, base64) — включить? 3) openfoodfacts-lookup штрихкодов при создании товара (хвост plans/003)?
Дальше:  Итерация #6 по plans/005 (дом); рассмотреть хвосты #3 (lookup) и загрузку картинок

Stage Summary:
- Релиз 0.5.0+build.10 собран и проверен; рецепты и план питания полностью работают на demo.grocy.info, приготовление и «недостающее в покупки» проверены вживую против API.
- Ключевые артефакты: download/deploy-0.5.0.zip, download/github-0.5.0.zip, download/SHA256SUMS.txt, download/kladovaya-sbom.json, docs/project/vision-qa-5/, scripts/vision-qa-5.sh, scripts/system-check-5.sh.
- SHA256: deploy 1aec79827f396f0b81283c41b1acd59f13c2e9f072363253c4c0f1c0a10b9a9e; github 8c6c6a51e32342d20a59aa9a25064908659914e0ce4aeae650858133ff843438.

---
Task ID: 7
Agent: main (Z.ai)
Task: Итерация #6 «Бытовой блок» (plans/005: chores/tasks/batteries/equipment) — завершение прерванной сессии, ворота, релиз 0.6.0

Work Log:
- Сессия продолжена после обрыва: прошлый запуск успел сделать схемы/endpoints/офлайн-ops/логику/хуки/диалоги/chores-tab, но вкладки tasks/batteries/equipment, навигация, тесты, доки, сид и релиз отсутствовали — работы возобновлены с того же места.
- UI: tasks-tab (быстрый ввод Enter с возвратом текста при ошибке, фильтр категорий, чекбокс complete/undo, свёрнутые «Выполненные» со счётчиком), batteries-tab + battery-detail-dialog (журнал циклов с undo, счётчик из GET /batteries/{id}, зарядка с другим временем), equipment-tab (+ диалог с RichText и мануалом через BFF, превью описания с вырезкой HTML), household-ui: TaskDueBadge.
- Фиксы прерванного кода: chore-detail-dialog — счётчик «20»-заглушка → реальные tracked_count/средний интервал из GET /chores/{id} + doneByLast; «Пропустить» выполняет сразу (было: тихо ставил чекбокс); unused-импорты; exactOptionalPropertyTypes-типы хуков.
- Контрактные фиксы (живые проверки): (1) userfields отсутствует ключом в /objects/chores|tasks|batteries|equipment, когда полей не определено → .nullish() (иначе весь запрос валился, «Изменить» навсегда disabled — поймано system-гейтом); (2) PUT /files — СЫРЫЕ байты тела (JSON-обёртка не разбирается, спека права), fopen 'xb' → PUT на существующий файл = 400 «Error while creating file» → замена DELETE+PUT; putFile переписан, добавлен grocyRawUpload; (3) source-изучение Grocy v4.7.1 (sparse clone): SQL chores_current — daily считает дату из last_tracked+interval и ВРЕМЯ из SUBSTR(start_date,-8) → date-only старт у прослеживаемого daily-дела даёт next=NULL («без расписания»); track_date_only усекает отметки до 00:00:00; chores_log/battery_charge_cycles — ExposedEntityNoDelete (DELETE /objects → 400) → управление состоянием через undo (вью считают undone=0). Все выводы — gotchas №19–26.
- Навигация: view-router + app-shell («Дом», House-иконка; мобайл 7 колонок); i18n — вычищены 9 мёртвых ключей, добавлены doneByLast/noProduct; кнопка закрытия диалогов локализована (sr-only «Close» → common.close через useTranslations).
- Сид 0.6.0: 7 дел (все типы расписаний, состояния подобраны под SQL-вью: просрочено/сегодня/скоро/запланировано/нет), 6 задач + 4 категории, 4 батарейки (просрочена/сегодня/скоро), 3 оборудования с мини-PDF-мануалом (raw-bytes PUT, base64-имя); детерминированные журналы через undo; уборка английских бытовых демо-данных. .env восстановлен после сброса песочницы (3-й инцидент).
- Тесты 136/136 (было 97): юнит household-logic (34) + интеграция вкладок MSW (5); фикстуры обновлены под boolean-типы boolIntSchema-трансформаций.
- Ворота: tsc 0; eslint 0 ошибок (6 известных RHF-предупреждений); system-check-6 вживую: execute (next 10-17→10-20), charge (+30 дн), complete (done+timestamp), мануал через BFF 200 application/pdf — клики с retry (гонки invalidation-рефечта); vision QA 6: 10 скриншотов (desktop/диалоги/формы/dark/мобайл 390px) — VLM 10/10 «ЧИСТО», замечание про обрезку крайних подписей таббара разобрано (было и при 6 колонках, truncate — норма); прод-сборка CSP nonce ✓; deps: prod 0 vulns (braces — только dev-цепочка eslint).
- Релиз 0.6.0+build.14: CHANGELOG, VERSION, архивы deploy (167 файлов)/github + SHA256SUMS, SBOM 704 компонента, design.md v2.2 (§9 + навигация §4; отменённая иконография §8.5 удалена), architecture.md «Бытовой блок (0.6.0)», runbook (сид 0.6.0), plans/005 → done.

Итерация #6 — Бытовой блок
Сделано:  Модуль «Дом»: Дела (конструктор расписаний 7 типов, отметка сейчас/другое время/пропуск, журнал с undo, tracked_count/средний интервал), Задачи (быстрый ввод, категории, complete/undo, свёрнутые выполненные), Батарейки (зарядка, журнал циклов с undo), Оборудование (RichText, мануал через BFF); офлайн-шов chore.execute/battery.charge/task.complete/task.undo с оптимистичными патчами; мобильный таббар 7 колонок; русские демо-данные всех состояний расписаний
Ворота:   unit/integration 136/136 · tsc 0 · lint 0 ошибок (6 известных предупреждений) · system: живой golden path (execute/charge/complete + мануал через BFF) ✓ · smoke: / + household + BFF + прод-сборка CSP ✓ · vision: 10 скриншотов VLM «ЧИСТО» (обрезка крайних подписей таббара — прежнее поведение, допустимо) · deps: prod 0 vulns
Уровни:   L2 (новый модуль) — направление дано человеком («Бытовой блок… полное покрытие api и соответствие современным зрелым ui ux», автономно, без вопросов); контрактные фиксы вживую по устоявшейся практике (userfields-ключ, raw-bytes PUT /files, NoDelete-журналы, SQL-вью daily)
Вопросы:  1) Итерация #7 — внешние lookup-штрихкоды openfoodfacts (хвост #3) или админ-панель (plans/006)? 2) Загрузка картинок товаров/рецептов из UI (PUT /files теперь честный — можно включать)?
Дальше:  Итерация #7 по плану; рассмотреть календарь-агрегацию (ical/sharing-link эндпоинты уже покрыты клиентом)

Stage Summary:
- Релиз 0.6.0+build.14 собран и проверен; бытовой блок Grocy полностью работает из фронтенда: расписания дел, отметки с офлайн-очередью, задачи, зарядки, оборудование с мануалами.
- Ключевые артефакты: download/deploy-0.6.0.zip, download/github-0.6.0.zip, download/SHA256SUMS.txt, download/kladovaya-sbom.json, docs/project/vision-qa-6/, scripts/system-check-6.sh, scripts/vision-qa-6.sh.
- SHA256: deploy 6793adbd1b12a21798a5badc133157c6648b46719d8f8f37d9129d5b54ecd78e; github 27692d52833c4641dc3b7b620feb0b0a79ff3045431ef600050abe4220289794.

---
Task ID: 7
Agent: main (Z.ai)
Task: Итерация #7 — «Свои списки на лету»: инлайн-добавление значений списковых userfields + нативные типы; решения по админке/эндпоинтам/lookup

Work Log:
- Решения человека (закреплены в plans/006-admin.md → rejected, plans/007 → done): админ-панель НЕ делается (инстансом управляют с компьютера из защищённой сети штатным UI Grocy), свой публикуемый API-эндпоинт НЕ предлагаем, внешний lookup штрихкодов отложен; фокус — значения «определяемых списков» добавлять на лету, инлайн («проверь» → проверено вживую).
- Разведка по исходникам Grocy 4.7.1 (UserfieldsService, userfieldsform.blade.php/js): 14 нативных типов (text×2, number×3, date, datetime, checkbox, preset-list, preset-checklist, link, link-with-title, file, image); «dropdown-list» — НЕ существует (пролез через наш 0.5/0.6-сид: generic /objects не валидирует type); конфиг списков — значение на строку (сплит /\r\n|\r|\n/); значение чеклиста — строка через запятую; link-with-title — JSON; file/image — b64(stored)_b64(display) в группе userfiles. Вживую проверено: PUT /objects/userfields/{id} МЕРЖИТ (default_value/sort_number не стираются), GET файла по полному значению b64_b64 работает, PUT значения с новым пунктом — 204.
- Реализация: schemas/custom.ts — USERFIELD_TYPES (14), USERFIELD_LIST_TYPES (+dropdown-list совместимость), userfieldOptions с гроcy-сплитом, split/joinChecklistValue, parse/formatLinkValue (JSON с фолбэком на голую ссылку), parse/formatFileValue (b64_b64), toBase64Name; endpoints/custom.ts — addUserfieldListValue (fresh GET → дедуп без регистра → PUT только config, идемпотентен); use-custom-data.ts — useAddUserfieldListValue (тост+инвалидация).
- UI (userfield-controls.tsx, переписан): PresetListControl — селект с пунктом «Добавить значение…» после разделителя; ChecklistControl — чипы-тогглы (selected: primary/10 + галочка) + пунктирный чип «＋ Добавить»; общий InlineAddValue (input+✓+✕, Enter/Escape, спиннер); FileControl — загрузка в момент выбора (putFile, userfiles), имя-скрепка/превью через BFF по самому значению, «Убрать» чистит только значение (cancel-safe, RULES 1.8); LinkWithTitleControl — 2 поля → JSON на blur; number-currency/link — простые поля; неизвестные типы — текст (не блокируют сохранение). Значение селекта всегда в списке опций (нет «мигания» на рефетче/легаси). Фокус после инлайн-добавления: на триггер селекта/новый чип (эффект, ждущий разблокировки busy) — НЕ на контейнер диалога.
- Редактор полей: только нативные типы; config-textarea для обоих списковых; компактный рендер значений в списках записей (чеклист перечислением, link названием, file именем); строки записей стали кликабельными кнопками-заголовками (паттерн §9), aria-label действий с именем сущности (записи/товары/локации/магазины/группы/единицы).
- CSS: :focus-visible исключает dialog-content (контейнер не рисует рамку на всё окно; UA-дефолт тоже подавлен) — находка Vision QA.
- Сид: миграция dropdown-list → preset-list (Метка, Состояние), чистка тестовых значений, новые поля «Где купить» (products, preset-checklist) и «Метки» (home-inventory, preset-checklist) со значениями (идемпотентная докладка: null ≠ undefined).
- Тесты: +18 (154 всего): unit custom-userfields (14 — типы/сплит LF-CRLF-CR/чеклист round-trip/link-фолбэки/b64_b64/инлайн-add: аппенд, конкурентные правки через fresh-GET, кейс-инсенситив идемпотентность, пустой ввод) + integration контролов (4 — чипы+инлайн, пункт в селекте, ошибка сервера держит строку открытой, link-with-title blur).
- Ворота: tsc 0; eslint 0 ошибок (6 известных RHF-предупреждений); unit/integration 154/154; system-check-7 вживую: записи → диалог → инлайн-add preset-list (config + значение записи) и checklist (config + выборка через запятую) → очистка; vision QA 7: 8 скриншотов, VLM — 6 чисто + 2 находки: рамка диалога (исправлено: CSS+фокус-менеджмент, переснято — ЧИСТО) и «список поверх диалога» (ложное — нормальный portal-оверлей, ничего не обрезано); прод-сборка: CSP nonce+strict-dynamic ✓, BFF 200 ✓ (попутно убит зомби-дев-сервер, портивший проверку); deps: prod 0 vulns (sharp/libvips — dev-цепочка).
- Релиз 0.7.0+build.17: VERSION, CHANGELOG, архивы deploy/github + SHA256SUMS, SBOM 704, design.md v2.3 §10, architecture.md «Свои данные 0.4.0→0.7.0», gotchas №27–29, runbook «Сид 0.7.0», plans/006 → rejected, plans/007 → done.

Итерация #7 — Свои списки «на лету»
Сделано:  Инлайн-добавление значений в открытой форме (preset-list: пункт в селекте; preset-checklist: чип «＋») — fresh GET + дедуп + PUT config, новое значение сразу выбирается; полный паритет с 14 нативными типами userfields; чипы-тогглы чеклистов; файлы/изображения юзерфилдов через BFF (cancel-safe); миграция несуществовавшего «dropdown-list»
Ворота:   unit/integration 154/154 · tsc 0 · lint 0 ошибок (6 известных предупреждений) · system: живой golden path инлайн-add обоих типов списков ✓ · vision: 8 скриншотов, находка с рамкой диалога исправлена · прод-сборка CSP nonce ✓ · deps: prod 0 vulns
Уровни:   L2 (новая фича + фиксы совместимости типов) — направление дано человеком («в определяемые списки добавлять значения на лету, инлайн… проверь»; решения: без админки/эндпоинтов, lookup отложен), детали — автономно
Вопросы:  1) Итерация #8 — userfields в бытовых формах (дела/батарейки/оборудование пока не рендерят свои поля)? 2) Загрузка картинок товаров/рецептов из UI (PUT /files честный, инфраструктура готова)?
Дальше:   Итерация #8 по плану; кандидаты — userfields в формах бытового блока, картинки товаров/рецептов

Stage Summary:
- Релиз 0.7.0+build.17 собран и проверен; значения списковых юзерфилдов добавляются на лету прямо из открытой формы и сразу доступны везде; клиент понимает ВСЕ нативные типы полей Grocy.
- Ключевые артефакты: download/deploy-0.7.0.zip, download/github-0.7.0.zip, download/SHA256SUMS.txt, download/kladovaya-sbom.json, docs/project/vision-qa-7/, scripts/system-check-7.sh, scripts/vision-qa-7.sh.
- SHA256: deploy dd96ee0e92fb4836bc33367258a4d4f22d1944f7b7dc83a48e460280fd74855b; github 224220a2221be5d376aa71d5650342d76bc2059d1a213955c8c324985baeefec.

---
Task ID: 8
Agent: main (Z.ai)
Task: Итерация #8 — «Календарь-агрегация + свои поля быта + картинки» (plans/008, релиз 0.8.0); восстановление журнала после обрыва сессии

Work Log:
- Запись восстанавливается задним числом: сессия оборвалась после релиз-коммита a2dbdf8 (0.8.0+build.20) — коммит-месседж обещал «worklog итерации #8», но сам файл не менялся. Состояние сверено по git/CHANGELOG/скриншотам/скриптам: код, доки, архивы, вороты — всё на месте и зелёное (тесты 188/188, tsc 0, eslint 0 ошибок/7 известных RHF-предупреждений, sha256sum -c OK); недоставало только этой записи.
- Календарь (закрытие последнего куска бытового блока из ТЗ): вкладка «Календарь» в «Доме», месячная сетка пн-первый (hairline-сетка, соседние месяцы приглушены, сегодня — filled-кружок) поверх клиентской агрегации, зеркальной CalendarService::GetEvents() из исходника Grocy master: Склад (amount>0 → best_before_date, all-day), Задачи (undone → due_date), Дела (active → next_estimated_execution_time, all-day при track_date_only), Батарейки (next_estimated_charge_time), План питания (recipe/product/note; время из time_info секции, имя секции — префикс). В ячейке до 3 пилюль + «+N» → день-диалог; пилюля (цветная точка+иконка+время+заголовок) ведёт к сущности (карточка дела/батарейки, товар, рецепт, план, вкладка задач). Mobile — агенда месяца карточками. Чипы-фильтры источников со счётчиками = легенда цветов. «Скачать iCal» (blob) и «Подписка» (sharing-link, копирование) — онлайн-only. Отклонения от Grocy задокументированы (gotchas №30): sentinel 2999 и shadow-рецепты плана отбрасываются, product-имя из справочника (Grocy падает на отсутствующем продукте).
- Свои поля в быту: блок «Свои поля» (UserfieldSection) во всех 4 формах — дело/задача/батарейка/оборудование; инлайн-добавление значений списков работает и здесь; значения пишутся PUT /userfields/{entity}/{id} после сохранения строки. Карточки показывают заполненные поля (UserfieldFacts); батарейки берут значения из /objects/batteries (view /batteries без userfields — gotchas №31).
- Картинки товаров/рецептов из UI (PictureField): превью 80px, выбор/«Заменить»/«Убрать»; семантика Grocy — имя RandomString()+CleanFileName (кириллица схлопывается), файл СТРОГО после сейва строки (cancel-safe), старый файл чистится после успешного сохранения.
- Главный баг итерации (Fixed): латентное затирание значений userfields — контролы инициализировались пустыми, если определения полей грузились после маунта формы; хук useEntityUserfieldValues с эффектом-бэка-филлом, пустой список определений не помечает хук инициализированным (gotchas №32). Затронуты форма товара (баг с 0.4.0) и новые бытовые.
- Календарные фокус-диалоги — производное состояние detail ?? focusRow, без setState-в-эффекте; закрытие сбрасывает фокус колбэком.
- Каркас: вкладки «Дома» flex-wrap (5 вкладок); view-router поддерживает ?tab= (deep-link плана питания из календаря); formatUserfieldValue/UserfieldSection вынесены в общий модуль.
- Сид 0.8.0: свои поля быта (Зона/Типоразмер/Гарантия до/Контекст) со значениями; картинки «Молоко»/«Сырники» (детерминированные имена, идемпотентная замена DELETE+PUT); ремонт дрейфа публичного демо (gotchas №33).
- Тесты 188 (было 154): юнит calendar-logic (14) + pictures (15: CleanFileName/RandomString/колонка-значение/sync через MSW), интеграция calendar-view (4) + userfields в форме дела.
- Вороты: system-check-8 вживую (календарь-чипы/день-диалог/карточка дела с полем/iCal-подписка/инлайн-add в бытовой форме/картинки товара и рецепта); vision QA 8 — 15 скриншотов (9 + 6 системных); прод-сборка CSP nonce; deps 0 prod vulns.
- Релиз 0.8.0+build.20: VERSION, CHANGELOG, архивы deploy/github + SHA256SUMS, SBOM 704, design.md v2.4 §11, architecture.md, gotchas №30–33, runbook (сид 0.8.0), plans/008 → done; коммиты 2a377e2 + a2dbdf8.

Итерация #8 — Календарь, свои поля быта, картинки
Сделано:  Пятая вкладка «Дома» — Календарь: месячная сетка с событиями 5 источников (зеркало CalendarService::GetEvents), день-диалог, фильтры-чипы-легенда, переходы к сущностям, iCal-экспорт и подписка; userfields во всех 4 формах быта + показ в карточках (инлайн-добавление значений тоже); загрузка/замена/удаление картинок товаров и рецептов по семантике Grocy (cancel-safe); фикс латентного затирания userfield-значений (баг с 0.4.0); сид 0.8.0 с полями быта и картинками
Ворота:   unit/integration 188/188 · tsc 0 · lint 0 ошибок (7 известных RHF-предупреждений) · system: живой golden path календаря/полей/картинок ✓ · vision: 15 скриншотов · прод-сборка CSP ✓ · deps: 0 prod vulns
Уровни:   L2 (новая функциональность) — направление из стоящих вопросов итерации #7 (календарь оставался единственным незакрытым куском ТЗ; userfields и картинки — явные кандидаты), детали — автономно; контрактные выводы вживую (CalendarService из исходника, picture_file_name порядок, userfields во view-строках)
Вопросы:  Роадмап ТЗ исчерпан (бытовой блок: дела/задачи/батарейки/оборудование/календарь — всё). Остались отложенные НЕ-ТЗ хвосты: openfoodfacts-lookup штрихкодов («пока не разрабатываем» — решение человека), QU-мастер конверсий на мобайле. Делать ли что-то из этого — требует решения человека.
Дальше:  Проект функционально завершён по ТЗ; без нового направления человека — только сопровождение (фиксы, дрейф демо-сида)

Stage Summary:
- Релиз 0.8.0+build.20 собран, проверен и закоммичен; бытовой блок Grocy закрыт полностью: календарная агрегация пяти источников с подпиской iCal, свои поля в формах быта, картинки из UI.
- Ключевые артефакты: download/deploy-0.8.0.zip, download/github-0.8.0.zip, download/SHA256SUMS.txt, download/kladovaya-sbom.json, docs/project/vision-qa-8/, scripts/system-check-8.sh, scripts/vision-qa-8.sh, scripts/vlm-qa-8.mjs.
- SHA256: deploy 4af2ec29f0391c10668c1cb29f1e66396f552f0eb3185f129cc86624e8af527a; github 32f2cd815eaecd4de16f6c3cebd887db8e8e34c984c1a35b0a76a616828da963.

---
Task ID: 9
Agent: main (Z.ai)
Task: Итерация #9 — «Хвосты бытового блока: назначения, перенос, объединение дел» (plans/009, релиз 0.9.0)

Work Log:
- Отправная точка: после восстановления записи итерации #8 сверена полнота бытового блока с штатным UI Grocy по свежему sparse-клону master (views/choreform.blade, viewjs/choreform.js/choresoverview.js, ChoresService, GenericEntityApiController): найдены три функции штатного UI вне нашего фронта — назначения (assignment_type/config + пересчёт), перенос (rescheduled_date + rescheduled_next_execution_assigned_to_user_id), merge; printlabel подтверждён webhook-зависимым (железо) — осознанное исключение. plans/005-исключение assignment признано моим сужением рамок против критерия «полное покрытие API» — устранено.
- Контрактные выводы (gotchas №34): calculate-next-assignments принимает НЕОБЯЗАТЕЛЬНОЕ тело {chore_id} (пустое = все дела; наш клиент шлёт точечно после сейва, как штатный choreform.js; TrackChore пересчитывает сам — после execute не дублируем); generic PUT $row->update($requestBody) мержит неуказанные колонки — перенос шлёт ровно две, форма не затирает rescheduled-колонки; merge — транзакция UPDATE chores_log + DELETE chores, отката нет; ChoreExists не проверяет active; date-only rescheduled в view /choy показывает «…23:59:59».
- Клиент: calculateNextChoreAssignments(choreId?) — тело {chore_id}.
- Логика: ASSIGNMENT_TYPES (4 константы ChoresService), parseAssignmentConfig ("1,3"→[1,3], мусор фильтруется), ChoreFormValues + assignmentType/assignmentUserIds, choreFormToBody всегда пишет type строкой + config через запятую (null без ротации), rescheduleDateToValue (date-only/datetime), rescheduleToBody (две колонки).
- Хуки: useSaveChore — best-effort пересчёт после сейва (try/catch: строка уже сохранена, проваленным сейвом не выглядит); useRescheduleChore (PUT + пересчёт, сброс — null,null); useMergeChores (POST + тост успеха).
- UI: секция «Кому назначается» в форме дела (селект 4 типов с пояснением механики + чипы-участники по паттерну «дней недели», валидация «хотя бы один», подсказка при отсутствии пользователей); RescheduleChoreDialog (дата/datetime по track_date_only, преффилл rescheduled→next_execution, точечный исполнитель необязателен) и MergeChoresDialog (селект «Поглотить», Alert о необратимости, destructive-подтверждение) — вложенные в карточку дела (Radix portal, ESC закрывает верхний), онлайн-only (disable + title-подсказка); факты «Перенесено на …» + «сбросить» и подвал «Перенести… / Объединить… / Изменить» в карточке; RescheduledBadge («перенесено», CalendarOff, bg-muted) в строке обзора.
- i18n: +34 ключа ru/en (типы/подсказки назначений, перенос, merge, валидация).
- Тесты 199 (было 188): юнит assignment/reschedule-маппинг (8) + интеграция (3): форма с назначениями (PUT body assignment_type/config + пересчёт {chore_id:1}), диалог переноса (двухколоночный PUT + пересчёт), диалог объединения (POST merge); фикстуры — 2 пользователя, дефолтный хендлер пересчёта.
- Вороты: tsc 0; eslint 0 ошибок (7 известных RHF-предупреждений); system-check-9 вживую на одноразовых делах с уборкой: назначение who-least-did-first → config "1", next_assigned 1, view показывает Demo User; перенос → rescheduled_date сохранён, view next_execution сдвинут, is_rescheduled 1; сброс → null; merge → поглощаемое 404, журнал 2 записи у оставшегося; vision QA 9: 7 скриншотов (бейдж переноса, форма с назначениями, карточка с действиями, диалоги переноса/merge, dark, мобайл 390px) — VLM 7/7 «ЧИСТО» (данные сида не тронуты — диалоги открывались и отменялись, бейдж через временную API-дату со сбросом); прод-сборка: CSP nonce ✓, /api/connection 200 ✓; deps: 0 prod vulns.
- Доки: design.md v2.5 §12; architecture.md «Хвосты бытового блока (0.9.0)»; gotchas №34; runbook «Сид 0.9.0 — без изменений данных» (assignment_config ссылается на id пользователей — в сид не идёт); CHANGELOG, VERSION 0.9.0, plans/009 → done.
- Релиз 0.9.0+build.23: архивы deploy/github + SHA256SUMS (проверены sha256sum -c), SBOM 704 компонента; коммиты d8bfc3a (код) + релиз-коммит.

Итерация #9 — Хвосты бытового блока
Сделано:  Назначения дел из фронта (4 типа ротации, чипы участников, точечный пересчёт после сохранения — семантика choreform.js); перенос выполнения (диалог, факт+сброс в карточке, бейдж «перенесено» в обзоре); объединение дел с предупреждением о необратимости; calculate-next-assignments с телом {chore_id}; printlabel задокументирован как железо-зависимое исключение
Ворота:   unit/integration 199/199 · tsc 0 · lint 0 ошибок (7 известных предупреждений) · system: живой golden path назначение/перенос/сброс/merge на одноразовых данных с уборкой ✓ · vision: 7 скриншотов, 7/7 «ЧИСТО» · прод-сборка CSP nonce ✓ · deps: 0 prod vulns
Уровни:   L2 (новая функциональность в рамках критерия приёмки модуля «полное покрытие API») — направление продолжение стоящего мандата бытового блока после закрытия роадмапа ТЗ; отложенные хвосты (openfoodfacts-lookup, QU-мастер мобайл) по-прежнему ждут решения человека
Вопросы:  Роадмап ТЗ исчерпан, хвосты бытового блока закрыты. Остались вне фронта по решениям человека: openfoodfacts-lookup штрихкодов («пока не разрабатываем»), QU-мастер конверсий на мобайле; printlabel — железо-зависимое исключение (задокументировано). Дальше без нового направления — только сопровождение.
Дальше:  Ожидание направления человека; кандидаты при возобновлении — lookup штрихкодов, QU-мастер, либо новые модули ТЗ следующего уровня

Stage Summary:
- Релиз 0.9.0+build.23 собран и проверен; бытовой блок доведён до паритета со штатным UI Grocy: ротация ответственных, перенос выполнения, объединение дел.
- Ключевые артефакты: download/deploy-0.9.0.zip, download/github-0.9.0.zip, download/SHA256SUMS.txt, download/kladovaya-sbom.json, docs/project/vision-qa-9/, scripts/system-check-9.sh, scripts/vision-qa-9.sh, scripts/vlm-qa-9.mjs.
- SHA256: deploy af23ab86e6ef41444dc421a9630122e9a84921e077a685b6dd25e0382cbf1c09; github c8e27c151e8c3465bf01d80db9a3590f0971274703e4d0aeb30b5ec2ff54c2fa.

---
Task ID: 10
Agent: main (Z.ai)
Task: Итерация #10 — «Оболочка 2.0: профиль, календарь, свои активы» (plans/010, релиз 0.10.0)

Work Log:
- Направление человека (3 пункта + общий знаменатель «зрелый UI/UX, в рамках API, просто»): календарь отдельно в сайдбаре + карточка дня (расписание + «создать»); кастомные активы в сайдбаре с полноценным UI; аватар+логин сверху слева (проверить поддержку Grocy), меню — тема + «настройки», настройки из сайдбара убрать.
- Разведка аватаров (вживую, скрипт check-avatar-live.sh): Grocy ПОДДЕРЖИВАЕТ — users.picture_file_name, файлы группы userpictures (PUT сырыми байтами 204, GET force_serve_as=picture → image/png с GD-перекодировкой), PUT /users/1 с picture_file_name 204. Контрактные выводы (gotchas №35а): EditUser перезаписывает ВСЕ 4 колонки (username/first/last/picture) — шлём полный набор из GET /user; GET /users/{userId} НЕ существует (пустой ответ); PERMISSION_USERS_EDIT_SELF — свой профиль можно каждому; password опционален (пустой → не меняется). Права/порядок как у картинок: строка → файл → уборка старого.
- Блок аккаунта (модуль user): useCurrentUser (GET /user, демо-массив нормализуется, enabled по connection), UserAvatar (BFF-картинка → инициалы → Person офлайн; onError-фолбэк), UserMenuButton (Radix dropdown-menu — новый ui-компонент: тема-радио system/light/dark через next-themes + «Настройки»; SSR-safe mounted через useSyncExternalStore вместо set-state-in-effect). Сайдбар: юзер-блок сверху (rail — аватар), логотип+таглайн → нижняя строка (BrandMark size-7 + имя); мобайл — блок в шапке слева, шестерёнка убрана. useSaveAvatar + секция «Профиль» в настройках (превью 80px, «Другое фото»/«Убрать фото»; file input sr-only — виден скринридерам и автотестам).
- Календарь → отдельный экран (view=calendar): клик по дню (ячейка целиком / число-кнопка / мобайл-компакт-сетка с точками) → DayCard: дата, «Расписание» (клиники → сущности), «Задача на этот день» (useSaveTask с due_date дня, POST-тело проверено тестом). Мобайл: агенда → компакт-сетка 7 колонок + карточка. Переходы событий через app-shell: товар/рецепт/план → экраны, дело/батарейка/задача → ?view=household&tab=…&id=N.
- Свои активы: view=assets&entity={слаг} (+&id= запись) — роутер расширен (parseEntity: латиница/цифры/дефис ≤128; parseTab для вкладок быта). Сайдбар: группа «Своё» после Справочников — по пункту на userentity c show_in_sidebar_menu=1 (паттерн штатного сайдбара Grocy, layout default.blade) + «＋» создания; icon_css_class (свободный текст FA) маппится на lucide (asset-icons: 44 имени, последний fa-сегмент, незнакомое → Boxes-generic; AssetIcon-компонент — доступ к словарю через member access, не создаёт компонент в рендере — react-compiler lint). Экран раздела: шапка-иконка+счётчик, описание, чипы полей + «Новое поле», поиск по значениям, список, «⋯»-меню (изменить/удалить с title/hint-подтверждением). Страница записи: назад, факты AssetValue (ссылки кликабельны target=_blank, чеклисты чипами, картинки превью, файлы именем-ссылкой), «Изменить»/«Удалить». Мобайл: «Ещё» bottom sheet (Dialog с bottom-позиционированием): Журнал, Справочники, активы, «Создать свой раздел». Нижний бар: 5 ядра + сканер + «Ещё».
- Переносы: UserentityDialog/UserfieldDialog/UserobjectDialog → модуль assets (форма раздела: чекбокс «Показывать в сайдбаре» + поле иконки с живым превью; saveUserentity пишет show_in_sidebar_menu/icon_css_class — раньше всегда 1/null). Таб «Своё» справочников + CustomDataTab удалены; DeleteConfirmDialog получил опциональные title/hint; значения формы записи через useEntityUserfieldValues (бэка-филл №32). HouseholdView: 4 вкладки, initialTab/focus из роутера, ремоунт ключом; navKey/NAV_ITEMS/TAB_ITEMS переработаны.
- i18n: +nav(calendar/assets/newEntity), +settings(profile/avatar*/account*), +calendar(title/day*), namespace assets (36 ключов), masterData −22 custom-ключа −tabCustom; ru/en.
- Сид 0.10.0: иконка fa-box сущности «Домашний инвентарь» (идемпотентная докладка PUT).
- Тесты 216 (+17): юнит user-assets-shell (инициалы, assetIconName-маппинг, grocyAvatarUrl, parseView/parseTab/parseEntity) + интеграция user-menu (инициалы из GET /user, переключение темы html.dark через меню, «Настройки» навигация) + asset-view (список+чипы, страница записи с rich-значениями, создание записи POST+userfields, stale-deeplink) + calendar-view: 4 теста обновлены + 2 новых (карточка дня по клику, создание задачи с due_date).
- Вороты: tsc 0; eslint 0 ошибок (9 известных предупреждений: RHF+img); unit/integration 216/216; system-check-10 вживую 21/21 (сайдбар/календарный пункт/отсутствие настроек; тема html.dark; профиль; аватар upload ЧЕРЕЗ UI + «Убрать фото» + API-уборка орфана; карточка дня + задача с верным due_date; активы список→запись→меню; быт 4 вкладки + deep-link; мобайл «Ещё»); уроки скрипта: eval-кавычки срезать tr -d '"', find text не видит headings/CSS-uppercase → text_has через innerText.toLowerCase(), закрытие карточки дня до навигации (Radix-оверлей блокирует сайдбар); vision QA 10: 13 скриншотов, VLM 13/13 «ЧИСТО»; прод-сборка: CSP nonce ✓, BFF 200 ✓; deps: prod 0 vulns.
- Релиз 0.10.0+build.25: VERSION, CHANGELOG, архивы deploy/github + SHA256SUMS (sha256sum -c OK), SBOM 704, design.md v2.6 §13, architecture.md «Оболочка 2.0 (0.10.0)», gotchas №35, plans/010 → done; коммиты: код + релиз-доки.

Итерация #10 — Оболочка 2.0
Сделано:  Блок аккаунта с аватаром (Grocy userpictures, загрузка/удаление из настроек, поддержка проверена вживую) и меню тем; календарь — отдельный экран сайдбара с карточкой дня (расписание + быстрое создание задачи на дату); свои активы — пункты сайдбара + полноценный экран раздела и страница записи; мобильная шторка «Ещё»; настройки только из меню аккаунта; таб «Своё» справочников упразднён
Ворота:   unit/integration 216/216 · tsc 0 · lint 0 ошибок (9 известных предупреждений) · system: живой golden path 21/21 (аватар через UI, задача из карточки дня, deep-links, мобайл) ✓ · vision: 13 скриншотов, 13/13 «ЧИСТО» · прод-сборка CSP nonce ✓ · deps: prod 0 vulns
Уровни:   L2 (направление человека: три конкретных требования + общий знаменатель) — детали (маппинг иконок, состав шторки, куда переехал логотип) автономно
Вопросы:  Роадмап человека по оболочке закрыт. Кандидаты дальше: редактирование логина/имени/пароля в профиле (сейчас только аватар), QU-мастер конверсий на мобайле, lookup штрихкодов (решение «пока не разрабатываем» стоит)
Дальше:  Ожидание направления человека; сопровождение и мелкие фиксы

Stage Summary:
- Релиз 0.10.0+build.25 собран, проверен и закоммичен: оболочка доведена до «нормальных систем» — профиль с аватаром, календарь и свои активы первого класса в навигации, мобильная шторка «Ещё».
- Ключевые артефакты: download/deploy-0.10.0.zip, download/github-0.10.0.zip, download/SHA256SUMS.txt, download/kladovaya-sbom.json, docs/project/vision-qa-10/, scripts/system-check-10.sh, scripts/vision-qa-10.sh, scripts/vlm-qa-10.mjs, scripts/check-avatar-live.sh.
- SHA256: deploy 6c4db152c238dc835f8844d0fcee40bf39afb13f89e9444cfb51fe616dbe3d2e; github 134e64a4b755e8d5eb65b5738ffbb0b9de4e50ea3af441aac7a15ba6fd17e2a7.

---
Task ID: 11
Agent: main (Z.ai)
Task: Итерация #11 — «UX простого пользователя» (plans/011, релиз 0.11.0): 10 пунктов обратной связи по оболочке 0.10.0

Work Log:
- Направление человека: иконочный пикер вместо CSS-класса; взгляд не-программиста на весь UI; аватар — в хедер СПРАВА (лого вернуть на место); настройки как в оригинальном Grocy (только UI/UX, без Пользователей/API-ключей); показ только разрешённого ролевой моделью (проверить получение scope по API); журнал — в меню аватарки; переключение вида календаря как в Grocy; настройки — тематическими вкладками; убрать горизонтальный скролл свёрнутого сайдбара; 3 режима списков + пагинация и размер страницы. Вопросы: QU-мастер конверсий пояснить; правка имени/пароля в профиле — не нужна (API-токен); превью не выключать.
- Разведка прав (sparse-клон grocy master в .grocy-src, игнорируется git/eslint): permission_hierarchy — «If the user has the parent permission, the user also has the child permission» (миграция 0110); user_permissions_resolved разворачивает назначенные права ВНИЗ по дереву (ADMIN=корень на все 30). API: GET /objects/permission_hierarchy — чтение без гейта (вживую ✓); GET /users/{id}/permissions — только ADMIN (не-админский ключ НЕ может узнать свой скоп → fail-open, сервер проверяет каждую запись). Карта гейтов записей собрана из GenericEntityApiController/спец-контроллеров: shopping_list→ITEMS_ADD/DELETE, recipes*→RECIPES, meal_plan→RECIPES_MEALPLAN, equipment→EQUIPMENT, users→ADMIN, прочее (tasks/chores/batteries CRUD, userentities/userfields/userobjects)→MASTER_DATA_EDIT; спец-эндпоинты purchase/consume/inventory/transfer/open/edit, track/undo chore, charge/undo battery, complete/undo task, merge chores, edit-self profile. user_settings: GET /user/settings (карта), PUT /user/settings/{key} {"value"} — 204 вживую на демо. Календарные виды штатного Grocy: month/agendaWeek/agendaDay/listWeek (calendar.js, defaultView по ширине экрана).
- Клиент permissions: lib/grocy/permissions.ts (PERMISSION_NAMES 30, resolvePermissionNames — проход вверх по цепочке parent, assignedPermissionIds), endpoints +getPermissionHierarchy, query-keys +permissionHierarchy/userPermissions/userSettings, modules/user/use-permissions.ts (usePermissions → can() c fail-open при unknown, useCanHousehold).
- Оболочка: user-menu — триггер-аватар compact в хедере (align=end), меню: имя/тема-радио/Журнал/Настройки; app-shell — BrandMark+name+tagline в шапке сайдбара (как до #10), toggle внизу, из NAV_ITEMS убран history, MoreSheet — без журнала; мобайл: BrandMark слева + аватар справа. Фикс скролла рейла: rail px-1 (было px-3: 40+24=64 > 56px w-14) + overflow-x-hidden; юзер-блока в рейле больше нет.
- Гейты по правам: NAV_ITEMS/TAB_ITEMS/MoreSheet (модули; «Своё»/Справочники/«Создать свой раздел» → MASTER_DATA_EDIT), HouseholdView вкладки (CHORES/TASKS/BATTERIES/EQUIPMENT + страховка noPermissionTab), StockRow/StockCard/CompactRow быстрые ± (STOCK_PURCHASE/CONSUME), product-detail тулбар (5 STOCK_* + addToList), shopping (добавить/недостающее → ITEMS_ADD; отметить/± → ITEMS_ADD (edit), удалить/очистить → ITEMS_DELETE), recipes-list create (RECIPES), recipe-detail (edit/delete/порции → RECIPES; готовить → STOCK_CONSUME; недостающее → ITEMS_ADD; группировка), chores/batteries/tasks вкладки (track/charge/complete/undo + CRUD MASTER_DATA_EDIT + быстрая задача), equipment (EQUIPMENT), assets (MASTER_DATA_EDIT на раздел/поля/записи), calendar DayCard/Day-вид (быстрая задача), профиль (USERS_EDIT_SELF).
- Кит списков (components/list/): list-prefs.tsx (ListMode cards/table/compact, ListPageSize 10/25/50/100/all; useListPrefs — localStorage kladovaya-list-{key} через useSyncExternalStore+событие; ListDisplayMenu — радио «Вид»+«Строк на странице»; ListPagination «1–10 из N» + prev/next + «N/M»; usePagedItems — клемп+сброс по resetKey/размеру, adjust-state-during-render) и list-views.tsx (ListView: таблица ListColumn[] (hiddenOnMobile), карточки/компакт — li с общими классами). Применено к 8 спискам: stock (дефолт table — прежний вид), chores (колонки Название/Расписание/Следующее/Исполнитель/действия), tasks (✓/Название/Срок/Категория/Исполнитель), batteries (Название/Следующее/Где используется), equipment (Название/Описание/Мануал), recipes (Название/Порций/Стоимость/Статус; карточки — прежняя сетка), assets (титул + show_as_column-колонки), journal (Товар/Кол-во/Тип/Время/undo; slice(0,200) убран). Покупки — осознанно вне (чек-лист, не реестр).
- Календарь: viewMode month/week/day/list + anchor-дата (step по виду, «Сегодня», periodTitle по виду); переключатель-сегмент в шапке; Неделя — 7 колонок (weekDays ISO-понедельник, min-h-64, клик по заголовку дня → карточка); День — инлайн-агенда + DayTaskForm (выделен из DayCard, общий); Список — секции-дни месяца с счётчиками; цвета: DEFAULT_SOURCE_COLOR (дефолты Grocy) + settingString(calendar_color_*) → inline-style (точка + левая рамка пилюли, точки мобильной сетки, чипы-фильтры).
- Настройки: settings-view переписан на Tabs (Общие/Склад/Дом и покупки/Рецепты/Календарь/Профиль/Подключение); модуль use-user-settings (useUserSettings GET, useSaveUserSetting PUT+инвалидация+тост, коэрсеры settingNumber/Boolean/String под «1»/«0»-строки); контролы NumberSetting (blur/Enter коммит, клемп), SwitchSetting, ColorSetting (type=color), ShoppingListSetting (выбор списка автодобавления). Grocy-ключи: stock_due_soon_days, stock_decimal_places_amounts/prices_input/prices_display, stock_default_purchase/consume_amount, chores/batteries/tasks_due_soon_days, shopping_list_auto_add_below_min_stock_amount(+_list_id), recipe_ingredients_group_by_product_group, calendar_color_×5.
- Применение настроек вживую: dueStatusOfItem/filterStock/scheduleStatus/sortChores/filterChores/choreCounts/sortBatteries/batteryCounts — параметр dueSoonDays; formatAmount/formatPrice/ValueText — параметр знаков; stock-overview/product-detail/recipes/журнал передают useDecimalPlaces; recipe-detail — группировка ингредиентов по группам товаров (IngredientRow с group-header строкой).
- UX не-программиста: icon-picker.tsx (36 канонических fa-имён → сетка глифов с человеческими названиями; хранит fa-solid fa-{name}; «Обычный» = null); lib/slug.ts (slugify-транслит, autoSlug c fallback razdel-/pole-+base36); UserentityDialog/UserfieldDialog — поля «код латиницей» убраны, name автогенерируется на сейве; подписи без жаргона (entityCaptionRequired и т.п.).
- i18n: namespace list (12 ключей), assets +43/−4 (icon*×36, picker, caption-required; убраны entityName/fieldName/invalidEntityName/entityIconHint), settings +34 (tab*, grocy-настройки, saving, profileNoEdit), calendar +9 (view*, prevPeriod/nextPeriod/today), household +5 (colName/colNext/colDescription/noPermissionTab), recipes +2, transactions +1 (colTime). ru/en.
- Тесты 248 (+32): юнит permissions 7 (живая иерархия 30 узлов: ADMIN→все; STOCK→себя+6 детей; child не даёт сиблингов; union; пусто), slug 8 (транслит, валидация, fallback), list-prefs 7 (renderHook: дефолты, per-list персист, пагинация/клемп/сбросы/all); интеграция settings-view 6 (7 вкладок, GET-значения, PUT числа по blur, PUT свитча, цвета, профиль), calendar-view +3 (Неделя/Список/День), user-menu +1 (Журнал в меню), asset-view +1 (пикер: сетка, выбор «Ключи», name=domashnyaya-aptechka, icon_css_class=fa-solid fa-key, нет CSS/латиницы-полей). Фиксы типов сборки: exact-опция RTL, дженерик renderHook, AssignedPermissionRow optional-поля (exactOptionalPropertyTypes).
- Вороты: tsc 0; eslint 0 ошибок (9 известных предупреждений RHF+img); unit/integration 248/248; прод-сборка ✓ (после фиксов тест-типов); SBOM 704; vision QA 11: 17 скриншотов, VLM 16/17 «ЧИСТО» + пересъём икон-пикера (sidebar был в рейле, nextjs-портал дев-режима перекрывал кнопку — экран переснят, «ЧИСТО»); превью-сервер работает и НЕ выключается (запрос человека): dev на :3000, подключён к demo.grocy.info.
- Релиз 0.11.0+build.27: VERSION, CHANGELOG, архивы deploy/github + SHA256SUMS (sha256sum -c OK), SBOM, design.md v2.7 §14, architecture.md «UX простого пользователя (0.11.0)», gotchas №36, runbook «Сид 0.11.0 — без изменений данных», plans/011 → done; коммиты: код (96f6696, с исправлением .grocy-src в index) + релиз-доки.

Итерация #11 — UX простого пользователя
Сделано:  Аватар — хедер справа, лого — сайдбар, журнал — в меню аккаунта, рейл без горизонтального скролла; права Grocy (permission_hierarchy + resolve родитель⇒потомки, гейты навигации/вкладок/действий/профиля, fail-open для не-админских ключей — скоп по API получить можно, но только с ADMIN); 8 списков с 3 режимами отображения + пагинация и размер страницы; календарь — 4 вида как в Grocy с цветами событий из user_settings; настройки — 7 тематических вкладок с персональными настройками Grocy (чтение GET + запись PUT на лету, применяются в UI); визуальный иконочный пикер + автогенерация тех-имён транслитом (поля «CSS-класс»/«код латиницей» исчезли)
Вороты:   unit/integration 248/248 · tsc 0 · lint 0 ошибок (9 известных предупреждений) · прод-сборка ✓ · vision: 17 скриншотов, 17/17 «ЧИСТО» (1 пересъём) · SBOM 704 · превью НЕ выключено
Уровни:   L2 (направление человека: 10 конкретных пунктов) — детали (карта гейтов по исходникам, состав вкладок, колонки таблиц, алгоритм resolve) автономно; контрактные выводы вживую+по исходникам (№36)
Вопросы:  Ответы человеку: QU-мастер конверсий — мастер пересчёта единиц мобильного Grocy (покупка в другой единице; наши диалоги в единице товара, конверсии считает сервер — не нужен); правка имени/пароля в профиле снята с роадмапа (API-токен, PUT /users затирает поля). Не-админские ключи не могут читать свой скоп — скрытие best-effort, сервер отклонит запрещённое (задокументировано).
Дальше:  Сопровождение; кандидаты по решениям человека: openfoodfacts-lookup («пока не разрабатываем»), QU-мастер (объяснён — не нужен)

Stage Summary:
- Релиз 0.11.0+build.27 собран, проверен и закоммичен: оболочка выправлена по замечаниям (аватар справа, лого в сайдбаре, журнал в меню, рейл без скролла), ролевая модель водит видимостью элементов/действий, все основные списки получили 3 режима + пагинацию, календарь — 4 вида, настройки — вкладки с живыми Grocy-настройками, формы своих разделов — для не-программиста.
- Ключевые артефакты: download/deploy-0.11.0.zip, download/github-0.11.0.zip, download/SHA256SUMS.txt, download/kladovaya-sbom.json, docs/project/vision-qa-11/, scripts/vision-qa-11.sh, scripts/vlm-qa-11.mjs, docs/plans/011-ux-simple-user.md.
- SHA256: deploy 9fdaed5e4a56264e242a1f157fc6805ccaee1d27876a3ddb4b4add8acc830632; github ecccee468c80912ab8bc49e0829433862c5deb1ef513d8424ef91f7a15e94437.
- Превью-сервер (bun run dev, :3000) оставлен работающим по явному требованию человека.

---
Task ID: 12
Agent: main (Z.ai)
Task: Итерация #12 — «Дашборд + зрелые списки»: 14 пунктов обратной связи по 0.11.0 + 2 вопроса (покрытие API, жизненный цикл активов)

Work Log:
- Получен пакет правок: убрать подсказку «Придумайте название…»; имя/фамилия у аватарки; чек-боксы и массовые действия; не все заголовки таблиц; число строк снизу; кнопка сайдбара наверху справа от аватарки; уменьшить календарь; подписи фильтров склада; фильтры в режиме «таблица»; вопрос о персистентности настроек; убрать надпись про userpictures; инлайн-создание продукта из покупок; убрать дубль добавления в список; страница-дашборд (виджеты 2 размеров по линейке, кликабельные, модалка настроек, склад-показатели как фильтры). Вопросы: покрытие API, жизненный цикл кастомных активов.
- Разведка вживую (agent-browser, 1920×1080): найдена реальная причина «не всех заголовков» — таблица «Своё» (asset-view) рендерит первую колонку (титул записи) с ПУСТЫМ заголовком; у остальных списков заголовки на месте (проверены chores/tasks/batteries/equipment/recipes/journal/stock). Фильтры над таблицами есть во всех режимах — пробелы: у списков «Батарейки»/«Рецепты» нет статусного фильтра, у всех селектов нет видимых подписей. Календарь-месяц: сетка 774px + хром ≈ 1080 — на реальном вьюпорте (~950) даёт прокрутку.

Work Log (продолжение):
- Реализация: view-router — dashboard-лендинг + ?status= для склада (STOCK_STATUSES/parseStockStatus); app-shell — дашборд первым пунктом + в «Ещё», StockOverview(key=status, initialStatus); user-menu — имя у аватарки (compact: max-w-40 truncate, скрыто <md); кнопка сворачивания — в хедере справа от аватарки (из футера сайдбара удалена); подсказки «Придумайте название…»→«Введите название» и userpictures-надпись удалены (ru/en).
- Кит списков: list-prefs — ListPagination в подвале («Строк на странице: [select] · 1–N из M · ‹ x/y ›»), ListDisplayMenu — только режимы; list-filters — LabeledSelect (каптион над селектом); list-selection — useListSelection (ключи строк, сброс по resetKey, переживает страницу/режим) + BulkActionBar + RowCheckbox + pageSelectState/togglePage (indeterminate); ListView — selectionAdapter рисует чек-боксы во всех 3 режимах.
- Применено к 8 спискам: stock (подписи фильтров, bulk «В покупки» через офлайн-шов shopping.add, SHOPPINGLIST_ITEMS_ADD), chores (bulk «Отметить выполненными»/«Удалить», подписи Статус/Сортировка), tasks (bulk «Завершить»/«Удалить», подпись Категория), batteries (НОВЫЙ статусный фильтр + bulk «Зарядить»/«Удалить»), equipment (bulk «Удалить»), recipes (НОВЫЙ статусный фильтр можно-приготовить/не-хватает + bulk «Удалить»), assets (фикс: колонка-титул получила заголовок = caption поля-источника или раздела; bulk «Удалить» записи), journal (подпись «Тип» у фильтра; без массовых — undo по одной, задокументировано). Покупки — не реестр (чек-лист), осознанно вне.
- Дашборд (modules/dashboard/dashboard-view.tsx): реестр 16 виджетов (13 small 1×1 + 3 wide 2×1, h-28 — единая линейка), grid-cols-2/md:4, права режут группы (те же гейты, что навигация); данные — существующие кэшируемые хуки; клики: складские показатели → ?status= диплинки, mealplan → план, household-табы, view-навигация; модалка «Виджеты» (группы, чек-боксы, «Показать все») → localStorage kladovaya-dashboard (useSyncExternalStore).
- Покупки: MultiAddDialog удалён (7992 строк кода с диалогом заметок); InlineAddProduct — подсказки + «Добавить заметку «имя»» (POST /objects/shopping_list) + «Создать продукт «имя»» (ProductFormDialog получил defaultName/onSaved(productId) — продукт после создания сразу добавляется в список, qu_id опускается — Grocy берёт единицу покупки). Тесты shopping-view переписаны под инлайн-флоу (3 новых кейса).
- Календарь: ячейки min-h-28→min-h-24 (xl:26), p-1.5→p-1, дата size-6→5, пилюли h-6→h-5 text-[11px], шапка дней py-2→1.5 — сетка 774→630px; при 940px вьюпорта низ сетки 829px (без прокрутки).
- Настройки → Общие: карточка «Как сохраняются настройки» (localStorage устройства / user_settings Grocy / зашифрованная cookie подключения) — ответ на вопрос #10 и в UI, и в чате.
- Тесты: +13 (261 всего): list-selection 9 (toggle/count/clear/resetKey/страничное состояние/togglePage), dashboard интеграционные 3 (сетка двух размеров + подписи, диплинк ?status=due_soon → onNavigate stockStatus, модалка скрывает виджет → localStorage), shopping инлайн 3 (продукт по подсказке, заметка, диалог создания с предзаполненным именем); user-assets-shell — дашборд-дефолт; list-prefs тесты без изменений (API хука не менялся).
- Вороты: tsc 0; eslint 0 ошибок (9 известных предупреждений RHF+img); vitest 261/261; прод-сборка: CSP nonce+strict-dynamic ✓, / и /?view=dashboard 200, BFF 200; превью :3000 живое (требование человека).
- Живой system-check (1920×1080 + 940px + 390px): диплинки ?status= (below_min → 2 строки, due_soon применён; попутно найден и починен демо-мусор stock_due_soon_days=86844 → 5, gotcha №37); массовое «В покупки» ×2 — подтверждено по API (2 записи созданы, удалены после проверки); массовая отметка дел ×2 + undo ×N по API (демо-даты восстановлены в разумные состояния); создание продукта из покупок (диалог «Добавить · Товары» с предзаполненным именем); сворачивание сайдбара из хедера 256↔56; календарь в 940px без прокрутки; mobile: дашборд 2 колонки, таблица без Места/Цены; VLM-аудит скриншотов: подписи фильтров ✓, чек-боксы ✓, панель массовых действий ✓, пагинация в подвале ✓, дашборд 4-колоночная сетка с 2×1 ✓, имя у аватарки ✓.
- Ответы человеку: (1) настройки — 3 слоя персистентности; (2) покрытие API — клиент 87/87, в UI не выведены админ users (план 006 отклонён), печать этикеток ×6, системные отладочные ×4, внешний lookup (решено не разрабатывать), ~15 готовых кандидатов (merge/copy, price-history, by-barcode inventory/open/transfer, add expired/overdue); (3) жизненный цикл активов — см. финальный ответ: реализуем на фронтенде без изменения Grocy (userfields-даты/статусы + клиентские правила + календарь/дашборд), либо поляLifecycle на продуктах.
- Релиз 0.12.0+build.29: CHANGELOG, VERSION, архивы deploy/github + SHA256SUMS (sha256sum -c OK), SBOM 704, design.md §15, architecture.md, gotchas №37, plans/012 → done; коммиты: код 969bbea + релиз-доки 382b2f2.

Итерация #12 — Дашборд + зрелые списки
Сделано:  Дашборд-лендинг (16 виджетов строго 1×1/2×1, кликабельные, складские показатели — фильтрами ?status=, модалка виджетов, localStorage); чек-боксы и массовые действия во всех списках; пагинация «Строк на странице» в подвале; подписи фильтров + новые фильтры (батарейки/рецепты); имя у аватарки + кнопка сайдбара в хедере; календарь компактнее; единый инлайн-флоу покупок (заметка/создание продукта); фикс заголовков «Своё»; карточка персистентности настроек
Ворота:   unit/integration 261/261 · tsc 0 · eslint 0 ошибок (9 известных предупреждений) · system: живые проверки диплинков/массовых действий/инлайн-создания ✓ · vision: 12 скриншотов VLM ✓ · прод-сборка CSP nonce ✓ · deps: prod 0 vulns (без новых зависимостей)
Уровни:   L2 — направление человека (14 пунктов), детали (карта виджетов, состав массовых действий, судьба MultiAddDialog) автономно
Вопросы:  Ответы даны в чате: персистентность настроек (3 слоя), покрытие API (клиент 87/87, UI-пробелы перечислены, админ/печать/lookup — вне охвата по решениям), концепция жизненного цикла активов
Дальше:  Сопровождение; кандидаты: вывести в UI price-history/merge/copy, add expired/overdue, by-barcode операции; жизненный цикл активов — ждём решения человека

Stage Summary:
- Релиз 0.12.0+build.29 собран, проверен и закоммичен: дашборд как лендинг, массовые действия и зрелая пагинация во всех списках, единый флоу добавления в покупках, календарь без прокрутки.
- Ключевые артефакты: download/deploy-0.12.0.zip, download/github-0.12.0.zip, download/SHA256SUMS.txt, download/kladovaya-sbom.json, docs/project/vision-qa-12/, docs/plans/012-dashboard-mature-lists.md.
- SHA256: deploy 08d2bb4d88cf872a5164062317e72cd1884116de9906e469623b89cc69b81a3e; github 8e399a3413f383fec41e54b81b3a5200be330412073708428cb8c98472a5b68d.
- Превью-сервер (bun run dev, :3000) оставлен работающим по явному требованию человека.

---
Task ID: 13
Agent: main (Z.ai)
Task: Итерация #13 — «Дашборд v2 + сверка с RULES.md»: 12 пунктов обратной связи по 0.12.0

Work Log:
- Разведка: RULES.md перечитан полностью (673 строки, ворота 2.2/13, Прил. А); live-осмотр шапки склада (поиск top=169 vs селекты 189 — «уехал» из-за отсутствия подписи у поиска), сетки дашборда (дыры: 13sm+3w → неполные ряды), юзерфилдов демо (поля быта — сид итерации #8; «Тест» — мусор от it.7), файлов оборудования (files.ts putFile/deleteFile, b64-имена).
- Дашборд v2: секции (SECTION_ORDER) с маленькими заголовками; реестр 22 виджетов (13+3 новых: tasksOverdue/afterPurchase/recipesTotal + 3 графика); раскладка секций кратна 4 колонкам (2 на мобайле) — дыр нет: Склад 6sm+w+2w, Покупки 2sm+w, Дом 6sm+w, Рецепты 2sm+w; h-32 у всех карточек; под-подписи (sub); WidgetCard.loading/children; подпись «Показатели хозяйства». Графики: dashboard-logic.ts (weeklyExpenses по ISO-неделям из /stock/log [purchase, не undone, price×amount, фолбэк row_created_timestamp]; dueTimeline из /stock по best_before_date c isToday; stockValueByGroups топ-5) + dashboard-charts.tsx (BarChart/HBarChart CSS-бары, title-тултипы, today=warning) — 0 новых зависимостей. Декомпозиция: dashboard-view(665)+dashboard-settings(244)+dashboard-charts(74)+dashboard-logic(115) — под лимитом 500 кроме view (665, задокументировано). Фикс i18n-артефакта «dashboard.dueChart» (label без параметров → next-intl error fallback) — найден VLM.
- Чипы-фильтры: components/list/status-chips.tsx (пилюля+счётчик, aria-pressed, активная=primary); склад/дела/задачи/батарейки: StatCard-ряды удалены, статусы теперь чипы с живыми счётчиками; задачи получили статусный фильтр overdue/today (todayIso, matchesFilters); LabeledSelect статусов убраны (чипы их заменяют), sort/категория остались.
- Шапка склада: у поиска каптион «Поиск» — все контролы на одной линии (проверено: top 93=93); search flex-1, селекты Место/Группа/Сортировка; инлайн-создание: дропдаун «Создать продукт «имя»» → ProductFormDialog(defaultName) → onSaved(productId) → useStockProduct → PurchaseDialog (цепочка проверена вживую: товар 68 создан, пополнен amount=1, появился в стоке; тест-данные убраны).
- Кнопка сайдбара: в шапке сайдбара справа от лого (expanded: BrandMark+name+PanelLeftClose; rail: PanelLeftOpen по центру); из хедера приложения убрана.
- Оборудование: EquipmentFormValues.manual ({replace|remove}+oldManualFileName) + UI (file input accept=pdf, «Другой PDF»/«Убрать», имя файла); useSaveEquipment: строка → DELETE старого файла (swallow) → PUT байтов equipmentmanuals; проверено вживую (мультиварка: test-manual.pdf, GET 200 application/pdf; демо возвращено).
- Справочники: «Локации»→«Места» (en Places), иконка Books убрана, бейджи-счётчики всем вкладкам (TabCount); вкладка «Свои разделы» (userentities CRUD: иконка, бейдж «В меню», UserentityDialog) и «Свои поля» (LabeledSelect сущности: Товары|Дом·Дела/Батарейки/Оборудование/Задачи|userentity-*, список полей с типом+«обязательное», UserfieldDialog); UserfieldDialog переведён с entity:Userentity на entityKey:string (стандартные сущности без объекта-сущности); asset-view: чипы-редакторы полей и пункт «Новое поле» удалены (определения — в Справочниках), диалог fieldDialog убран.
- Настройки: карточка «Как сохраняются настройки» перенесена Общие→Подключение; строка «Валюта учёта» из GET /system/config (демо: USD).
- Демо-чистка: userfield «Тест» (id 13) удалён через API + идемпотентная уборка в seed-demo.mjs.
- Инцидент стенда: demo.grocy.info с вечера 2026-10-19 отдаёт 200+text/html+пусто на /stock/log, /stock/bookings, /stock/transactions (остальное живо) — журнал в UI корректно показывает ошибку+retry; задокументировано (gotchas №38, runbook); интеграционные тесты журнала — MSW, независимы.
- Тесты: 265/265 (+4 dashboard-logic: недели/дип-фолбэк/окно-14/группы-топ; обновлены: shopping инлайн [без изменений], asset-view [чипов определений больше нет], dashboard [точное имя кнопки], household [findAllByText «Без расписания» — чип+бейдж], stock-overview [чипы вместо «1 позиция»]); tsc 0; eslint 0 ошибок (9 предупреждений RHF+img); прод-сборка CSP nonce+strict-dynamic ✓, BFF ✓; deps 0 vulns; SBOM 704 (0 новых пакетов).
- Vision QA 13: 15 скриншотов (1920×1080 + 390×844): дашборд до/после/финал, склад до/после, рейл, дела-чипы, справочники (вкладки/разделы/поля со сменой сущности на Задачи), оборудование-инструкция, настройки-подключение, мобайл-дашборд; VLM-вердикты: секции ✓, сетка без дыр ✓, заголовки читаемы ✓, чипы со счётчиками ✓, выравнивание шапки ✓; находка «dashboard.dueChart» исправлена и переснята.
- Сверка с RULES.md (отчёт в чате): ворота 2.2 зелёные; strict-флаги все ✓ (вкл. exactOptionalPropertyTypes); 0 any/@ts-ignore/TODO; отклонение — 500-строк (10 файлов-долгов; в этой итерации декомпозированы stock-overview и dashboard); дока обновлена в той же итерации: tz.md (роадмап до #13 + §7 состояние), README, design §16, architecture, security (самоаудит 0.13.0), runbook (сид 0.13.0), gotchas №38, plans/013.
- Релиз 0.13.0+build.32: VERSION, CHANGELOG, архивы deploy/github + SHA256SUMS (sha256sum -c OK), SBOM; коммиты: код 86474db + релиз-доки.

Итерация #13 — Дашборд v2 + сверка с правилами
Сделано:  Дашборд с секциями/графиками/под-подписями (сетка без дыр, 0 зависимостей); чипы-фильтры со счётчиками вместо мини-дашбордов (задачи получили статусный фильтр); кнопка сайдбара у лого; шапка склада выровнена; инлайн-создание товара со склада (форма→пополнение→таблица); инструкции оборудования PDF; справочники «Места»/счётчики/«Свои разделы»+«Свои поля»; валюта в настройках; демо-чистка; сверка RULES + доки
Ворота:   unit/integration 265/265 · tsc 0 · eslint 0 ошибок (9 известных предупреждений) · system: живые цепочки (создание товара, PDF, чипы) ✓ · vision: 15 скриншотов VLM ✓ · прод-CSP ✓ · deps: 0 vulns (0 новых пакетов)
Уровни:   L2 — направление человека (12 пунктов), детали (состав виджетов, устройство графиков, раскладка секций) автономно
Вопросы:  Ответы в чате: свои поля задач (userfields Grocy, демо-данные it.8, управление в Справочниках→Свои поля), валюта (CURRENCY инстанса из /system/config). Известное отклонение: 10 файлов >500 строк — план декомпозиции в tz.md §7
Дальше:  Сопровождение; кандидаты: декомпозиция файлов-долгов, вывод price-history/merge/copy в UI, жизненный цикл активов (ждёт решения)

Stage Summary:
- Релиз 0.13.0+build.32 собран и проверен: дашборд стал главным информационным экраном (графики, секции), списки закрыты чипами-фильтрами, определения своих данных — в Справочниках.
- Ключевые артефакты: download/deploy-0.13.0.zip, download/github-0.13.0.zip, download/SHA256SUMS.txt, download/kladovaya-sbom.json, docs/project/vision-qa-13/, docs/plans/013-dashboard-v2-rules-audit.md.
- SHA256: deploy 402c786b6e917abf8aa690514948c97b16edff0aab7534dca628b93cdcf72375; github aa8810c29fd8df712f88260e7e518a2cd0a3229675b2e3c6246cb1546ef0ba31.
- Превью-сервер (bun run dev, :3000) оставлен работающим по требованию человека.

---
Task ID: 24
Agent: main (Z.ai)
Task: Итерация #23 — 12 пунктов обратной связи по 0.22.0 + восстановление потерянного кода из архива

Work Log:
- ИНЦИДЕНТ: песочница откатила /home/z/my-project к коммиту 0.13.0 — несохранённые итерации #14–#22 (QR, настройки нижней панели, свайпы, lifecycle) отсутствовали в рабочем дереве. Код найден по требованию человека: /tmp/my-project (PolarFS) содержал снимок и релизные архивы; github-0.22.0.zip (build.58) — источник правды. Восстановление: src/tests/public/конфиги из архива, docs/scripts/инфраструктура из /tmp, .env на demo.grocy.info, bun install (+uqr). Гейты: 314/314, tsc 0, eslint 0 — коммит «Восстановление итераций #14–#22».
- П1 Редактор вариантов: options-editor.tsx (FieldOptionsEditor) — элементы с переименованием/«−»/«+»/Enter, переключатель «По одному»/«Текстом» (массовый ввод), splitOptions; UserfieldDialog хранит массив, config собирается на сейве. Оба list-типа (+legacy dropdown-list).
- П2 Отчёты: reports-dialog.tsx (меню аккаунта → «Отчёты…»): склад/покупки/журнал/свои разделы; XLSX через собственный writer lib/xlsx.ts (zip из local headers + central directory + EOCD на CompressionStream deflate-raw, CRC32, inlineStr; 0 зависимостей — npm «xlsx» имеет advisory); PDF — печатная вьюха #print-report + @media print (window.print → «Сохранить как PDF»). БАГА НАЙДЕНА И ПОЧИНЕНА в процессе: лишний u16 в обоих zip-заголовках смещал поля — python zipfile валидация (testzip OK) + раунд-трип тесты.
- П3 Экспорт/импорт: BulkActionBar + onExport («XLSX») — склад/задачи/дела/активы; ImportProductsDialog (Справочники → Товары): lib/xlsx-reader.ts (central directory + DecompressionStream + DOMParser; inlineStr/sharedStrings/числа), маппинг колонок по заголовкам, матчинг единиц/мест/групп по имени, дубли по имени, предпросмотр, массовое создание POST /objects/products.
- П4 Checkout: видимые подписи «Позиция/Кол-во/Цена» над списком.
- П5 «В список покупок…»: add-to-list-dialog.tsx — радио-список + инлайн создание (POST shopping_lists → сразу добавление позиции); product-detail кнопка открывает модалку.
- П6 Акценты: корень «потёкших» цветов — свотчи красились style=var(--primary) (одна переменная документа → все 7 одним цветом). Фикс: .accent-swatch[data-accent-swatch] классы в globals.css (light/dark, значения зеркалят палитры). Численная верификация: 7 свотчей → 7 уникальных computed цветов, 0 inline-стилей.
- П7 Вкладка «Навигация»: TabsTrigger lg:hidden (настройка нижней панели — только мобилки).
- П8 «Дела» → «Хозяйство» (nav/household.title/dashboard group/settings section; en Errands→Household); вкладки внутри раздела остались «Дела»/«Задачи» — конфликта нет.
- П9 Журнал кастомного актива — ответ человеку (см. Вопросы): записи пишет переход статуса в карточке записи (жизненный цикл, вариант B итерации #14): авто-сущность «Журнал · <раздел>» (в навигации скрыта), поля Запись/Дата/Из/В/Комментарий/Кто; UI — таймлайн в карточке записи + включение журнала в настройках раздела.
- П10 Журнал операций: стенд demo.grocy.info отдаёт 200 + пустой text/html на /objects/stock_log (gotchas №38, с 2026-10-19). Клиентский guard в grocyRequest: ok + content-type ≠ JSON → GrocyApiError("server") → «Ошибка сервера Grocy» + повтор (было «неожиданный формат данных», читалось как баг клиента). На момент QA стенд частично восстановился — журнал отдаёт данные.
- П11 Фильтры столбцов: ListColumn.filterText + ColumnFiltersState + useColumnFilters (AND, case-insensitive, whitespace-игнор) + вторая строка thead с инпутами (hiddenOnMobile уважается); подключено: журнал (Товар/Тип), задачи (Задача/Категория/Исполнитель), дела (Название/Исполнитель), батарейки (Название/Где), оборудование (Название/Описание), активы (титул + колонки-поля). Склад оставлен со своими 4 фильтрами (собственная таблица).
- П12 Десктоп-проход: VLM 13 скриншотов (vision-qa-23) — наложений/обрезаний нет; шапка склада spread=0 (контролы на одной линии).
- Тесты 334 (+20): xlsx 4 (zip-структура/inflate/round-trip/A1), column-filters 5, options-editor 7, reports-dialog 2 (права + hint при битом журнале), checkout-labels 1, settings-view +accent-swatches (7 уникальных тегов, 0 inline) и фикс «Хозяйство»; хуки вынесены до isError-return (rules-of-hooks, batteries/chores).
- Гейты: tsc 0; eslint 0 ошибок (9 известных предупреждений RHF+img); vitest 334/334; QA: VLM 13 скринов (десктоп+мобайл) чисто; МАТЕМАТИКА: свотчи 7/7 цветов, инпуты внутри ячеек, main paddingBottom 80 ≥ nav 57, docOverflowX=false, журнал fits=true, колоночный фильтр «Task3» → 1 строка.
- Релиз 0.23.0+build.37: VERSION, CHANGELOG (12 пунктов + восстановление), архивы deploy/github + SHA256SUMS (sha256sum -c OK).

Итерация #23 — 12 пунктов + восстановление
Сделано:  Код #14–#22 возвращён из github-0.22.0.zip; редактор вариантов (элементы +/−, «по одному»/«текстом»); отчёты XLSX/печать из меню аккаунта (writer 0 зависимостей, zip-фиксы, python-валидация); экспорт выделенных XLSX ×4 списка; импорт товаров из XLSX; «В список покупок…» с выбором списка и инлайн-созданием; подписи колонок в «Оформить покупку»; фикс акцентов (per-accent CSS, 7/7 цветов); «Навигация» только мобилки; «Дела»→«Хозяйство»; понятная ошибка журнала (guard content-type); фильтры столбцов ×6 списков
Ворота:   unit/integration 334/334 · tsc 0 · eslint 0 ошибок (9 предупреждений) · vision: 13 скриншотов VLM чисто · math: 7/7 цветов свотчей, инпуты в ячейках, паддинги/панель 80≥57, фильтр Task3→1 строка · архивы sha256 OK
Уровни:   L2 (направление человека: 12 пунктов) — детали (структура zip, маппинг колонок импорта, состав колоночных фильтров) автономно; XLSX/PDF без новых зависимостей (RULES.md 4.2)
Вопросы:  П9 (журнал активов) — отвечен в чате: записи пишет переход статуса (lifecycle), UI — таймлайн карточки; П10 — стенд бит частично, guard добавлен, при полном восстановлении всё работает
Дальше:  Сопровождение; кандидаты: экспорт XLSX остальных списков (батарейки/оборудование/рецепты), фильтры столбцов склада (в собственную таблицу), CSV-импорт

Stage Summary:
- Релиз 0.23.0+build.37 собран и проверен: все 12 пунктов обратной связи закрыты, потерянный код восстановлен из архива, ворота зелёные (334 теста, VLM + математика).
- Ключевые артефакты: download/deploy-0.23.0.zip, download/github-0.23.0.zip, download/SHA256SUMS.txt, docs/project/vision-qa-23/, scripts/vision-qa-23.sh, scripts/math-qa-23*.sh, src/lib/xlsx.ts, src/lib/xlsx-reader.ts, src/modules/reports/, src/modules/shopping/add-to-list-dialog.tsx, src/modules/assets/options-editor.tsx, src/modules/master-data/import-products-dialog.tsx.
- Превью-сервер (bun run dev, :3000) оставлен работающим по требованию человека.

---
Task ID: 25
Agent: main (Z.ai)
Task: Итерация #24 — дорожная карта после 0.23.0: CSV-импорт товаров, экспорт XLSX остальных списков, фильтры столбцов склада

Work Log:
- ИНЦИДЕНТ ПЕРЕДАЧИ КОНТЕКСТА: продолжение сессии принесло резюме, где партия из 12 задач (итерация #23) числилась «потерянной». Сверка диска/git/журнала показала: партия закрыта релизом 0.23.0+build.37 (коммиты 10-21 04:15–05:13, все 12 пунктов, 334 теста). Действие по «Продолжаем» — итерация по задокументированным кандидатам из «Дальше» итерации #23: экспорт XLSX батарейки/оборудование/рецепты, фильтры столбцов склада, CSV-импорт.
- CSV-ридер: src/lib/csv-reader.ts (0 зависимостей) — readCsv → XlsxReadResult (один конвейер с XLSX): UTF-8 с фатальной проверкой → откат Windows-1251 (типовой CSV русского Excel), BOM, автоопределение разделителя по первой строке вне кавычек (; , таб), автомат RFC 4180 (кавычки с вложенными разделителями/переводами строк, "" → "), CR/LF/CRLF, хвостовой перевод строки не создаёт пустую строку. Гочей: Node TextDecoder("windows-1251") требует full-icu — в песочнице есть.
- Диалог импорта: /\.csv$/i → readCsv, accept=".xlsx,.csv", i18n «Импорт XLSX / CSV» (ru/en).
- Экспорт: BulkActionBar.onExport в batteries-tab (Название/Следующее/Где используется), equipment-tab (Название/Описание с очисткой HTML/Инструкция), recipes-list (Название/Порций/Стоимость/Статус словами бейджей — recipeExportStatus). Все основные списки выгружаются.
- Склад: useColumnFilters подключён к собственной таблице (дескрипторы filterText: Продукт/Срок/Место); вторая строка TableHeader с инпутами h-8 (Место скрыта <md); resetKey выделения и пагинации включает значения фильтров; массовые действия — по отфильтрованному списку. UX-нюанс, пойманный тестом: пустое от колоночных фильтров состояние НЕ должно подменять таблицу (иначе фильтры нельзя очистить) — условие пустоты оставлено по items (до колоночных фильтров), как у ListView-списков.
- Тесты 348 (+14): csv-reader 8 (вкл. cp1251 байтами CC EE EB EE EA EE), stock-overview +1 (фильтры Место/Срок: 25→4 строки), import-products 2 (превью+дубли+POST-мок, пустой файл), household +2 и recipes +1 (кнопка XLSX при выделении; recipes — через localStorage mode=table).
- QA вживую (vision-qa-24, 11 скриншотов, VLM 9 проверок): фильтр «Место»=«Кухн» → 25→4 строки; фильтр «Срок»=«2026» → 4; скачивания XLSX валидны zipfile (батарейки: АА пульт ТВ/2026-10-11/Гостиная; оборудование: Dyson + описание без HTML + dyson-v8-manual.pdf; рецепты: Сырники/4/333.75/«не хватает 1 продукта»); импорт CSV через реальный диалог на демо: «Строк: 2 · новых: 2 · дублей: 0» → созданы id 61/62 с маппингом упак./шт + Кладовка + Бакалея → убраны (204). VLM-находка «Срок обрезан на мобайле» сверена с vision-qa-23: прежнее поведение горизонтального скролла, не регрессия.
- Релиз 0.24.0+build.40: VERSION, CHANGELOG, design.md §17, architecture.md (раздел 0.24.0), архивы deploy/github + SHA256SUMS (sha256sum -c OK), SBOM 704 компонентов; состав архивов сверен с allowlist (доки разработки не попали, csv-reader внутри).

Итерация #24 — CSV-импорт, экспорт XLSX ×3, фильтры столбцов склада
Сделано:  Кандидаты из «Дальше» #23 закрыты: CSV-импорт товаров (ридер 0 зависимостей: ;/,/таб, Windows-1251, BOM/CRLF/кавычки; один конвейер с XLSX, вживую на демо с корректным маппингом); «XLSX» в массовых действиях батареек/оборудования/рецептов (колонки зеркалят экран); строка фильтров под заголовками таблицы склада (Продукт/Срок/Место, И/без регистра, сброс выделения)
Ворота:   unit/integration 348/348 (+14) · tsc 0 · eslint 0 ошибок (9 известных предупреждений) · deps: 0 vulns (0 новых пакетов) · vision: 11 скриншотов, VLM 9 проверок (1 находка = прежний скролл-паттерн, сверено с #23) · math: фильтры 25→4 и →4 · живые скачивания XLSX ×3 валидны zipfile · живой импорт CSV → 2 товара с маппингом → уборка · архивы sha256 OK
Уровни:   L1 — штатная реализация задокументированных кандидатов («Дальше» #23) по существующим шаблонам; релиз — устоявшийся ритм проекта (23 релиза подряд)
Вопросы:  нет; восстановление после потери контекста задокументировано выше (партия #23 была закрыта, дублирования не потребовалось)
Дальше:   кандидаты: декомпозиция файлов-долгов (10 файлов >500 строк, план в tz.md §7), вывод price-history/merge/copy в UI, CSV/XLSX-экспорт журнала операций, синхронизация выделения с колоночными фильтрами остальных списков (resetKey)

Stage Summary:
- Релиз 0.24.0+build.40 собран и проверен: импорт принимает XLSX и CSV, все основные списки выгружаются в XLSX, таблица склада получила колоночные фильтры.
- Ключевые артефакты: download/deploy-0.24.0.zip, download/github-0.24.0.zip, download/SHA256SUMS.txt, download/kladovaya-sbom.json, docs/project/vision-qa-24/, scripts/vision-qa-24.sh, scripts/vlm-qa-24.mjs, src/lib/csv-reader.ts.
- SHA256: deploy d7f1d0079ec5272c407049afab5ac8dbfb374a595e5efcd16856cf527d6eb440; github e906bf2d6778b79b4808f0ae1f27e9d30e52712a21819ade581ffb1291536bd7.
- Превью-сервер (bun run dev, :3000) продолжает работать.

---
Task ID: 26
Agent: main (Z.ai)
Task: Итерация #25 — закрытие релиза 0.25.0 после второго обрыва контекста (код был готов и закоммичен, релизные артефакты отсутствовали)

Work Log:
- ИНЦИДЕНТ ПЕРЕДАЧИ КОНТЕКСТА (второй подряд): сессия оборвалась в момент коммита релиза 0.24.0 — вся итерация #25 (код + 18 тестов + QA-скрипты + 7 скриншотов + CHANGELOG 0.25.0 + tz.md §7) попала в коммит 0801294 с сообщением «Релиз 0.24.0+build.40». Остаток на диске при «Продолжай»: VERSION=0.24.0, архивов 0.25.0 нет, записи журнала нет, дерево чистое. Сверка git/CHANGELOG/tz.md/vitest подтвердила: код #25 готов и идентичен HEAD.
- Закрытие релиза в этой сессии: вороты перепрогнаны заново — vitest 366/366, tsc 0, eslint 0 ошибок (9 известных предупреждений); VERSION → 0.25.0; SBOM регенерирован (704 компонента); build-release.sh 0.25.0 → deploy/github 0.25.0+build.41 (build = rev-list 41 — дерево коммита 0801294, содержащего код #25); верификация: sha256sum -c OK, zipfile testzip OK, VERSION внутри архивов 0.25.0+build.41, новые файлы #25 внутри (csv.ts, product-actions.tsx), утечек docs/* в архивы нет; превью-сервер :3000 перезапущен (HTTP 200).
- Состав итерации #25 (по CHANGELOG и коммиту 0801294, выполнено до обрыва): (1) История цен в карточке товара — секция под «Партиями» (дата/цена/магазин, новые сверху, скрыта пока пуста); схема price-history починена под живой API — shopping_location вложенный объект магазина или null (спека ошибочно заявляла store_id). (2) Копирование и объединение товаров (Справочники → Товары, право STOCK_EDIT) — product-actions.tsx (+182): «Копировать» — POST copy, копия «Copy of …», форма открывается для переименования (created_object_id приходит строкой — z.coerce.number()); «Объединить» — диалог приёмника с поиском и радио-списком, перенос остатков/штрихкодов/журнала, без откката (как у дел). (3) Экспорт журнала операций — чекбоксы + панель массовых действий «XLSX»/«CSV» (4 колонки как у отчётов); src/lib/csv.ts — RFC 4180 + BOM + CRLF, 0 зависимостей; журнал был последним основным списком без выгрузки выбранных строк. (4) resetKey списков дел/батареек/оборудования/своих разделов включает значения колоночных фильтров (и статус-чипы с разделом у активов) — скрытые фильтром строки сбрасывают выделение, как на складе.
- Тесты 366 (+18): price-history 3, csv 8 (новый файл), master-data-merge 3, product-price-history 2, transactions-export 2.
- QA (выполнено до обрыва, артефакты в коммите): vision-qa-25.sh — живой прогон на демо: сид 2 товаров + 2 покупки с ценами → секция «История цен» (snapshot-проверка); выделение в журнале → скачивание XLSX (python zipfile OK) и CSV (BOM + RFC 4180, артефакт scripts/qa25-journal.csv/xlsx); копирование (POST → форма) и объединение (диалог → спаренный POST → поглощённый товар исчезает); тестовые данные убраны. VLM 7 скриншотов (десктоп + мобайл: 01-price-history … 07-mobile-journal-selection).

Итерация #25 — закрытие релиза после обрыва контекста
Сделано:  История цен в карточке товара (схема под живой API: shopping_location — объект); «Копировать»/«Объединить» товары (серверные POST copy/merge, диалог приёмника, фикс created_object_id-строкой); экспорт журнала XLSX+CSV (csv-writer 0 зависимостей, RFC 4180/BOM/CRLF); resetKey выделения учитывает колоночные фильтры остальных списков. Закрытие в этой сессии: ворота перепрогнаны, VERSION/архивы/SBOM/журнал доведены
Ворота:   unit/integration 366/366 (+18) · tsc 0 · eslint 0 ошибок (9 известных предупреждений) · deps: 0 новых пакетов · vision: 7 скриншотов vision-qa-25 (QA-артефакты в том же коммите, что и код; ворота перепрогнаны при закрытии) · живые скачивания XLSX/CSV валидны (zipfile + csv-модуль) · архивы sha256 OK, testzip OK, состав по allowlist
Уровни:   L1 — задокументированные кандидаты «Дальше» #24 (все 3 функциональных закрыты); релиз — устоявшийся ритм проекта (25 релизов подряд)
Вопросы:  нет — код был готов до обрыва, закрытие свелось к верификации и релизным артефактам
Дальше:  декомпозиция файлов-долгов >500 строк (план в worklog #13; текущий счёт с учётом i18n-словарей — 18, из них логика — 16); сопровождение

Stage Summary:
- Релиз 0.25.0+build.41 собран и проверен: история цен, копирование/объединение товаров, экспорт журнала XLSX+CSV, синхронизация выделения с фильтрами. Инцидент обрыва закрыт: код итерации #25 находился в коммите 0801294 (сообщение «Релиз 0.24.0+build.40»), релизные артефакты и запись журнала доведены отдельным коммитом с перепрогоном ворот.
- Ключевые артефакты: download/deploy-0.25.0.zip, download/github-0.25.0.zip, download/SHA256SUMS.txt, download/kladovaya-sbom.json, docs/project/vision-qa-25/, scripts/vision-qa-25.sh, scripts/vlm-qa-25.mjs, src/lib/csv.ts, src/modules/master-data/product-actions.tsx.
- SHA256: deploy 92e6723f65699b125f2e684c2ed4241e570813a26d7c788d88c8a591c1ff52bd; github b96a878fe905f1d2586cd39e775f06cbb901dd718eecc8ba686d9027604027f9.
- Превью-сервер (bun run dev, :3000) перезапущен и работает.

---
Task ID: 27
Agent: main (Z.ai)
Task: Итерация #26 — декомпозиция файлов-долгов: 7 крупнейших файлов (≥715 строк) разрезаны по ответственности, релиз 0.25.1

Work Log:
- Направление: задокументированный кандидат «Дальше» #25 (декомпозиция файлов-долгов, план worklog #13, RULES.md 1.11 «Гигиена файлов»: ≤500 строк, словари локализации не считаются). Исходный долг: 16 логических файлов >500 строк, топ — household-dialogs 1252. Решение: за одну итерацию закрыть 7 худших (все ≥715); метод — механический перенос кода (sed-вырезки + рукописные заголовки/швы), tsc после каждого файла, полный прогон в конце; поведение не меняется, импортная поверхность потребителей сохранена (barrel-реэкспорты household-dialogs/stock-dialogs).
- household-dialogs 1252 → 8 файлов: chore-form-schema (схема zod), chore-assignment-fields (AssignmentHint + ChoreAssignmentSection с Control-пропами), chore-form-dialog (~405), chore-action-dialogs (Reschedule/Merge + dbToInputValue), battery-form-dialog, equipment-form-dialog, task-dialogs (форма+категория), household-dialogs = barrel; общие SaveRow/useWeekdayNames/WEEKDAY_NUMBERS → household-ui. Тесты домохозяйства 59/59.
- app-shell 895 → 5: app-sidebar (NAV_ITEMS + стор рейла + SidebarNav), app-bottom-nav (TAB_ICONS + BottomNav/BottomTab/MoreSheet), use-swipe-navigation (хук свайпов), lazy-views (14 lazy-вьюх + ViewFallback), app-shell (оркестратор + OfflineBanner). Тесты шелла 25/25.
- calendar-view 865 → 4: calendar-shared (SOURCE_* константы, хелперы дат, EventPill, DayTaskForm, DayCard), calendar-grids (MonthGrid десктоп+мобайл, WeekGrid), calendar-agenda (DayAgenda, ListAgenda, CalendarShareDialog), calendar-view (оркестратор с цепочкой видов через компоненты). Тесты календаря 23/23.
- asset-view 752 → 4: asset-table (assetColumns + AssetRowActions/AssetRowContent), asset-section-header (шапка раздела с меню), asset-view 478 (список/фильтры/диалоги). Тесты активов 35/35 (вкл. checkout-labels/lifecycle).
- settings-view 748 → 3: settings-controls (Number/Switch/Color), settings-sections (AccentPicker, ProfileSection, ShoppingListSetting, TabbarSection, GrocySettingsHint), settings-view (SETTINGS_TABS + оркестратор). Тесты настроек 12/12.
- stock-dialogs 732 → 5: stock-dialog-shared (DialogProps + хелперы дат/чисел), purchase-dialog, consume-open-dialogs, inventory-transfer-dialogs, stock-dialogs = barrel. Тесты склада 35/35.
- userfield-controls 715 → 3: userfield-basic-controls (InlineAddValue/useCommitNewOption + PresetList/Checklist/LinkWithTitle), userfield-file-control (FileControl + randomStoredName), userfield-controls (диспетчер UserfieldControl + userfieldTypeLabels + formatUserfieldValue + UserfieldSection). Тесты юзерфилдов 34/34.
- ИНЦИДЕНТ .env: vision QA поймал 503 «no_connection» на все Grocy-запросы — коммит 0801294 (обрыв #25) случайно заменил .env (GROCY_BASE_URL + SESSION_SECRET → мусорная DATABASE_URL, нигде не используемая). Восстановлен из git-истории; dev-сервер перезапущен, BFF снова на demo.grocy.info (system/info: 4.7.1). На релизные архивы не влияло (поставляется .env.example).
- Vision QA (vision-qa-26.sh, 8 скриншотов десктоп+мобайл, VLM vlm-qa-26.mjs): сайдбар/дашборд/хоз/календарь/справочники/настройки/диалог дела/мобайл — 8/8 чисто. VLM-заметки: обрезка пилюль событий в узких ячейках — штатное поведение (truncate); «кнопка N поверх нижней навигации» на мобайл-дашборде — dev-бейдж Next.js Dev Tools, в проде отсутствует. Soft-чеки тура (grid/assignment) сверены снапшотами: сетка месяца рендерится (gridcell «вторник, 29 сентября»…), секция назначений в диалоге («Кому назначается»/«Не назначать») — ложные отрицательные regex тура.
- Ворота: vitest 366/366 (44 файла); tsc 0; eslint 0 ошибок (ровно 9 известных предупреждений RHF+img — бейзлайн не изменился); npm audit --omit=dev 0 vulns (0 новых пакетов); SAST/DAST N/A — чистый перенос кода, маршруты/зависимости/поверхность атаки не менялись; smoke живой: сервер 200, Grocy-данные текут, диалоги работают.
- Долг: 16 → 9 файлов >500 строк (максимум 684 — shopping-view); все новые файлы <500.
- Релиз 0.25.1+build.43 (патч — без функциональных изменений): VERSION, CHANGELOG (декомпозиция + .env-инцидент), tz.md §7, SBOM 704, архивы deploy/github (250/310 файлов, sha256 OK, testzip OK, VERSION внутри, новые файлы сплита внутри).

Итерация #26 — декомпозиция файлов-долгов (7 худших)
Сделано:  household-dialogs 1252→8, app-shell 895→5, calendar-view 865→4, asset-view 752→4, settings-view 748→3, stock-dialogs 732→5, userfield-controls 715→3 — разрез по ответственности, поведение не менялось (barrel-реэкспорты сохранили импорты потребителей); восстановлен .env (инцидент обрыва #25 — 503 «no_connection» на превью, пойман vision QA)
Ворота:   unit/integration 366/366 · tsc 0 · eslint 0 ошибок (9 известных предупреждений) · vision: 8 скриншотов VLM чисто (2 заметки: штатная обрезка пилюль, dev-бейдж Next.js) · smoke живой · deps: 0 vulns (0 новых пакетов) · SAST/DAST: N/A (чистый перенос кода) · архивы sha256+testzip OK
Уровни:   L1 — задокументированный кандидат «Дальше» #25 по правилу 1.11; выбор «7 худших за итерацию» — автономный (контекст одной сессии); релиз-патч 0.25.1 — semver-корректен (без изменений поведения)
Вопросы:  нет
Дальше:  завершение декомпозиции — 9 оставшихся файлов-долгов (shopping-view 684, dashboard-view 670, tasks-tab 668, shopping-dialogs 641, master-data-view 641, master-data-dialogs 548, use-household 539, chores-tab 523, stock-overview 514); далее — сопровождение

Stage Summary:
- Релиз 0.25.1+build.43 собран и проверен: чистая рефакторинговая итерация — 7 крупнейших файлов разрезаны по ответственности без изменения поведения, все ворота зелёные, файловый долг сокращён 16→9 (максимум 684).
- Ключевые артефакты: download/deploy-0.25.1.zip, download/github-0.25.1.zip, download/SHA256SUMS.txt, download/kladovaya-sbom.json, docs/project/vision-qa-26/, scripts/vision-qa-26.sh, scripts/vlm-qa-26.mjs; новые модули: app-shell/{app-sidebar,app-bottom-nav,lazy-views,use-swipe-navigation}, calendar/{calendar-shared,calendar-grids,calendar-agenda}, household/{chore-form-schema,chore-assignment-fields,chore-form-dialog,chore-action-dialogs,battery-form-dialog,equipment-form-dialog,task-dialogs}, stock/{stock-dialog-shared,purchase-dialog,consume-open-dialogs,inventory-transfer-dialogs}, settings/{settings-controls,settings-sections}, master-data/{userfield-basic-controls,userfield-file-control}, assets/{asset-table,asset-section-header}.
- SHA256: deploy 76406b6b1837db9f18c34c90e22d1437710d97e402b42416b1bcbe6784240024; github dfaf6224e4e71a1ae405be74442cd978833b68c2a7b7d8b75d7bc1d6b2ec2214.
- Превью-сервер (bun run dev, :3000) работает на demo.grocy.info (env восстановлен).

---
Task ID: 28
Agent: main (Z.ai)
Task: Итерация #27 — завершение декомпозиции файлов-долгов: оставшиеся 9 файлов >500 строк, релиз 0.25.2

Work Log:
- Направление: задокументированный кандидат «Дальше» #26 (завершение декомпозиции — 9 оставшихся файлов-долгов). Цель итерации — полное выполнение RULES.md 1.11: 0 файлов >500 строк, кроме освобождённых словарей локализации. Метод тот же, что в #26: механический перенос кода по ответственности, tsc после каждого файла, поведение не меняется, импортная поверхность потребителей сохранена (barrel-реэкспорты shopping-dialogs / master-data-dialogs / use-household).
- Инцидент .env (третий): при возобновлении сессии песочница снова затёрла .env (GROCY_BASE_URL+SESSION_SECRET → мусорная DATABASE_URL). Восстановлен git restore; dev-сервер перезапущен, BFF проверен на живом демо (system/info 4.7.1).
- shopping-view 684 → 402 + shopping-rows.tsx 302: ShoppingGroupSection/ShoppingRow/PurchaseChips (строки, группы, чипы покупок) вынесены; оркестратор остаётся.
- shopping-dialogs 641 → barrel 12 + shopping-add-dialogs 188 (InlineAddProduct) + purchase-dialogs 291 (PurchaseName/DeletePurchase/ShoppingPurchaseDialog) + checkout-dialog 202 (CheckoutDialog).
- dashboard-view 670 → 228 + dashboard-grid 480 + dashboard-cards 93: WidgetCard/WidgetRow — в cards; свитч отрисовки 22 виджетов + секции + «все скрыты» — в grid (hooks usePermissions/useCanHousehold/useDashboardPrefs вызываются внутри сетки); оркестратор — агрегации, price, шапка, диалог настроек; пропсы сетки типизированы через ReturnType хуков/логики (DashboardGridProps, 34 поля). DashboardTarget остаётся экспортом dashboard-view (потребители app-shell — type-only), grid берёт import type.
- tasks-tab 668 → 449 + task-columns 230: taskColumns + TaskRowContent (таблица/карточки/компакт). chores-tab 523 → 454 + chore-actions 83: ChoreActions.
- master-data-view 641 → 464 + master-list-shell 98 (RowAction/EntityRow/TabCount/MasterListShell) + simple-entity-tabs 145 (4 таба простых сущностей, onEdit/onDelete колбэками); MASTER_TABS/MasterTab возвращены в оркестратор (первоначально попали в вырезку — поймано tsc).
- master-data-dialogs 548 → barrel 9 + simple-entity-dialog 181 (DeleteConfirmDialog + SimpleEntityDialog) + product-form-dialog 391 (схема + ProductFormDialog).
- use-household 539 → 7 файлов: household-mutation-base 39 (useInvalidation + useScheduleMutationBase + ScheduleOutcome), use-household-queries 92, use-chore-mutations 139, use-battery-mutations 85, use-equipment-mutations 92, use-task-mutations 142, use-household = barrel 46. Сборка scripts/split-use-household.py (перенос по диапазонам строк).
- stock-overview 514 → 428 + stock-table 134: табличный режим (StockTableSection: шапка с выбором страницы, строка колоночных фильтров, ColumnFilterInput) вынесен; карточный/компактный режимы и оркестратор остались.
- Итог аудита: файлов >500 строк в src (кроме i18n-словарей en/ru 954/952) — 0. Долг 16 → 9 (#26) → 0 (#27).
- Ворота: vitest 366/366 (44 файла); tsc 0; eslint 0 ошибок (ровно 9 известных предупреждений RHF+img — бейзлайн не изменился); npm audit --omit=dev 0 vulns (0 новых пакетов); SAST/DAST N/A — чистый перенос кода.
- Vision QA (vision-qa-27.sh, 8 скриншотов десктоп+мобайл): структурный тур по снапшотам 7/8 автоматных чеков (сайдбар/колонки склада/чипы покупок/вкладка задач/действия дел/мобайл-покупки); 8-й чек (вкладка «Места») — регекс-артефакт: клик попал в tablist, вкладка не переключилась; перепроверен вручную точным кликом по табу с пересъёмом скриншота (tabpanel «Места 5»: Fridge/Pantry/Candy cupboard + Изменить/Удалить) и фиксом селектора в скрипте. VLM-проход НЕ выполнен: API в этой сессии не принимает image-content (ошибка 400 «недопустимый type у messages.content, допустим только ['text']»; до этого 25+ минут 429 на все ретраи) — скриншоты заархивированы в docs/project/vision-qa-27/ для отложенного VLM-просмотра; митигация: рефакторинг без изменения поведения + структурные проверки по снапшотам + полные юнит/интеграционные ворота.
- Релиз 0.25.2+build.45 (патч — без функциональных изменений): VERSION, CHANGELOG, tz.md §7 (правило 1.11 выполнено полностью), SBOM 704, архивы deploy/github (269/329 файлов), верификация: sha256sum -c OK, testzip OK, VERSION внутри 0.25.2+build.45, 19 новых файлов сплита внутри обоих архивов, утечек docs/* нет.

Итерация #27 — завершение декомпозиции файлов-долгов (9 оставшихся)
Сделано:  shopping-view 684→402+302; shopping-dialogs 641→barrel+3; dashboard-view 670→228+480+93; tasks-tab 668→449+230; chores-tab 523→454+83; master-data-view 641→464+98+145; master-data-dialogs 548→barrel+181+391; use-household 539→7 файлов; stock-overview 514→428+134 — файлов-долгов 16→0 (словари локализации освобождены правилом); .env восстановлен (3-е затирание песочницей)
Ворота:   unit/integration 366/366 · tsc 0 · eslint 0 ошибок (9 известных предупреждений) · deps: 0 vulns (0 новых пакетов) · vision: структурный тур 7/8 + ручная перепроверка вкладки «Места»; VLM недоступен (API 400 на image-content — скриншоты в vision-qa-27 для отложенного просмотра) · smoke живой · архивы sha256+testzip OK, VERSION внутри, 19/19 новых файлов
Уровни:   L1 — задокументированный кандидат «Дальше» #26 по правилу 1.11; релиз-патч 0.25.2 semver-корректен (без изменений поведения)
Вопросы:  нет
Дальше:   сопровождение; при восстановлении VLM-API — отложенный прогон vlm-qa-27.mjs по архивным скриншотам

Stage Summary:
- Релиз 0.25.2+build.45 собран и проверен: правило RULES.md 1.11 (≤500 строк) выполнено полностью — все 16 файлов-долгов разрезаны за итерации #26+#27, остались только словари локализации.
- Ключевые артефакты: download/deploy-0.25.2.zip, download/github-0.25.2.zip, download/SHA256SUMS.txt, download/kladovaya-sbom.json, docs/project/vision-qa-27/, scripts/vision-qa-27.sh, scripts/vlm-qa-27.mjs, scripts/split-use-household.py; новые модули: shopping/{shopping-rows,shopping-add-dialogs,purchase-dialogs,checkout-dialog}, dashboard/{dashboard-cards,dashboard-grid}, household/{task-columns,chore-actions,household-mutation-base,use-household-queries,use-chore-mutations,use-battery-mutations,use-equipment-mutations,use-task-mutations}, master-data/{master-list-shell,simple-entity-tabs,simple-entity-dialog,product-form-dialog}, stock/stock-table.
- SHA256: deploy a7d118da4daf5b5c64c77f80a0e8ac6f59c767671e00b328d59c66bdd7638ae8; github 2bb0d9c03d4ebe8a05506e7b3e8526ec37bee72ed17232ea3871a77be9caf0dd.
- Превью-сервер (bun run dev, :3000) работает на demo.grocy.info.

---
Task ID: 29
Agent: main (Z.ai)
Task: Итерация #28 — отложенный VLM-прогон итерации #27 (закрытие долговеса Vision QA) + патч-сопровождение зависимостей

Work Log:
- Направление: задокументированный кандидат «Дальше» #27 (сопровождение; при восстановлении VLM-API — отложенный прогон vlm-qa-27.mjs по архивным скриншотам).
- .env восстановлен из git (4-е затирание песочницей при возобновлении сессии: GROCY_BASE_URL+SESSION_SECRET → мусорная DATABASE_URL). Dev-сервер поднят, BFF проверен на demo.grocy.info (system/info 4.7.1).
- Корневая причина провала VLM в #27 найдена и закрыта: скрипты звали zai.chat.completions.create() — этот endpoint принимает ТОЛЬКО текст (400 code 1210 «messages.content.type допустим ['text']»); для изображений нужен отдельный метод createVision() → POST /chat/completions/vision. Проба scripts/vlm-probe-28.mjs (один скриншот) прошла мгновенно — API был доступен всё время, «недоступность» в #27 была ошибкой диагностики (429-окна до 400 отвели на ложный след). vlm-qa-27.mjs поправлен на createVision + thinking disabled.
- Отложенный VLM-прогон по 8 архивным скриншотам docs/project/vision-qa-27/ выполнен (результаты в vlm-results.txt): 8/8 поверхностей чисто — сайдбар/сетка дашборда, таблица склада с фильтрами, чипы покупок+сводка, задачи, дела, справочники (товары/места), мобайл 390px (строки в границах, нижняя навигация цела). 6 автофлагов SUSPICIOUS — ложные срабатывания грубого регекса на отрицаниях («наложений НЕ наблюдается», «нет обрезок»); ручной разбор каждого ответа обязателен, вердикт — чисто.
- Две содержательные заметки VLM проверены по коду, обе = намеренный дизайн: (1) действия строк справочников/склада/активов — ховер-ревил на десктопе (master-list-shell.tsx:47 и др.: md:opacity-0 + md:group-hover:opacity-100 + md:focus-visible:opacity-100, на мобиле всегда видны); (2) в задачах чекбокс «выполнено» + имя-кнопка «изменить» + кнопки действий в колонке (task-columns.tsx) — всё в DOM. Дефектов нет.
- Знание об SDK закэшировано по правилу 5.2: docs/lib/z-ai-web-dev-sdk/{README,api,gotchas}.md — версия 0.0.18, главная мина create≠createVision, паттерн 429-ретраев, заметка о ложных срабатываниях регекса.
- Сопровождение зависимостей: npm outdated → 4 патч-обновления в пределах мажоров через bun (канонический lockfile — bun.lock, Dockerfile frozen-lockfile): @hookform/resolvers 5.9.2, @tanstack/react-query 5.104.5, happy-dom 21.0.4, bun-types 1.4.4 (bun update поднял нижние границы диапазонов в package.json). package-lock.json (локальный, в архивы не входит) перегенерирован из фактического дерева — раньше протухал с 17 окт, аудит мог смотреть неактуальный граф.
- Мажорные кандидаты НЕ обновлялись (правило 4.1 — мажоры всегда L3): lucide-react 0.525→1.61, typescript 5.9→7.0, eslint 9.39→10.13, @hookform/resolvers 5.9→6.0. Вынесены в «Вопросы».
- Ворота: vitest 366/366 (44 файла); tsc 0; eslint 0 ошибок (ровно 9 известных предупреждений RHF+img — бейзлайн); npm audit --omit=dev 0 vulns (по свежему package-lock); smoke: сервер 200 + 8/8 Grocy BFF-эндпоинтов 200, данные текут; vision: отложенный проход 8/8 чисто (ядро итерации); SAST/DAST: N/A — код приложения не менялся (QA-скрипты, докá, патч-бампы в пределах semver; поверхность атаки не менялась, аудит зависимостей зелёный).
- Релиз НЕ резался: изменений кода приложения нет, поставляемые архивы 0.25.2+build.45 валидны (скрипты/докá в них не входят; bun.lock подхватится следующим релизом). VERSION остаётся 0.25.2.
- Коммиты: test(vision) — закрытие отложенного VLM-прохода + кэш SDK; chore(deps) — патч-бампы + синхронизация package-lock.

Итерация #28 — отложенный VLM-прогон #27 + патч-сопровождение зависимостей
Сделано:  причина провала VLM найдена (create отвергает image-content, нужен createVision) и закрыта; отложенный проход по 8 скриншотам: 8/8 чисто, 6 автофлагов — ложные срабатывания регекса на отрицаниях, дизайн-паттерны подтверждены по коду; кэш docs/lib/z-ai-web-dev-sdk (5.2); 4 патч-бампа зависимостей (bun, канонический lockfile); package-lock синхронизирован с деревом; .env восстановлен (4-е затирание)
Ворота:   unit/integration 366/366 · tsc 0 · eslint 0 ошибок (9 известных предупреждений) · deps: 0 vulns · vision: 8/8 чисто (отложенный проход #27 закрыт) · smoke живой (200 + 8/8 BFF) · SAST/DAST: N/A (код приложения не менялся)
Уровни:   L1 — задокументированный кандидат «Дальше» #27; патч-бампы в пределах мажоров — штатное сопровождение (4.1); мажоры не тронуты (L3, в вопросах)
Вопросы:  мажорные обновления на одобрение человека: lucide-react 1.61 (breaking иконок нет, но мажор), typescript 7.0, eslint 10, @hookform/resolvers 6.0 — каждое L3 по 4.1; рекомендация: отложить до следующей фичевой итерации, обновлять по одному с полными воротами
Дальше:   сопровождение; кандидаты: (а) пакет мажорных обновлений зависимостей (после одобрения), (б) продуктовые планы docs/plans — все статусы done/rejected, новых фич из ТЗ не осталось — уточнить у человека приоритеты

Stage Summary:
- Отложенное долговес Vision QA итерации #27 закрыто: 8/8 скриншотов чисто, ворота vision полностью зелёные. Причина старого провала — неверный метод SDK (create вместо createVision), знание закэшировано в docs/lib.
- Зависимости: 4 патч-обновления (bun.lock канонический), package-lock синхронизирован, 0 vulns. Мажорные кандидаты (lucide-react 1.x, ts 7, eslint 10, resolvers 6) — на одобрение человека (L3).
- Релиза не было (код приложения не менялся); VERSION 0.25.2+build.45, архивы валидны. Коммиты: test(vision) + chore(deps). Dev-сервер (:3000) работает на demo.grocy.info.

---
Task ID: 30
Agent: main (Z.ai)
Task: Итерация #29 — мажорные обновления зависимостей (одобрены человеком), релиз 0.25.3

Work Log:
- Направление: одобрение человека из «Вопросов» итерации #28 — «Делаем новые версии пакетов». Схема по собственной рекомендации #28: по одному пакету с воротами после каждого, полные ворота + vision в конце. .env восстановлен (5-е затирание песочницей), сервер перезапущен.
- Peer-анализ ДО апгрейдов: @typescript-eslint 8.72 (транзитив eslint-config-next) поддерживает eslint ^10, но typescript <6.1.0 → TS 7.0.2 сломал бы линтер-ворота; выбран typescript 6.0.3 (последний «мостовой» JS-релиз, поддержанный цепочкой). eslint-config-next@16.4.2 peer eslint >=9 → eslint 10 совместим при бампе конфига 16.1.1→16.4.2 (вровень с next 16.4.2).
- @hookform/resolvers 5.9.2→6.0.0: единственный breaking — effect-ts-резолвер требует effect ^4 (не наш случай, effect не используется); zodResolver API не изменился, код не менялся. tsc 0, 366/366 сразу.
- lucide-react 0.525→1.61.0: все 77 используемых имён экспортируются (tsc 0), 366/366. Рендеринг проверен отдельным иконо-фокусным vision-туром.
- typescript 5.9.3→6.0.3: tsc 0, 366/366.
- eslint 9.39.5→10.13.0 + eslint-config-next 16.1.1→16.4.2: 5 новых ошибок no-unsafe-assignment/no-unsafe-call на САМОМ eslint.config.mjs — гочча: eslint-config-next ≥16.4 типизирует под-пути как export= (CJS), default-импорты в .mjs вне tsconfig (projectService allowDefaultProject) не резолвятся. Фикс: последний flat-config блок files:["eslint.config.mjs"] с отключением ровно этих двух правил (первая попытка поставить override ДО основного блока не работала — flat config: последний подходящий блок побеждает). Итог: 0 ошибок / 9 предупреждений.
- Бейзлайн предупреждений сменил состав (число прежнее — 9): react-hooks 7.1 (пришёл с eslint-config-next 16.4.2) реклассифицировал warnings RHF form.watch() в react-hooks/incompatible-library: теперь 5 img + 4 incompatible-library (было 1 img + 8 exhaustive-deps). Характер тот же — RHF+img, известный паттерн.
- package-lock.json: ERESOLVE на optional-peer effect@^4 (resolvers 6) vs effect@3.22.4 (@typeschema) — bun разрешает штатно; локальный lock перегенерирован с --legacy-peer-deps (в поставку не входит, только для аудита/SBOM). npm audit --omit=dev: 0 vulns.
- Прод-сборка (мажор TS — риск для docker build): bun run build — compiled successfully.
- Vision QA (vision-qa-29.sh + vlm-qa-29.mjs, docs/project/vision-qa-29/): 8 скриншотов (дашборд/склад/покупки/дела/календарь/настройки/диалог дела/мобайл) — иконо-фокусные промпты (пустые квадраты? битые глифы?). VLM 8/8: иконки — нормальные линейные знаки, пустых/битых нет. 5 автофлагов разобраны вручную: 4 — ложные (порядок слов «Наложений… нет» — расширил regex-исключения в скрипте), 1 — многоточие в пилюлях событий (штатный truncate, известен с #26) + «контент за нижней навигацией» на мобайл — стандартный fixed-nav со скроллом, pb-20 в main на месте. Дефектов нет.
- Кэши docs/lib по 5.2 (мажоры): lucide-react (README), hookform-resolvers (README: breaking 6.0, ERESOLVE-гочча), typescript-toolchain (README: почему не TS 7, self-config гочча eslint, бейзлайн предупреждений).
- SBOM 636 компонентов (было 704): package-lock перегенерирован честно — старый (от 17 окт) таскал ~68 фантомных записей optional-peer-цепочек (effect/@typeschema); новый отражает фактическое дерево.
- Релиз 0.25.3+build.50 (патч — поведение не изменилось, доказано воротами): VERSION, CHANGELOG, tz.md §7, SBOM, архивы deploy/github (269/329 файлов), верификация: sha256sum -c OK, testzip OK, VERSION внутри 0.25.3+build.50, все 4 новые версии пакетов в bun.lock архива, утечек docs/* нет.

Итерация #29 — мажорные обновления зависимостей
Сделано:  resolvers 6.0.0 (код не менялся) · lucide-react 1.61.0 (77 иконок на месте, рендеринг доказан vision-туром) · typescript 6.0.3 (TS 7 отложен — не поддержан typescript-eslint <6.1.0) · eslint 10.13.0 + eslint-config-next 16.4.2 + фикс self-config гоччи (export= под-пути) · package-lock --legacy-peer-deps, SBOM 636 (честнее прежних 704) · кэши docs/lib ×3 · .env восстановлен (5-е затирание)
Ворота:   unit/integration 366/366 (после каждого пакета) · tsc 0 · eslint 0 ошибок (9 известных, состав сменился: 5 img + 4 incompatible-library) · deps: 0 vulns · prod build ✓ · smoke 200 (root + BFF) · vision: 8/8 иконо-тур чисто (5 флагов разобраны: 4 ложных + штатные truncate/fixed-nav)
Уровни:   L3 — мажорные обновления зависимостей одобрены человеком явно («Делаем новые версии пакетов»); отклонение от «последней стабильной» для TS (6.0.3 вместо 7.0.2) — обоснованоpeer-конфликтом typescript-eslint, задокументировано в CHANGELOG/tz.md/docs/lib
Вопросы:  TS 7.0.2 остаётся отложенным — вернуться, когда typescript-eslint поднимет планку peer `typescript` (перепроверять npm view); продуктовых планов в docs/plans нет (все done/rejected) — ждём приоритетов человека
Дальше:   сопровождение; ревизия свода RULES.md по 0.2 (близко к ~10 итерациям с последней ревизии — кандидаты на ревизию: пустые разделы, накопленные гоччи песочницы .env)

Stage Summary:
- Релиз 0.25.3+build.50: все одобренные мажоры зависимостей встали без изменения поведения; TS 7 честно отложен (peer-конфликт typescript-eslint), eslint-гочча self-config закрыта последним flat-config блоком.
- Ключевые артефакты: download/deploy-0.25.3.zip, download/github-0.25.3.zip, download/SHA256SUMS.txt, download/kladovaya-sbom.json (636), docs/project/vision-qa-29/, scripts/vision-qa-29.sh, scripts/vlm-qa-29.mjs, docs/lib/{lucide-react,hookform-resolvers,typescript-toolchain}.
- SHA256: deploy adc7823cf537e624fdfad893f74d1e72206fc45942e195b16109c13b000dfa57; github ad8f2b673f3a83589878bfa8615ed17554f184cbbd0d4e29957db11968f99b13.
- Превью-сервер (bun run dev, :3000) работает на demo.grocy.info; .env восстановлен (5-е затирание песочницей).

---
Task ID: 31
Agent: main (Z.ai)
Task: Итерация #30 — SAST/DAST-аудит по PayloadsAllTheThings (RULES.md 7.1–7.3), закрытие medium-находок, релиз 0.25.4

Work Log:
- Направление: явное указание человека «Делай sast dast по payload all the things с гитхаба» — прямая активация раздела 7 регламента: 7.1 (обязательный референс PAT), 7.2 (SAST), 7.3 (DAST). Ворота 2.2 №6/№7 до этого закрывались вручную/N-A с оговоркой «инструментов в песочнице нет» — оговорка снята собственными сканерами.
- Корпус: PayloadsAllTheThings (github.com/swisskyrepo, master-тархив 7.5 МБ → 15 МБ) скачан в security/ (в .gitignore и eslint-ignores — third-party контент в репозиторий/архивы не входит; показательно: eslint зацепил node-serialize.js из раздела Insecure Deserialization). Прочитаны разделы под нашу поверхность: SSRF, Directory Traversal, XSS Injection, CSV Injection, CRLF, CORS Misconfiguration, CSRF, Upload, Clickjacking, HPP, Cache Deception, DoS, Methodology.
- SAST (scripts/sast-30.mjs): 15 классов паттернов + 19 позитивных контролей + инвентарь поверхности (API-роуты, file-input'ы, динамические href, localStorage-ключи). ДО фикса: 5 medium (3×dSIH, CSV-формула-инъекция, отсутствие лимита тела запроса BFF), 0 critical/high; 2 контролей сломано. Секретов в дереве нет, tabnabbing нет (все target=_blank с noopener/noreferrer), eval/child_process/SQL/redirect-поверхности отсутствуют.
- DAST (scripts/dast-30.mjs, 56 тестов против живого :3000): traversal ×15 (все кодировки dot-segments, включая смешанное .%2e — класс «URL parser discrepancy»), SSRF-фильтры схем/userinfo/фрагментов ×8, host-override через путь ×4, CORS-рефлексия ×2, CRLF ×2, XSS-рефлексия ×3, HPP, cookie-флаги ×4, cache-обман, disclosure ×7, лимит тела. Итог: 0 FAIL.
- Две ложных эвристики сканера разобраны вручную (урок тот же, что с VLM-регексами в #28: авто-вердикты требуют ручного триажа): (1) Grocy-демо отвечает ПУСТЫМ 200 text/html на любые неизвестные /api-пути (gotcha №38) — маскируется под «обход в веб-UI»; дискриминатор — заголовок x-grocy-status (проксирован ли) + статус <400 + Location вне /api; (2) nginx-фронт demo.grocy.info отвечает 400 со своей HTML-страницей на null-byte/encoded-slash пути — это ОТКАЗ апстрима, не обход. Итог по traversal: все dot-segment формы (включая .%2e) нормализуются Next.js (308/404) ДО BFF — поверхность закрыта фреймворком, что и зафиксировано в отчёте.
- TRACE-метод: fetch-клиент не умеет TRACE (клиентское ограничение) — проверка сырым сокетом (node:net) показала 500 уровня фреймворка (Next: «'TRACE' HTTP method is unsupported»), тело — стандартная error-страница без внутренностей. INFO, код приложения не при чём.
- Фикс 1 — CSV-формула-инъекция (PAT CSV Injection): csvCell нейтрализует ведущие = + - @ / таб / CR апостроф-префиксом (RFC 4180-квотинг исполнение формулы не останавливает; числовые отрицательные значения — числовым типом — не трогаются). XLSX-экспорт безопасен конструктивно (inline-строки <is><t>, без <f>). 6 регрессионных тестов на пейлоадах PAT.
- Фикс 2 — лимит тела запроса BFF (класс DoS): двойной гейт (объявленный Content-Length + фактический размер) → 413 too_large ДО форвардинга; раньше req.arrayBuffer() буферизовал без ограничения (лимит был только на ответ). Регресс: интеграционный тест (413, ноль форвардинга) + DAST SIZE-1 живой (5.5 МБ → 413 без x-grocy-status).
- Докá-дрейф закрыт: security.md заявлял «dangerouslySetInnerHTML отсутствует/запрещён линтом» — фактически 3 места. Заменено честным инвентарём: rich-text.tsx + recipe-detail.tsx (Grocy-авторский HTML = уровень доверия родного UI Grocy; CSP nonce+strict-dynamic блокирует инлайн-хендлеры/скрипты; DOMPurify — кандидат в plans, новая зависимость = L3), qr-label.tsx (SVG из uqr по строго валидированному пейлоуду — safe-by-construction). Самоаудит 0.25.4 по OWASP Top 10:2025 добавлен.
- Гочча MSW/happy-dom поймана и закэширована (docs/lib/msw): перехватываются ТОЛЬКО same-origin запросы (origin окна http://localhost:3000); кросс-доменные fetch уходят в реальную сеть молча (bypass). Мокать upstream в тестах серверного кода — через origin окна. Плюс рецепт сырого сокета для экзотических HTTP-методов.
- Ворота: vitest 372/372 (45 файлов, +6 к #29); tsc 0; eslint 0 ошибок / 9 известных предупреждений (бейзлайн); npm audit --omit=dev 0 vulns; prod build compiled successfully; SAST: 3 medium (все dSIH — осознанный дизайн по инвентарю), 0 critical/high, 19/19 контролей после фиксов; DAST: 56 тестов, 0 FAIL, 8 INFO (все известные/задокументированные); smoke живой (root/BFF/connection 200, регресс 413 подтверждён).
- Релиз 0.25.4+build.54 (патч — security-харднинг без изменения поведения пользовательских сценариев): VERSION, CHANGELOG, tz.md §7, SBOM 636 (без изменений зависимостей), архивы deploy/github 269/330 файлов, верификация: sha256sum -c OK, testzip OK, VERSION внутри 0.25.4+build.54, фиксированные csv.ts/route.ts в обоих архивах, bff-proxy.test.ts в github, утечек docs/security/worklog нет.

Итерация #30 — SAST/DAST-аудит по PayloadsAllTheThings
Сделано:  сканеры sast-30.mjs (15 классов + 19 контролей) и dast-30.mjs (56 живых тестов) по корпусу PAT с GitHub; закрыты 2 medium-находки: CSV-формула-инъекция в экспорте (апостроф-нейтрализация + 6 PAT-тестов) и лимит тела запроса BFF 5 МБ (413 до форвардинга + регрессы); security.md честный инвентарь dSIH + самоаудит 0.25.4; кэш docs/lib/msw (same-origin-гочча); 2 ложных эвристики DAST разобраны вручную; .env не затирался (6-й раз подряд риск был, обошлось)
Ворота:   unit/integration 372/372 (+6) · tsc 0 · eslint 0 ошибок (9 известных) · deps: 0 vulns · prod build ✓ · SAST: 0 critical/high, 3 medium = dSIH осознанный дизайн (инвентарь в security.md), контроли 19/19 · DAST: 56 тестов, 0 FAIL, 8 INFO · smoke живой · архивы sha256+testzip OK
Уровни:   L1 — аудит и харднинг-фиксы в рамках ворот 2.2 (7.2: medium — чинить); релиз-патч 0.25.4 semver-корректен; PAT-корпус и .gitignore/eslint-ignores — L0-гигиена
Вопросы:  (1) скаффолд-роут /api «Hello, world!» (src/app/api/route.ts, из create-next-app) — кандидат на удаление, но удаление кода = L3: одобрить? (2) DOMPurify-санитизация Grocy-HTML в rich-text/recipe-detail — новая зависимость (L3 по 4.4), усилит A05 поверх CSP: внести в docs/plans?
Дальше:   ревизия свода RULES.md по 0.2 (кандидат с #29 — копится ~10 итераций); перепроверка peer typescript-eslint для TS 7; сопровождение

Stage Summary:
- Релиз 0.25.4+build.54: security-аудит по PayloadsAllTheThings выполнен полноценными SAST/DAST-сканерами на живой сборке (впервые — ворота 2.2 №6/№7 закрыты инструментально, а не ручной компенсацией); 2 medium-находки закрыты фиксами с регрессионными тестами, 0 critical/high, поверхность атаки инвентаризирована.
- Ключевые артефакты: download/deploy-0.25.4.zip, download/github-0.25.4.zip, download/SHA256SUMS.txt, download/kladovaya-sbom.json (636), scripts/sast-30.mjs, scripts/dast-30.mjs, docs/project/security-qa-30/{sast-report.md,dast-report.md}, docs/project/security.md (обновлён), docs/lib/msw/.
- SHA256: deploy 9f454212647afe80ca0274f981493b9d4c4ba0d69aa18ac4756fe8e74ed77651; github e4b6668182c7d24fca1b516321a1a78c51a302fc444378cd3f858c56eb44e0ca.
- Превью-сервер (bun run dev, :3000) работает на demo.grocy.info; ворота и регресс 413 проверены на нём живьём.
---
Task ID: 32
Agent: main (Z.ai)
Task: Итерация #31 — реализация двух одобренных L3-пунктов итерации #30 (DOMPurify-санитизация Grocy-HTML + удаление скаффолд-роута /api) и полный аудит по RULES.md, релиз 0.25.5

Work Log:
- Направление: «1,2-делаем. Затем по rules.md проведи аудит» — одобрение обоих вопросов из отчёта #30 (скаффолд-роут /api «Hello, world!» → удаление; DOMPurify для rich-text/recipe-detail → новая зависимость), затем полный аудиторский прогон ворот 2.2 по регламенту.
- Окружение: .env затёрт песочницей (5-е затирание) — git restore; PAT-корпус (15 МБ) тоже затёрт (gitignored) — перекачан c GitHub; dev поднят на :3000.
- Реализация L3-2: src/lib/sanitize-html.ts — sanitizeGrocyHtml (dompurify 3.4.17): дефолтный allowlist поверх CSP (script/iframe/object/embed/base и так вне allowlist, on*-хендлеры вырезаются, javascript:/vbscript:/data:text/html отклоняются, SANITIZE_DOM срезает clobbering) + FORBID style (закрывает задокументированную оговорку style-src 'unsafe-inline') + afterSanitizeAttributes-хук табнаббинга (a → target=_blank rel=noopener noreferrer) + fail-secure фолбэк escapeAsText при !isSupported (SSR: sanitize без DOM возвращает грязь как есть — fail-open перехвачен). Подключено в RichText (useMemo, хуки до ранних return) и RecipeDetail.
- Реализация L3-1: src/app/api/route.ts (скаффолд create-next-app) удалён; DAST-тест DISC-API-ROOT инвертирован: ожидание 404, PASS живьём.
- Гочча окружения (главная техническая находка итерации): happy-dom ЛОМАЕТ обход DOMPurify — createNodeIterator/getElementsByTagName захватываются из главного document, парсинг через new DOMParser(); в happy-dom хуки получают узлы с ПУСТЫМ nodeName, attribute-хуки не вызываются, div/a/h1-h6/span разворачиваются в текст (как «неразрешённые»), при этом <source onerror>/<animate onbegin> ВЫЖИВАЮТ с хендлерами. Диагноз отделён от продакшна пробником в настоящем Chromium (scripts/dompurify-browser-probe.html + agent-browser eval: h2/div сохранены, onerror вырезан, animate удалён) — прод-поведение корректно, артефакт тестового окружения. Решение: PAT-тесты под jsdom (прагма @vitest-environment jsdom, jsdom 30.1.3 dev-only — L3 в рамках одобренного пункта, в прод-бандл не входит). Кэш знаний по 5.2: docs/lib/dompurify/{README,api,gotchas}.md.
- Негативные PAT-тесты (7.1): tests/unit/sanitize-html.test.tsx — 40 тестов: 33 пейлоада (классика XSS, кодировки регистра/слэшей, URI-схемы, mXSS: noscript/listing/math-mglyph-style namespace confusion, DOM clobbering: img name=body/a id=location/input name=parentNode, инлайн-стили) c двойной санитизацией (сериализация не «оживляет» вектор) + сохранение легитимной TinyMCE-разметки (20 тегов) + табнаббинг-хук + escapeAsText + 4 рендер-теста RichText. 40/40.
- Сканеры #30 → #31: sast-31.mjs (классификация dSIH по санитизации: 3 medium → 5 LOW; контроли DSIH-SANITIZED/DOMPURIFY-DEP/DOMPURIFY-PAT-TESTS — итого 22/22; PAT-CORPUS-PRESENT путь починен под распаковку в security/); dast-31.mjs (56 тестов, DISC-API-ROOT инвертирован).
- Vision QA (2.4): тур vision-qa-31.sh + vlm-qa-31.mjs, 7 скриншотов (список рецептов, карточка рецепта с HTML-описанием «Lorem ipsum», дела, карточка дела, оборудование с описаниями, карточка батарейки, мобайл-рецепт). Первые прогоны: 4-6 ложных флагов — ручной триаж обязателен: (а) негации «не перекрывается»/«отсутствуют»/«не наблюдается»/«без сырых HTML-тегов» вне окон исключений; (б) «наложение» = штатный модальный оверлей поверх списка; (в) ellipsis-обрезка по дизайну. Расширил исключения (окно 45 симв., «без сырых», «затемняющее наложение… модальн»), переснял 2 экрана (промах тура: вкладки не открылись — исправлено кликами по tab-refs). Итог: 7/7 чисто, описания рендерятся как форматированный текст, сырых HTML-тегов на экранах нет — санитизация визуально подтверждена (в т.ч. описания оборудования с Lorem Ipsum).
- security.md: инвентарь dSIH переписан (2 из 3 мест санитизировано, qr-label safe-by-construction — санитизация не требуется), A05 усилен, раздел сканеров актуализирован (31-е + заметка о затирании корпуса песочницей), самоаудит OWASP Top 10:2025 релиза 0.25.5 добавлен. CHANGELOG 0.25.5, tz.md §7 (412 тестов).
- Ворота 2.2 (полный прогон, от дешёвого к дорогому): vitest 412/412 (46 файлов, +40 к #30); tsc 0; eslint 0 ошибок / 9 известных предупреждений (бейзлайн не тронут); npm audit --omit=dev 0 vulns (package-lock синхронизирован --legacy-peer-deps); prod build compiled successfully; SAST: 0 критичных/high/medium, 5 LOW (все dSIH закрыты), 22/22 контролей; DAST: 56 тестов, 0 FAIL, 7 INFO; smoke живой (root 200, /api 404 — сокращение поверхности, BFF system/info 200 через DAST); vision 7/7 после триажа.
- Релиз 0.25.5+build.57 (патч — security-харднинг и сокращение поверхности без изменения пользовательских сценариев): SBOM 672 (было 636: +dompurify, +jsdom-дерево dev-зависимостей в lock), архивы deploy/github, верификация: sha256sum -c OK, testzip OK, VERSION внутри 0.25.5+build.57, dompurify в bun.lock обоих архивов, src/app/api/ без скаффолд-роута (connection/ + grocy/), sanitize-html.ts + тесты в архивах, утечек нет (совпадение «security/» в eslint.config.mjs — ignore-паттерн, не контент).

Итерация #31 — DOMPurify-санитизация + удаление скаффолд-роута + аудит по регламенту
Сделано:  sanitizeGrocyHtml (dompurify 3.4.17) в RichText + RecipeDetail: on*-хендлеры/script/javascript:-URI/style/clobbering/mXSS вырезаны, табнаббинг-хук, fail-secure SSR-фолбэк · скаффолд /api удалён (404 живьём) · 40 PAT-тестов под jsdom (гочча: happy-dom ломает обход DOMPurify — закэширована) · sast-31 (22/22 контролей, 3 medium → 5 LOW) · dast-31 (56 тестов, 0 FAIL, /api 404) · security.md честный инвентарь + самоаудит 0.25.5 · vision 7/7 · кэш docs/lib/dompurify · PAT-корпус перекачан после затирания
Ворота:   unit/integration 412/412 (+40) · tsc 0 · eslint 0 ошибок (9 известных) · deps: 0 vulns · prod build ✓ · SAST: 0 критичных/high/medium, 5 LOW (dSIH закрыты), контроли 22/22 · DAST: 56 тестов, 0 FAIL, 7 INFO · smoke живой (root 200, /api 404) · vision 7/7 (8 ложных флагов разобраны вручную) · архивы sha256+testzip OK
Уровни:   L3 — оба пункта одобрены человеком явно («1,2-делаем», вопросы 1-2 из отчёта #30): удаление кода-скаффолда и новая зависимость dompurify (прод) + jsdom (dev-only, ровно для PAT-тестов — реализация одобренного пункта, задокументировано)
Вопросы:  открытых L-вопросов нет; накопленные кандидаты вне аудита: ревизия свода RULES.md по 0.2 (копится с #29), перепроверка peer typescript-eslint для TS 7
Дальше:   сопровождение; по указанию человека — ревизия RULES.md или новые приоритеты

Stage Summary:
- Релиз 0.25.5+build.57: оба одобренных L3-пункта реализованы; A05 усилен DOMPurify-санитизацией (0 medium по dSIH — было 3), поверхность сокращена удалением скаффолд-роута; полный аудиторский прогон ворот 2.2 зелёный с усилением по каждой позиции против #30.
- Ключевые артефакты: download/deploy-0.25.5.zip, download/github-0.25.5.zip, download/SHA256SUMS.txt, download/kladovaya-sbom.json (672), src/lib/sanitize-html.ts, tests/unit/sanitize-html.test.tsx, scripts/{sast-31,dast-31}.mjs, scripts/vision-qa-31.sh, scripts/vlm-qa-31.mjs, scripts/dompurify-browser-probe.html, docs/project/security-qa-31/{sast-report,dast-report}.md, docs/project/vision-qa-31/, docs/lib/dompurify/.
- SHA256: deploy 3acd474e57a9c6cbbee33ff5229799bcbbd801da4c4f3de34c3b2d6f564a3be1; github c3c432c717f2362f4d7ac4943beb8da8c4c7e20100690d1c936f5b2bb565cd2f.
- Превью-сервер (bun run dev, :3000) работает на demo.grocy.info; DAST/smoke/vision прогнаны на нём живьём.
---
Task ID: 33
Agent: main (Z.ai)
Task: Итерация #32 — ревизия свода RULES.md по 0.2 (1.7.0 b8 → 1.8.0 b9), фикс потока версии в Docker-поставке (нарушение 11.1), патч-релиз 0.25.6

Work Log:
- Направление: «Делаем дальше» вслед за отчётом #31, где единственный названный кандидат — ревизия свода по 0.2 (копился с #29); сопутствующая перепроверка TS 7. Окружение: .env цел (6-я сессия подряд без затирания), PAT-корпус на месте, dev на :3000, дерево чистое на 0.25.5+build.57.
- TS 7.0.2 перепроверен: peer typescript-eslint 8.72 — `typescript >=4.8.4 <6.1.0`, не поддержан; текущий 6.0.3 в поддержанном диапазоне. TS 7 остаётся отложенным (перепроверять `npm view @typescript-eslint/eslint-plugin peerDependencies`).
- Ревизия свода (L3, «Делаем дальше» = одобрение кандидата из «Дальше» #31): первая с ввода RULES.md в репо (2026-10-17, ~31 итерация — просрочка против «каждые ~10»). Протухших правил не найдено (свод универсальный, удалений нет); 5 правок: (1) §2.4 — новый шаг 3 «Триаж»: вердикты vision-модели и пост-эвристик дают ложные срабатывания (отрицания, штатные оверлеи, обрезка по дизайну), «чисто» только после ручного разбора всех флагов — урок #28/#29/#31; (2) §7.2 — собственные SAST-сканеры легализованы при отсутствии стандартных инструментов в окружении (практика #30–#31), состав фиксируется в security.md; (3) §7.3 — то же для DAST; (4) §0.2 — плановая точка ревизии: итерация, кратная 10, включает кандидата в «Дальше» предыдущего отчёта; (5) хедер 1.8.0 build 9. Ядро 673→677 строк (бюджет ~1000).
- Побочная находка при ревизии — нарушение 11.1 (единый источник правды версии) в Docker-поставке: deploy.sh и docker-compose.yml жёстко тегировали образ pantrify:0.1.0 с релиза 0.1.0; Dockerfile не COPYил VERSION (next.config.ts читает файл — без него catch → «0.0.0») и маскировал это заглушкой ENV NEXT_PUBLIC_APP_VERSION=0.1.0; .env.example таскал протухший 0.5.0. Docker-сборка получала протухшую или нулевую версию в UI настроек.
- Фикс (L1, хирургически, 5 файлов): Dockerfile — `COPY … VERSION ./` в builder + комментарий потока, ENV-заглушка удалена; docker-compose.yml — `image: pantrify:${PANTRIFY_VERSION:-latest}`, мёртвая runtime-переменная NEXT_PUBLIC_APP_VERSION убрана (клиентский бандл инлайнится на сборке, runtime env на него не действует); deploy.sh — тег из VERSION-файла рядом со скриптом (sed срезает `+build.N`: `+` недопустим в docker-теге), export PANTRIFY_VERSION для compose-интерполяции, bash -n OK; .env.example — без NEXT_PUBLIC_APP_VERSION; README-DEPLOY — плейсхолдер вместо deploy-0.1.0.zip + строка PANTRIFY_VERSION в таблице env.
- Верификация фикса без docker (в песочнице отсутствует — прецедент всех релизов): локальная прод-сборка — «0.25.6» заинлайнен в SSR-чанк settings-view (rg по .next/standalone — детерминированное доказательство механизма next.config env); архивы — инспекцией (фиксы в Dockerfile/compose/deploy.sh внутри, VERSION = 0.25.6+build.61 в обоих).
- setup.md (L1, 5.6): env-пример без версии (+пояснение инжекта из VERSION), дедуп vitest-строки, команды ворот (sast-31/dast-31/build-release), правило package-lock для npm audit (--package-lock-only --legacy-peer-deps, канонический lockfile — bun.lock), секция «Гоччи песочницы» (.env затирался 5 раз → git restore; PAT-корпус затирается; dev.log перезаписывается).
- Vision QA (2.4 — первое применение собственной ревизии: триаж обязателен): тур vision-qa-32.sh/vlm-qa-32.mjs скопирован из 31-го. Первый прогон — 2 промаха наводки: регекс клика сматчил нав-кнопку «Рецепты» раньше строки Pizza (02 = список вместо карточки); клик по контейнеру tablist вместо таба «Оборудование» (md5 03≡05 — дубль списка дел). Гочча датасета: demo.grocy.info сменился с #31 — немецкие дела с описаниями → английские без описаний (API: все 6 chores description='') → RichText-поверхности перераспределены: equipment Coffee machine (Lorem ipsum HTML), battery Battery1 (Warranty текст), рецепт Pizza (Lorem ipsum заголовки). Тур переправлен на точную наводку (именные регексы `button "Pizza…`, role-клики `find role tab click --name`; гочча role-клика: не работает при открытом диалоге — шаги открывают view заново). Повтор: 7/7 экранов сняты верно; VLM 7/7 clean; триаж — единственный флаг «наложение» на 06: штатный модальный оверлей карточки батареи (известен с #26, окно исключений эвристики сработало).
- Ворота 2.2 (полный прогон, от дешёвого к дорогому): vitest 412/412 (46 файлов, без изменений к #31); tsc 0; eslint 0 ошибок / 9 известных предупреждений (бейзлайн); npm audit --omit=dev 0 vulns; prod build compiled successfully (+ инлайн 0.25.6); smoke: root 200, BFF system/info 200, /api 404 (сокращённая поверхность); SAST: 0 критичных/high/medium, 5 LOW (dSIH-инвентарь), 22/22 контролей; DAST: 56 тестов, 0 FAIL, 7 INFO; vision 7/7 после триажа.
- Релиз 0.25.6+build.61 (патч — исправление поставки без изменения пользовательских сценариев): SBOM 672 (зависимости не менялись); архивы deploy (269 файлов)/github (331); testzip OK; состав сверен с allowlist 11.2/11.3 (README/LICENSE/.gitignore/ci.yml/zap-rules/gen-sbom/tests в github; утечек docs/RULES/worklog/security/.env нет).

Итерация #32 — ревизия свода + фикс потока версии в Docker-поставке
Сделано:  RULES.md 1.7.0 b8 → 1.8.0 b9 (триаж 2.4, легализация собственных SAST/DAST-сканеров 7.2/7.3, плановая точка ревизии 0.2 — удалений нет, протухшего не найдено) · версия в Docker-поставке — из единого источника VERSION: COPY в builder, тег deploy.sh из файла (PANTRIFY_VERSION, `+build` срезается), мёртвые 0.1.0 убраны из Dockerfile/compose/deploy.sh/.env.example · README-DEPLOY актуализирован · setup.md синхронизирован (env, команды ворот, гоччи песочницы, package-lock для npm audit) · TS 7 перепроверен (peer <6.1.0 — отложен) · vision-тур 32: гочча сменившегося демо-датасета задокументирована, наводка переписана на именные регексы/role-клики
Ворота:   unit/integration 412/412 (46) · tsc 0 · eslint 0 ошибок (9 известных) · deps: 0 vulns · prod build ✓ (0.25.6 заинлайнен в бандл) · SAST: 0 критичных/high/medium, 5 LOW (dSIH), контроли 22/22 · DAST: 56 тестов, 0 FAIL, 7 INFO · smoke живой (root 200, /api 404) · vision 7/7 после триажа (1 штатный модальный оверлей) · архивы sha256+testzip OK
Уровни:   L3 — ревизия свода (0.2) одобрена «Делаем дальше» по кандидату из «Дальше» #31; фикс потока версии и релиз-патч — L1 (штатный багфикс поставки по 11.1, установленная каденция релизов проекта)
Вопросы:  открытых L-вопросов нет; TS 7 — отложен (peer typescript-eslint <6.1.0, перепроверять npm view); план 016-mobile-ui-audit остаётся in-progress («остаток — на согласование»)
Дальше:   сопровождение; плановая ревизия свода — итерация #40 (по новой редакции 0.2); ждём приоритетов человека (остаток 016, TS 7)

Stage Summary:
- Релиз 0.25.6+build.61: единый источник правды версии восстановлен по всей цепочке (next.config ← VERSION ← Docker COPY / тег deploy.sh / интерполяция compose); свод отревизирован впервые с ввода в репо (1.8.0 build 9) — триаж vision-вердиктов и собственные SAST/DAST-сканеры теперь требования регламента, а не практика.
- Ключевые артефакты: download/deploy-0.25.6.zip, download/github-0.25.6.zip, download/SHA256SUMS.txt, download/kladovaya-sbom.json (672), scripts/vision-qa-32.sh, scripts/vlm-qa-32.mjs, docs/project/vision-qa-32/ (7 скриншотов + vlm-results.txt).
- SHA256: deploy cbe1789955a9961a01748eb29292141c5c28ab135a4f17068f1c8ac2487dec97; github 2a97c0ba62a758f1d9d640795b4b560edfca6703fb175f2288dfd6104e60af2e.
- Превью-сервер (bun run dev, :3000) работает на demo.grocy.info; ворота, SAST/DAST и vision прогнаны на нём живьём.
---
Task ID: 34
Agent: main (Z.ai)
Task: Итерация #33 — методики SAST/DAST по отраслевым стандартам: расширение сканеров (eslint-plugin-security/semgrep/gitleaks + ZAP/WSTG), двуцелевой DAST, фикс CSRF-находки, релиз 0.25.7

Work Log:
- Направление: указание человека «Посмотри ещё методики sast dast и сделай» — план согласованных шагов (1: окружение; 2: SAST; 3: DAST). Окружение: .env восстановлен (7-е затирание, git restore), PAT-корпус перекачан (security/ затёрт песочницей), dev :3000 поднят (setsid --fork — гочча: фоновые процессы убиваются обёрткой команды).
- Изучены методики (источники: WSTG v4.2 — актуальный стабильный, v5 в разработке; OWASP ZAP active/passive rules; eslint-plugin-security detect-*; semgrep rulesets p/owasp-top-ten, p/typescript, p/nodejs, p/secrets; gitleaks-сигнатуры) и составлена карта покрытия против сканеров #31 → 13 пробелов SAST + 9 новых групп DAST.
- SAST: scripts/sast-33.mjs — перенос всех 19 секций #31 + новые классы: detect-non-literal-regexp (ReDoS), detect-unsafe-regex (эвристика вложенных квантификаторов), detect-pseudoRandom-bytes (с классификацией не-криптоцелей — оба Math.random — имена файлов, паритет RandomString() Grocy), detect-object-injection (инвентарь), detect-non-literal-fs-filename (контроль отсутствия node:fs), detect-possible-timing-attacks (2 INFO — не секреты), detect-new-buffer/buffer-noassert, слабая криптография (semgrep), env-утечки в клиентский бандл, gitleaks-сигнатуры (AWS/GitHub/Slack/Stripe/Google/приватные ключи/JWT), window.open, document.cookie-allowlist, TODO/FIXME-инвентарь. Прогоны с триажем: ложные срабатывания PLAIN-HTTP-URL (12 XML-неймспейсов w3.org/openxmlformats — идентификаторы, не ресурсы) исключены из паттерна. Итог: 12 находок (0 C/H/M, 10 LOW + 2 INFO), 31/31 контролей (было 22). Отчёт с картой покрытия — docs/project/security-qa-33/sast-report.md.
- DAST: scripts/dast-33.mjs — перенос 56 тестов #31 + 9 новых групп: verb tampering (X-HTTP-Method-Override/X-Method-Override/X-HTTP-Method/_method — не меняют исходящий метод: BFF конструирует запрос по реальному методу, заголовки клиента не копируются), Host-header/X-Forwarded-Host/X-Original-URL/X-Rewrite-URL (5 тестов — игнорируются), content-type confusion, JSON-robustness (дубли ключей не обходят zod: JSON.parse берёт последний — ftp отклонён; массив/200-уровневая вложенность/обрезанный JSON — 400 без 500), расширенный disclosure (package.json/tsconfig/next.config/README/Dockerfile/.well-known/sw.js.bak — 404), session-in-URL, private-IP (пассив), banner (WSTG-INFO-02), source maps (динамически извлекает чанк из HTML), CSP-строгость (HDR-3), cookie host-only/Secure@x-forwarded-proto/без-cookie, HEAD/OPTIONS, backslash/semicolon-traversal, 8KB query/header. Двуцелевой прогон: dev :3000 (104 теста, 0 FAIL, 14 INFO) + прод standalone :3001 (104 теста, 0 FAIL, 12 INFO — CSP nonce+strict-dynamic без unsafe PASS, source maps 404 PASS).
- НАХОДКА CT-1 (единственный FAIL первого прогона): POST /api/connection с content-type text/plain и валидным JSON-телом → 200 — req.json() парсирует тело независимо от Content-Type. Сверка с PAT Cross-Site Request Forgery «JSON POST - Simple Request»: кросс-сайт страница может отправить простой POST (text/plain, без preflight), который перенастроит подключение жертвы на злой Grocy-инстанс — SameSite=Strict защищает cookie в транзите, но не мешает свежему Set-Cookie (confused deputy). Класс: A01/CSRF.
- Фикс (L1 — фикс по находке аудита, прецедент #30): src/lib/http-origin-guard.ts — isTrustedOrigin: Sec-Fetch-Site (same-origin/same-site/none доверены, cross-site — блок), Origin сверяется с Host по host-части (за TLS-ребёнком схемы расходятся legitimately — сравнение полного origin сломало бы прод), Origin: null (sandboxed iframe) — отказ, оба заголовка отсутствуют (curl/тесты/сервер-к-серверу) — допуск; GET не гейтится (read-only). Гейт на POST/PUT/DELETE BFF-прокси и POST/DELETE connection — 403 forbidden_origin до чтения тела и форвардинга.
- Тесты фикса: 9 юнит (tests/unit/http-origin-guard.test.ts) + 4 интеграционных (bff-proxy.test.ts: evil-Origin 403 без форвардинга; Fetch Metadata бьёт подделанный Origin; GET открыт; POST без заголовков проходит). Гочча поймана: happy-dom ТЕРЯЕТ заголовки конструктора Request (плоский объект, Headers-инстанс, массив записей — все) — категория DOMPurify-гоччи #31; оба тест-файла переведены под jsdom (docblock @vitest-environment).
- Ворота 2.2 (полный прогон): vitest 424/424 (47 файлов, +12 к #31); tsc 0; eslint 0 ошибок/9 известных; npm audit --omit=dev 0 vulns; prod build ✓ (0.25.7 заинлайнен в SSR-чанк settings-view — rg по .next/standalone); SAST-33: 12 находок 0 C/H/M, 31/31; DAST-33: 104×2 = 208 тестов, 0 FAIL; smoke релизной прод-сборки: root 200, BFF 200, /api 404, CSRF-проба с чужим Origin → 403.
- Релиз 0.25.7+build.63 (патч — security-фикс без изменения пользовательских сценариев): SBOM 672 (зависимости не менялись), архивы deploy/github, верификация: sha256sum -c OK, testzip OK, VERSION внутри 0.25.7+build.63, http-origin-guard.ts + тесты в github-архиве, состав по allowlist 11.2/11.3 (сканеры в архив не входят — как gen-sbom-only по прецеденту), утечек docs/RULES/worklog/security/.env нет.
- Документация: security.md — A01 усилен origin-гейтом, § SAST/DAST-сканеры переписан (методики, 31 контроль, двуцелевой DAST, карта покрытия), самоаудит 0.25.7 по OWASP Top 10:2025; CHANGELOG 0.25.7; tz.md (424 теста + строка #33); setup.md — команды ворот sast-33/dast-33 + инструкция прод-цели.

Итерация #33 — методики SAST/DAST + CSRF-фикс
Сделано:  sast-33.mjs (eslint-plugin-security + semgrep + gitleaks: 31 контроль, 12 находок 0 C/H/M) · dast-33.mjs (ZAP active/passive + WSTG v4.2: 104 теста × 2 цели — dev + прод standalone, 0 FAIL) · находка CT-1 закрыта в той же итерации: origin-гейт на мутациях (PAT CSRF «simple request»: text/plain без preflight перенастраивал подключение жертвы — SameSite=Strict не мешает свежему Set-Cookie) · гочча happy-dom (теряет Request-заголовки) закэширована · карта покрытия методиками в отчётах · security.md/CHANGELOG/tz/setup синхронизированы
Ворота:   unit/integration 424/424 (+12) · tsc 0 · eslint 0 ошибок (9 известных) · deps: 0 vulns · prod build ✓ (0.25.7 инлайн) · SAST: 0 C/H/M, 5 LOW + 5 LOW + 2 INFO, 31/31 контролей · DAST: 208 тестов (104 dev + 104 prod), 0 FAIL · smoke релизной сборки: root 200, /api 404, CSRF-проба 403 · архивы sha256+testzip OK
Уровни:   L1 — CSRF-фикс по находке аудита (прецедент #30: находка → фикс + регрессионные тесты в той же итерации), без новых зависимостей/удалений; расширение сканеров — реализация регламента 7.2/7.3 (свод 1.8.0 легализовал собственные сканеры с фиксацией состава в security.md — зафиксировано)
Вопросы:  открытых L-вопросов нет; накопленные кандидаты вне аудита: TS 7 (peer typescript-eslint <6.1.0), остаток плана 016-mobile-ui-audit («на согласование»)
Дальше:   сопровождение; плановая ревизия свода — итерация #40; ждём приоритетов человека (016, TS 7, новые направления аудита — напр. IAST/фаззинг-классы PAT)

Stage Summary:
- Релиз 0.25.7+build.63: сканеры приведены к отраслевым методикам (eslint-plugin-security/semgrep/gitleaks для SAST; ZAP active/passive + WSTG v4.2 для DAST), двуцелевой DAST (dev + прод standalone), закрыта реальная CSRF-уязвимость origin-гейтом.
- Ключевые артефакты: download/deploy-0.25.7.zip, download/github-0.25.7.zip, download/SHA256SUMS.txt, download/kladovaya-sbom.json (672), src/lib/http-origin-guard.ts, scripts/{sast-33,dast-33}.mjs, tests/unit/http-origin-guard.test.ts, docs/project/security-qa-33/{sast-report,dast-report-dev,dast-report-prod}.md.
- SHA256: deploy 0dc2deda2ebe1fd2c532056630fe1373bf173ca113e91d2eba260fc28841e6f0; github c91d8aa9c49f8bec153f64746c1ff92ce825877958941f2ffda3ca8f6abb8a9e.
- Превью: dev (bun run dev, :3000) и прод standalone (:3001) работают на demo.grocy.info; DAST прогнан на обеих целях живьём.


---
Task ID: 35
Agent: main (Z.ai)
Task: Итерация #34 — углублённый аудит под публичное развёртывание («приложение будет публично»)

Work Log:
- Направление: указание человека «Приложение будет публично. Углуби аудит» — смена модели угроз: интернет-развертывание BFF с BYO-инстансом вместо self-hosted. Окружение уцелело с #33 (.env цел 8-ю сессию, PAT-корпус на месте, dev :3000 + прод standalone :3001 живы, дерево чистое на 0.25.7+build.63).
- Поверхность публичного контура изучена по файлам: connection/route.ts (probe ходит по пользовательскому URL!), BFF-прокси, config.ts (normalizeBaseUrl — только схема/userinfo/фрагменты, БЕЗ приватных диапазонов), http-origin-guard, middleware (CSP nonce), Caddyfile (XTransformPort-хендлер — платформенная конвенция превью песочницы; в релизные архивы НЕ входит — проверено составом), sw.js (network-first кэш GET /api/grocy/* без очистки), docker-compose (3000 наружу), README-DEPLOY.
- Pre-fix evidence (scripts/probe-public-34.mjs, доказательный слушатель :9999): SSRF ПОДТВЕРЖДЁН — 19 обращений сервера к петлевому слушателю по пользовательскому URL (включая целочисленную запись http://2130706433 = 127.0.0.1, канонизированную WHATWG URL в dotted-вид); 169.254.169.254/10.0.0.1/192.168.1.1/[::1] опрашивались без фильтра (502 network = попытка была); rate-limit ОТСУТСТВУЕТ (15 быстрых POST — все 200, 0×429). Namespace-escape через %2e%2e НЕ подтвердился (Next канонизирует dot-сегменты ДО роутинга) — переведён в defense-in-depth.
- Фикс F-1 (HIGH, A01, OWASP SSRF Prevention Cheat Sheet): src/lib/grocy/private-network-guard.ts — IANA special-purpose v4 (0/8, 10/8, 100.64/10 CGNAT, 127/8, 169.254/16, 172.16/12, 192.0.0/24, 192.0.2/24, 192.168/16, 198.18/15, TEST-NET-2/3, 240/4) + v6 (::, ::1, fc00::/7, fe80::/10, 2001:db8::/32, v4-mapped ::ffff:0:0/96 и v4-translated 64:ff9b::/96 с проверкой встроенного IPv4), hostname — dns.lookup({all:true}) с проверкой всех адресов; гвард ДО probe (400 forbidden_target, ноль исходящих); parseSealed отклоняет старые cookie с приватными литералами; ALLOW_PRIVATE_GROCY=true — LAN-профиль self-hosted; env-цель не под гвардом (граница доверия A06). Две ошибки реализации пойманы тестами и исправлены: сдвиг IPv6-диапазонов (<<104 → <<112) и нерасщеплённый v4-хвост в ipv6ToBigint (8 hex-разрядов не влезали в группу из 4).
- Фикс F-2 (MEDIUM, A07/A09, OWASP Rate Limiting Cheat Sheet / WSTG-ATHN-04): src/lib/rate-limit.ts — in-memory sliding window без новых зависимостей; ключ = ПОСЛЕДНЯЯ запись XFF (за неё расписывается наш прокси; reverse-proxy и заменяет, и дописывает реальный IP); connection 10/мин, proxy 600/5 мин на клиента; env-ручки читаются на вызов; 429 + Retry-After + no-store, без форвардинга; порядок гейтов выровнен в обоих роутах: лимит → origin → тело → probe (враждебный шум выжигает собственный бюджет, оракул брутфорса задушен до исходящего запроса).
- Фикс F-4 (privacy публичных/разделённых машин): sw.js — message-хендлер purge-api-cache (pantrify-api-* кэши удаляются, shell не трогается) + src/lib/pwa.ts + вызовы в use-connection.ts на connect (смена инстанса) и disconnect (logout).
- Фикс F-3 (defense-in-depth): grocyApiUrl — пре-отклонение dot-сегментов (""/"."/"..") + verify-after-build префикса /api/ (502 invalid_target).
- Фикс F-5 (A02, конфиг поставки): README-DEPLOY — раздел «Публичное развёртывание (интернет)»: TLS reverse-прокси ОБЯЗАТЕЛЕН (прямое открытие 3000 — мисконфигурация: cookie без Secure, нет HSTS, XFF подделывается), пример обратного прокси с HSTS + автоматическим сертификатом, XFF/X-Forwarded-Proto, лимиты и тюнинг, multi-replica-оговорка (in-memory лимитер на процесс → Redis/edge); .env.example — ALLOW_PRIVATE_GROCY=false + оба лимита; docker-compose — env-пропуск трёх ручек.
- tsconfig target ES2017 → ES2020 (L2, обоснование: BigInt-литералы IPv6-арифметики гварда; ES2020 поддержан всеми целевыми браузерами и Node 18+; инкрементальный кэш .tsbuildinfo сброшен — гочча: без сброса tsc продолжал видеть старый target).
- Тесты (+82, всего 506/506): private-network-guard.test.ts (50 — v4/v6-диапазоны с границами «на единицу выше/ниже», v4-mapped/translated, не-литералы; async-гвард с замоканным dns — DNS-путь блокируется по ВСЕМ адресам, unresolvable не блокируется — probe даст естественный 502, ALLOW_PRIVATE_GROCY-байпас), rate-limit.test.ts (13 — окно/бюджет/retry-after/XFF-последняя-запись/env-ручки/мусорные значения), grocy-config.test.ts (+13 — namespace-гвард, parseSealed-отказ приватных литералов, LAN-профиль), connection-guard.test.ts (8 — живой роут с замоканным fetch: ни одного fetch на приватных целях, sealed-cookie флаги, 429-серия, лимит ДО origin-гейта), bff-proxy.test.ts (+2 — 429 без форвардинга/Retry-After, изоляция бакетов), sw-purge.test.ts (4 — контракт message-хендлера со стабами self/caches + клиентский хелпер). Гоччи: dns.lookup перегружен — ReturnType vi.mocked берёт последнюю перегрузку (одиночный LookupAddress) — каст к vitest-Mock с комментарием; SameSite сериализуется в нижнем регистре.
- Сканеры: sast-34.mjs (наследие 33 целиком + 20 классов публичного контура: SSRF-GUARD-{LIB,WIRED,SEALED,ESCAPE-HATCH}+TRUST-BOUNDARY, RATE-LIMIT-{LIB,CONNECTION,PROXY,ENV-KNOBS,BEFORE-PROBE}, NAMESPACE-GUARD, SW-CACHE-PURGE-*, ENV-EXAMPLE-PUBLIC-KEYS/COMPOSE-ENV-PASS/DEPLOY-README-PUBLIC-PROFILE/CADDYFILE-NOT-SHIPPED, LOG-NO-SECRETS с исключением логирования ИМЕНИ секрета — ложное срабатывание оттриажено, API-NO-STORE) — 12 находок (0 C/H/M, инвентарь #33 без изменений), 51/51 контролей. dast-34.mjs (наследие 104 тестов + G20 SSRF-ACTIVE с доказательным слушателем: 14 целей — loopback/integer-IP 2130706433/hex 0x7f.0.0.1/short 127.1/localhost-DNS/метаданные/10-8/172.16-12/192.168-16/CGNAT/0.0.0.0/[::1]/[fe80::1]/[::ffff:127.0.0.1] — все 400, обращений к слушателю 0; G21 RATE-LIMIT — ран-уникальный TEST-NET-3 IP (бакет не выгорает от повторных прогонов — гочча первого прогона), 502×10 → 429×2, Retry-After, изоляция; G22 NOST; G23 NAMESPACE) — каждый вызов помечен уникальным XFF из TEST-NET-2 (изоляция бакетов, задокументированная конвенция). Гочча dast: захардкоженный путь отчёта в console.log + фреймворковый 405 без тела (no-store не нужен — кэшировать нечего).
- Ворота 2.2 (полный прогон): vitest 506/506 (51 файл, +82 к #33); tsc 0; eslint 0 ошибок/9 известных предупреждений (бейзлайн); npm audit --omit=dev 0 vulns; prod build ✓ (0.25.8 заинлайнен в SSR-чанк settings-view, гварды в standalone-роутах — rg); SAST-34: 12 находок 0 C/H/M, 51/51; DAST-34: 129×2 = 258 тестов, 0 FAIL (dev 15 INFO / прод 13 INFO); smoke релизной прод-сборки :3001: root 200, BFF 200, /api 404, CSRF-проба 403, SSRF-проба 400, oversize 413. Vision QA: N/A — UI не менялся (бэкенд-харднинг + SW message-хендлер; прецедент #33).
- Инцидент процесса (исправлен в той же итерации): первый прогон dast-34 с незаменным OUT_DIR перезаписал docs/project/security-qa-33/dast-report-dev.md — восстановлен git checkout; параметр пути во всех новых сканерах переведён на единый OUT_DIR.
- Релиз 0.25.8+build.65 (патч — security-харднинг публичного профиля без изменения пользовательских сценариев): SBOM 672 (зависимости не менялись), архивы deploy (273 файла)/github (340), верификация: sha256sum -c OK, testzip OK, VERSION внутри 0.25.8+build.65, гварды/лимитер/тесты в архивах (rg по листингу), утечек нет (единственный матч фильтра — zap-rules.tsv, штатный файл github-архива), конфиг превью песочницы в архивы не входит.
- Документация: security.md — A01/A06/A07/A09 усилены, § сканеров переписан (sast-34/dast-34, 51 контроль, 129 тестов, XFF-конвенция), самоаудит 0.25.8 по OWASP Top 10:2025 с pre-fix evidence; CHANGELOG 0.25.8; tz.md §7 (506 тестов + строка #34); setup.md — команды ворот sast-34/dast-34.

Stage Summary:
- Релиз 0.25.8+build.65: публичный контур закрыт — SSRF-гвард приватных целей (доказательный pre-fix evidence: слушатель 19 раз), rate limiting (502×10 → 429×2), SW-кэш не переживает сессию, namespace-гвард (defense-in-depth), публичный профиль развёртывания в поставке.
- Ключевые артефакты: download/deploy-0.25.8.zip, download/github-0.25.8.zip, download/SHA256SUMS.txt, download/kladovaya-sbom.json (672), src/lib/grocy/private-network-guard.ts, src/lib/rate-limit.ts, src/lib/pwa.ts, scripts/{sast-34,dast-34,probe-public-34}.mjs, tests/{unit/private-network-guard,unit/rate-limit,unit/sw-purge,integration/connection-guard}.test.{ts,tsx}, docs/project/security-qa-34/{sast-report,dast-report-dev,dast-report-prod}.md.
- SHA256: deploy 4ae1fd29552ae6ecf09b85be6366084899e913f039586372dcc81b967b09c656; github cafc6556b47d9afb4a89ab9107cded2f6770b59a8b5dab2a7c14c61528ea12f8.
- Превью: dev (bun run dev, :3000) и прод standalone (:3001, 0.25.8) работают на demo.grocy.info; DAST прогнан на обеих целях живьём.
- Residual-риски (задокументированы в security.md/README-DEPLOY): DNS-rebinding TOCTOU (redirect:manual закрывает redirect-вариант), in-memory лимитер на процесс (multi-replica → Redis/edge), XFF-спуфинг при прямом открытии 3000 без прокси (запрещено профилем развёртывания).

---
Task ID: 35
Agent: main (Z.ai)
Task: Подъём приложения для просмотра (запрос пользователя «Подними приложение, глянем»)

Work Log:
- Проверено состояние: после обрыва прошлой сессии dev-сервер не работал (процессы :3000/:3001 отсутствовали, .next/standalone нет).
- Выяснен механизм песочницы: фоновые процессы из bash-команд убиваются между вызовами (setsid+nohup+disown не выживает); рабочим оказался паттерн init-скрипта `(nohup … </dev/null &)` — подтверждено тестом.
- Dev-сервер поднят рабочим паттерном: `GROCY_BASE_URL=https://demo.grocy.info SESSION_SECRET=<rand-hex> nohup bun run dev` — PID в .zscripts/dev.pid, лог dev.log; сервер переживает команды, :3000 → 200, прокси :81 → 200.
- BFF-прокси проверен: GET /api/grocy/system/info → Grocy 4.7.1 живой.
- Перезапущен сид демо-данных (scripts/seed-demo.mjs, идемпотентно): русские товары, рецепты, план питания, дела, задачи, батарейки, оборудование, картинки, свои поля.
- Самопроверка через agent-browser: страница рендерится (заголовок «Кладовая», навигация, виджеты с демо-данными), ошибок страницы и консоли нет; скриншот scripts/app-up-check.png.
- В dev.log — известный некритичный warning next-intl ENVIRONMENT_FALLBACK (нет глобальной timeZone), гидратация не ломается (проверено браузером).

Stage Summary:
- Приложение доступно для просмотра: dev на :3000 (Next.js 16, Turbopack), превью через прокси :81, подключение demo.grocy.info (source=env, без ключа — демо-режим).
- Демо-данные свежие (сид перезапущен перед показом, как требует runbook).
- Замечание на будущее: при следующем обрыве сессии поднимать тем же паттерном `(nohup … </dev/null &)` из /home/z/my-project.

---
Task ID: 36
Agent: main (Z.ai)
Task: Итерация #35 — фильтры таблиц переделаны на Excel AutoFilter (запрос: «Фильтры к таблицам — переделай… как в excel — показать/скрыть (всплывайкой), поиск и выбор уже имеющихся значений»)

Work Log:
- Изучена прежняя реализация: строка текстовых инпутов под шапкой таблицы (ListView, итерация #23) + собственная строка в stock-table (итерация #24) + мёртвый LabeledSearch.
- Установлен @radix-ui/react-popover@1.3.1; создана обвязка src/components/ui/popover.tsx (не-модальный, без scroll-lock — паритет с DropdownMenu).
- Новый src/components/list/column-filter-menu.tsx: воронка в заголовке, всплывашка Excel (поиск по значениям, «Выбрать все» с indeterminate и охватом видимых после поиска, чекбоксы существующих значений, Сбросить/Отмена/ОК, Enter=применить, пустой выбор не применяется — ОК задизейблен, «(Пусто)» для пустых, активный фильтр подсвечивает воронку).
- useColumnFilters переведён на наборы значений (AND, точное совпадение) + options (уникальные значения, Intl.Collator numeric/base); onChange(header, []) = сброс; строка инпутов из ListView удалена, воронки — в заголовках.
- stock-table.tsx: строка инпутов удалена, воронки в заголовках Продукт/Срок/Место; stock-overview.tsx: filterText «Срока» = formatShortDate/«Бессрочно» (не ISO).
- i18n: list.{filterSelectAll,filterSearchPlaceholder,filterBlank,filterReset,filterNoMatch}, common.ok — ru+en.
- Удалён мёртвый LabeledSearch (list-filters.tsx).
- Тесты: column-filters.test.tsx переписан (5 — наборы значений, options, AND, сброс пустым массивом); stock-overview.test.tsx — живое взаимодействие с попапом (в фикстуру добавлена вторая строка «Milk»: location Fridge, срок 2026-11-20 — иначе одной строке нечего фильтровать); transactions-export.test.tsx — сброс выделения через фильтр «Тип». Прогоны: tsc 0, lint 0 err (9 старых warning), vitest 506/506.
- Живая проверка agent-browser (demo.grocy.info): склад — воронки в заголовках, попап «Место» (Кладовка/Кухня/Морозильник/Холодильник), поиск «хол» сузил список, снятие «Холодильник»+ОК → 25→22 строки, места в строках только Кухня/Кладовка/Морозильник, воронка подсвечена, повторное открытие помнит выбор («Выбрать все» indeterminate, «Сбросить» на месте), Сбросить → 25 строк; мобильный 360px — «Место» скрыта вместе со столбцом (hiddenOnMobile), «Срок» работает; Хозяйство→Дела (таблица) — воронки Название/Исполнитель, «(Пусто)» у исполнителя; ошибок страницы/консоли нет. Скриншоты: scripts/excel-filter-{popup,mobile,chores}.png.
- CHANGELOG: секция «0.26.0 — в разработке (итерация #35)». Dev-сервер перезапущен (PID в .zscripts/dev.pid, :3000 → 200).

Stage Summary:
- Excel AutoFilter во всех таблицах приложения; старая строка поиска удалена; семантика «выбор значений» вместо подстрок; 506/506 тестов, живая проверка пройдена.
- Релизный ритуал (архивы/SBOM/ворота) не выполнялся — пользователь смотрит UX вживую, версия 0.26.0 в разработке.

---
Task ID: 37
Agent: main (Z.ai)
Task: Итерация #36 — пять пунктов пользователя: чекбокс «обязательное», дата-фильтры (день/диапазон), история цен во вкладку, история покупок партий, вопрос про настройку сроков

Work Log:
- П.1: UserfieldDialog (asset-dialogs.tsx) — «Тип поля» на полную строку, чекбоксы «Обязательное»+«Показывать в списке» единым рядом (flex flex-wrap gap-x-6, h-8), вместо висячего чекбокса в grid-ячейке на уровне подписи.
- П.2: column-filter-menu.tsx — два режима: values (Excel AutoFilter) и date (пресеты-чипы Просрочено/Сегодня/Завтра/7д/30д/Без срока + нативные date-inputs От/До, Enter=применить, blank-режим «Без срока», пустой черновик не применяется); ListColumn.filterDate; ColumnFilterValue = string[] | DateRange; хук фильтрует диапазоном/blank, reset-ключи сохранены (JSON.stringify values); ListView и stock-table (filterHead/filterHeadDate) подключают по определению колонки. Потребители: склад «Срок», задачи «Срок», дела «Следующее» (date-часть datetime), свои поля типа date (asset-table).
- П.3+4: product-detail.tsx — Tabs (radix, общий TabsList с пилообразным индикатором): Обзор/Партии/История цен; счётчики вкладок aria-hidden (не портят accessible name); таблица партий: Куплена|Цена|Кол-во|Срок|Магазин (магазин hidden sm), сортировка по purchased_date desc; пустая история цен — заглушка priceHistoryEmpty; useStores подключён для магазина партий.
- i18n: list.{filterOverdue,filterToday,filterTomorrow,filter7d,filter30d,filterNoDate,filterFrom,filterTo}, product.{tabOverview,tabEntries,tabPrices,entryStore,priceHistoryEmpty,stockEntries переформулирован} — ru+en.
- Тесты: юнит (10: значения 5 + даты 5: точный день, открытый диапазон, blank, сброс пустым диапазоном/null, AND с выбором значений); stock-overview — дата-режим «Срока» (пресеты присутствуют, день 2026-11-20, «7 дней» прячет обе, Сбросить, пустой draft → ОК disabled + Отмена); product-price-history — клик вкладки через userEvent (fireEvent.click не активирует Radix-таблицы), пустая история — заглушка; фикстура стока — guard от undefined. Гочча: agent-browser find --name матчится подстрокой — «ОК» кликал «Покупки» в сайдбаре; лечится ref-ами из свежих снапшотов (последнее вхождение для попапа в конце body).
- Прогоны: tsc 0; lint 0 err (9 старых warning, новый — img в product-detail, паритет с user-avatar); vitest 511/511.
- Живая проверка (demo.grocy.info): склад «Срок» — попап с пресетами+От/До, «7 дней» 25→8 строк (все сроки ≤30 окт), «Без срока» 0 (бессрочных в стоке нет — сверен curl'ом), «Просрочено» → только Кефир (единственный просроченный), «Сбросить» → 25; воронка подсвечена, попап помнит От; форма поля — чекбоксы в ряд; карточка Молока — вкладки, Партии (Куплена 24 окт | 89,90 $ | …), История цен; задачи — таблица, «Срок» дата-попап; мобильный 360 — скриншоты. Ошибок страницы/консоли нет. Скриншоты: scripts/{date-filter-popup,userfield-form-fixed,product-entries-tab,product-prices-tab,product-tabs-mobile,tasks-date-filter}.png.
- П.5 (ответ пользователю, без кода): сроки годности настраиваются в трёх местах — форма продукта (Справочники → Товары → «Срок годности, дней», дефолт подставляется в диалог покупки), диалог покупки/инвентаризации (поле «Срок годности» на конкретную партию), вкладка «Партии» (просмотр сроков по покупкам).

Stage Summary:
- Все 5 пунктов закрыты; Excel-фильтр вырос до дата-режима; карточка продукта стала вкладочной; 511/511 тестов, tsc/lint чисто.
- Версия 0.26.0 в разработке; релизный ритуал не выполнялся (пользователь смотрит UX).

---
Task ID: 38
Agent: main (Z.ai)
Task: Итерация #37 — сортировка кликом по заголовкам таблиц + график динамики цены (запрос: «Давай сортировку по клику на заголовки таблиц, потом можно и график цен забабахать»)

Work Log:
- Новый общий модуль src/components/list/list-sorting.tsx: SortableColumn.sortValue + хук useListSort (трёхстейтный цикл asc → desc → собственный порядок списка; sortKey для reset-ключа пагинации) + SortableHeaderButton (шеврон направления, полупрозрачный двусторонний шеврон у неактивных — видно на таче) + compareBySortValue (строки — Intl.Collator numeric/base «Кефир 2» < «Кефир 10», числа численно, даты ISO, null/undefined тонут в конец при ЛЮБОМ направлении — семантика Excel) + ariaSortOf (aria-sort на th).
- ListView: колонки с sortValue рендерят кнопку-заголовок рядом с воронкой Excel-фильтра; пропсы sort/onSortToggle от хука вызывающего. Порядок конвейера: верхние фильтры → useColumnFilters → useListSort → usePagedItems (сортировка не скрывает строки — выделение сохраняется, но страница сбрасывается на 1).
- Подключено ко ВСЕМ таблицам: склад (5 колонок, selector «Сортировка» тулбара удалён как дубль; базовый порядок — по продукту), журнал операций (Кол-во сортируется по отображаемому ЗНАКУ consume-минуса), задачи/дела (селект сортировки дел удалён; база — byNext)/батарейки/оборудование/рецепты (Название/Порции/Стоимость)/активы (титул + юзерфилд-колонки по raw-значению), карточка продукта — Партии и История цен (локальные useListSort, база — свежие сверху).
- График цен: src/lib/chart-logic.ts (priceStats, niceStep 1/2/2.5/5×10^k, priceAxis с паддингом домена и 3–5 «nice»-тиками, stepDecimals, xTickIndices с первым/последним и дедупом) + src/modules/stock/price-chart.tsx (SVG без библиотек: линия+градиент, точки с ховер-тултипом цена/полная дата/магазин, сетка, ось X до ~w/110 меток, ResizeObserver ширины с фолбэком 640, цвета через currentColor-токены, плашки Мин/Макс/Средняя, aria-label-сводка; рендер от ≥2 точек с ценой).
- i18n: list.{sortColumn,sortAsc,sortDesc}, product.{priceChart,chartMin,chartMax,chartAvg,chartPeriod} — ru+en; удалены осиротевшие stock.{sort,sortBy*} и household.{filterSortLabel,sortByNext,sortByName}.
- Демо-данные: scripts/seed-price-history.mjs (идемпотентный) — «прошлые» покупки (Молоко 4, Кефир 3, Хлеб 2, Помидоры 3, Сыр 3) с best_before=вчера и последующим FIFO-списанием того же количества: price-history наполняется, текущий сток/партии не меняются (проверено: Молоко сток 1 л, повторный запуск — все «пропускаю»).
- Тесты: юнит list-sorting.test.tsx (11: компаратор числа/строки/blank-sinking в обоих направлениях, цикл, смена колонки, игнор без проекции, sortKey) и chart-logic.test.ts (13: stats/niceStep/priceAxis-инварианты/flat-серия/дикие спаны/stepDecimals/xTickIndices); интеграционные: stock-overview — полный цикл «Остаток» asc/desc/reset + «Цена» (3 строки Bread/Cookies/Milk с различимыми порядками, aria-sort), product-price-history — график (svg role=img, плашки, 43,07 $ средняя) и сортировка «Цена» asc/desc/reset. Гоччи: findAllByText асинхронный (промис не имеет .map — хелпер tableDates с await); ariaSortOf в stock-table вызывался без header (aria-sort навсегда «none») — починено; stock colAmount = «Остаток», не «Кол-во».
- Прогоны: tsc 0; lint 0 err (9 старых warning — паритет); vitest 535/535 (+24).
- Живая проверка (agent-browser, demo.grocy.info): склад — «Остаток» 0,4→asc / 5 кг→desc / Бананы→сброс; карточка Молока — «История цен»: график «Динамика цены, с 26 сент. по 24 окт.» (svg 960×260 десктоп / 328×180 мобайл 360), тултип «79,90 $ 26 сентября 2026 г.», сортировка «Дата» asc→desc→сброс; журнал операций (режим таблицы) — «Тип» asc: Покупки→Списания; заголовки задач/журнала со стрелками. Ошибок страницы/консоли нет. Скриншоты: scripts/{price-chart,price-chart-tooltip,price-chart-mobile}.png.
- CHANGELOG: 0.26.0 — в разработке (итерации #35–37).

Stage Summary:
- Все таблицы приложения сортируются кликом по заголовку (Excel-цикл), селекты сортировки склада/дел удалены как дублирующие; на «Истории цен» появился SVG-график динамики с тултипом и мин/макс/средней; демо-стенд наполнен историей цен. 535/535 тестов, tsc/lint чисто.
- Релизный ритуал не выполнялся — пользователь смотрит UX, версия 0.26.0 в разработке.

---
Task ID: 39
Agent: main (Z.ai)
Task: Итерация #38 — три пункта пользователя: график расходов на дашборд, кнопка добавления товара на склад, кнопка «Поля» в модалках кастомного актива

Work Log:
- П.1 График расходов: новый src/modules/dashboard/expense-chart.tsx — SVG-линия с градиентной заливкой и точками поверх того же chart-logic.ts (#37: priceAxis/niceStep/stepDecimals/xTickIndices); недели — РАВНЫЕ корзины (X по индексу, не по времени), Y-подписи — компактные числа без валюты (валюта — в тултипе), X — локализованные day/month начала недели (Intl 2-digit), прорежка xTickIndices по ширине; ховер-тултип «цена + Неделя: ПН–ВС» (ВС = weekStart+6); ширина — ResizeObserver (фолбэк 320 для SSR/тестов), высота фикс. 88 — линейка виджетов растёт от графика, не от данных; пустой массив → null. dashboard-grid: кейс expensesChart переведён с BarChart на ExpenseChart (BarChart остался только в dueChart), useLocale в сетке.
- П.2 Кнопка «Пополнить склад»: ProductPicker (shopping) получил опциональный onQueryChange (обратная совместимость); новый src/modules/stock/add-to-stock-dialog.tsx — пикер + при непустом запросе кнопка «Создать продукт «имя»» (stock.createProductInline); выбор продукта → onPick → существующая цепочка purchaseTargetId → useStockProduct → PurchaseDialog; создание → setCreateName → ProductFormDialog → покупка. stock-overview: кнопка в тулбаре (рядом с ListDisplayMenu) + дубль в пустом состоянии «Склад пуст»; подключён useProducts.
- П.3 Поля из модалок: UserobjectDialog — проп canManageFields (гейт MASTER_DATA_EDIT, передан из asset-view в обеих точках): кнопка «Поля · N» (manageFieldsCount) в шапке (sm:pr-8 — не наезжает на абсолютный крестик) открывает вложенный SectionFieldsDialog; мутации менеджера инвалидируют запрос userfields → список полей формы обновляется ВЖИВУЮ, значения не теряются (ключи — неизменяемые технические имена). UserentityDialog — для существующих разделов строка «Поля · N» + кнопка «Поля раздела» → тот же менеджер; взаимный импорт entity-dialog ↔ asset-dialogs безопасен (hoisted function declarations, использование только в рендере).
- i18n: stock.{addToStock,addToStockTitle,addToStockPlaceholder}, dashboard.expensesWeekRange — ru+en.
- Тесты (+4): dashboard-view — график (svg role=img, line path «M…», 8 точек, ховер последней → «10,00 $» в тултипе и заголовке — getAllByText ×2, «Неделя:»); stock-overview — «Пополнить склад»: пикер открыт, «Квас» → «Создать продукт «Квас»», выбор Cookies → «Пополнить — Cookies» + «Количество»; asset-view — менеджер полей из модалки записи («Изменить» → «Поля · 3» → «Поля · Домашний инвентарь», «Текст · в списке», «Новое поле») и из редактора раздела (прямой рендер, «Поля · 3» → «Поля раздела»). Гоччи: у ProductPicker инпут и listbox оба «Продукт» — getByRole textbox disambiguates; aria-label дублирует сумму в тултипе и заголовке виджета.
- Прогоны: tsc 0; lint 0 err (9 старых warning); vitest 539/539 (+4).
- Живая проверка (agent-browser, demo.grocy.info): дашборд — график «Расходы на покупки» (svg 960-широкий десктоп / 294×88 мобайл 360), ховер → «6 693,40 $ / Неделя: 19.10 – 25.10»; vision-тур: метки читабельны, тултип целиком, график в карточку помещается. Склад — «Пополнить склад» → пикер (Молоко/Кефир/…), «Квас» → «Создать продукт «Квас»», выбор Молока → «Пополнить — Молоко 2,5% 1 л» (цена 89,90 подтянулась) → сабмит → сток Молока 1→2 (сверено curl'ом). Активы — «Домашний инвентарь»: «Новая запись» → «Поля · 3» → менеджер поверх формы → «Новое поле» → «Гарантия до» (3-й уровень модалок) → Закрыть → форма вживую показывает «Поля · 4» и новое поле; «Изменить раздел» → строка «Поля · 4» + «Поля раздела» → менеджер; мобильная модалка записи — кнопка не наезжает на крестик (vision). Ошибок страницы/консоли нет. Скриншоты: scripts/{expenses-chart-dashboard,expenses-chart-tooltip,expenses-chart-mobile,add-to-stock-picker,add-to-stock-purchase,add-to-stock-mobile,record-dialog-fields-manager,section-editor-fields,section-editor-fields-manager,record-dialog-mobile}.png.
- CHANGELOG: секция 0.26.0 расширена до «итерации #35–38».

Stage Summary:
- Дашборд получил линейный график расходов (SVG, тултип, общий chart-logic с #37); на складе — явная кнопка добавления товара с цепочкой пикер→покупка и созданием продукта; поля кастомного актива редактируются изнутри модалки записи и редактора раздела (вложенный менеджер, живое обновление формы). 539/539 тестов, tsc/lint чисто, живая проверка с vision-туром пройдена.
- Релизный ритуал не выполнялся — пользователь смотрит UX, версия 0.26.0 в разработке.

---
Task ID: 40
Agent: main (Z.ai)
Task: Итерация #39 — три пункта пользователя: кнопка редактирования у каждого поля в модалке записи, разбивка расходов по магазинам (виджет + фильтр журнала), кнопка «История» в карточке записи актива

Work Log:
- П.1 Карандаши полей: UserobjectDialog (asset-dialogs.tsx) — строка подписи каждого поля стала flex «подпись + карандаш» (гейт canManageFields/MASTER_DATA_EDIT, aria-label «Изменить — {поле}», title-подсказка); state editingField → вложенный UserfieldDialog (2-й уровень модалок) с тем же контрактом живого обновления, что и менеджер #38 (инвалидация userfields → форма перерисовывается, значения живут по неизменяемым техническим именам).
- П.2 Разбивка по магазинам: dashboard-logic.ts — expensesByStores(log, stores, now, weeks=8) (те же фильтры, что weeklyExpenses: purchase/!undone/price!=null/окно; бакет null → «—», неизвестные id → «#id»; сортировка по total desc). dashboard-view — состояние storeFilter (number|null), scopedLog для weeklyExpenses, storeExpenses из полного лога, useStores. dashboard-grid — виджет expensesChart: чипы «Все/{магазины}» (aria-pressed, выбор = фильтр графика, подпись «· {магазин}», повторный клик = сброс) + строки разбивки (имя, сумма, мини-бар доли, топ-5 + «+N») — клик по строке → onNavigate({kind:"historyStore"}). WidgetCard (dashboard-cards) — onClick стал опциональным (div-контейнер: вложенные кнопки в button невалидны).
- П.2 Журнал: view-router — HistoryStoreParam (number|"none"|null), parseHistoryStore/parseHistoryType (валидация словаря типов), HistoryFilter в navigate/replace, URL ?view=history&store={id|none}&type=. app-shell — key={`history:${store}:${type}`}, initialStore/initialType; DashboardTarget + kind "historyStore" (goDashboard → navigate с {store, type:"purchase"}). transactions-view — селект «Магазин» (Все/магазины/«Без магазина», строковые значения LabeledSelect), фильтр записей, колонка «Магазин» (filterText/sortValue/hiddenOnMobile, Excel-воронка + сортировка), магазин в метастроке карточек, resetKey выделения/пагинации расширен store.
- П.3 «История»: asset-record.tsx — inline-секция журнала заменена кнопкой «История» в ряду действий (только при journal !== null; бейдж-счётчик entries.length, появляется с догрузкой) → модалка «История · {запись}» с тем же таймлайном (момент, из → в, автор, комментарий) + пустое состояние; карточка компактнее.
- i18n ru/en: dashboard.{storeScopeLabel,storeScopeAll,storeBreakdownLabel,storeRowAria,storeRowsMore}, transactions.{colStore,storeNone}, assets.{editFieldHint,journalHistory,journalHistoryTitle,journalHistoryEmpty}.
- Демо-данные: scripts/seed-store-expenses.mjs (идемпотентный ≥10 покупок с магазином; приём seed-price-history: покупка в прошлом + best_before «вчера» + FIFO-списание итога — сток не меняется; 36 покупок по Пятёрочке/Ленте/Магниту за 5 недель; api() терпит пустое тело GET → []). seed-demo.mjs — магазинам добавлен round-robin при пополнении стока (storeIds). Инцидент демо: /api/stock/log стабильно отдаёт 200 с пустым text/html (gotchas №38, приложение читает objects/stock_log — живой и полный: 139 строк), сид переведён на objects/stock_log.
- Тесты (+7, всего 546/546): юнит expensesByStores (3: группировка/сортировка/null-бакет, пропуски, «#id»); интеграционные: dashboard #39 (чипы «Все/Лента/Пятёрочка», итог 55→40 при выборе чипа и обратно, клик строк → historyStore 3 и "none", подпись «· Пятёрочка»), #38 обновлён (10,00 $ теперь ×3 — заголовок+тултип+строка «—»), transactions (deep-link initialStore=3+purchase → 1 строка «Лента», колонка «Магазин» + воронка в таблице), asset-view (карандаш «Изменить — Где лежит» → редактор с caption; «История» с бейджем 1 → модалка с таймлайном → закрыть). Гоччи: storeSchema.active — 0|1, а не boolean (моки active:true валились в zod); role="listitem" на кнопке ЗАМЕНЯЕТ неявную роль button (сломало getByRole — убрано, обёртка стала role="group"); formatPrice клеит валюту через U+00A0 (exact-матчинг aria-label не нормализует NBSP → regex-имена); два «Закрыть» (футер + встроенный X диалога) → getAllByRole[0]; бейдж истории асинхронен (journal-запрос) → waitFor.
- Прогоны: tsc 0; eslint 0 err / 9 старых warning; vitest 546/546.
- Живая проверка (agent-browser, dev :3000 на demo.grocy.info): дашборд — чипы «Все/—/Лента/Магнит/Пятёрочка», строки «—: 10 038,50 / Лента: 2 109,10 / Магнит: 1 863,80 / Пятёрочка: 1 772,10» (суммы сверены с objects/stock_log curl'ом); клик «Лента: 2 109,10 $» → URL ?view=history&store=4&type=purchase, селекты Тип=Покупка/Магазин=Лента, 12 строк — все Лента; таблица: колонки «Продукт|Кол-во|Тип|Магазин|Время», 12 ячеек «Лента»; чип «Лента» → график 2 109,10 + «за 8 нед. · Лента», повтор → 15 783,50 (полный охват). Активы: журнал раздела включён через UI («Изменить раздел» → «Вести журнал» — ensureJournalEntity живьём, journal-2 скрыт из меню); переход «С комментарием…» → кнопка «История 1» → модалка «24 окт., 15:56 | Заменить → Отлично | Demo User | Замена фильтра…»; второй переход → бейдж живьём стал «История 2» (рефетч-цепочка userobjects→values); «Изменить» → карандаши у всех 4 полей → «Изменить — Гарантия до» → редактор с данными. Ошибок страницы/консоли 0. Скриншоты: scripts/{iter39-dashboard-stores,iter39-dashboard-store-chip,iter39-dashboard-mobile,iter39-journal-store-filter,iter39-journal-mobile,iter39-history-dialog,iter39-field-pencil}.png.
- CHANGELOG: секция 0.26.0 расширена до «итерации #35–39».

Stage Summary:
- Дашборд: разбивка расходов по магазинам с выбором охвата графика и переходом в «покупки магазина»; журнал операций: фильтр/колонка магазина + deep-link; модалка записи: карандаш у каждого поля; карточка записи: «История» с бейджем и модалкой из скрытой журнальной сущности. 546/546 тестов, tsc/lint чисто, живая проверка с vision-скриншотами пройдена.
- Релизный ритуал не выполнялся — пользователь смотрит UX, версия 0.26.0 в разработке.

---
Task ID: 41
Agent: main (Z.ai)
Task: Итерация #40 — два пункта пользователя: журналирование любого CRUD полей записи в технический журнальный актив, кнопка удаления поля рядом с карандашом в модалке записи

Work Log:
- Ответ на вопрос «Ты такое сделал?»: ЧАСТИЧНО. Журнал пополнялся только статусными переходами (useTransitionStatus) и вычищался при удалении записи; СОХРАНЕНИЕ записи через модалку (useSaveUserobject) и СОЗДАНИЕ записи в журнал не писали ничего — «История» могла врать. Закрыто в этой итерации.
- П.1 Журналирование CRUD: lifecycle-logic.ts — чистый diffRecordValues(fields, previous, next) → RecordFieldChange[] (только изменённые поля; для полей, отсутствующих в previous — создана запись или поле добавлено позже — запись только если значение отличается от «пустого дефолта» userfieldInitialValue: нетронутый чекбокс «0» историю не порождает; поля без живого определения игнорируются). use-lifecycle.ts — новый хук useSaveUserobjectWithJournal: фильтрует values до живых определений (значение удалённого в открытой модалке поля не воскрешается в PUT — проверено живьём), saveUserobject (custom.ts теперь возвращает id записи — нужно для атрибуции истории свежесозданной записи), затем КАЖДОЕ изменение — отдельной строкой в журнальную сущность (field=caption, from, to, author=userDisplayName, best-effort: сбой → toast journalRecordWriteFailed, сохранение не блокируется — тот же контракт, что у статусных переходов).
- П.1 Схема журнала: JournalFieldLabels + 6-е поле field («Поле», text-single-line); ensureJournalEntity создаёт его у новых журналов; ensureJournalFieldColumn — ЛЕНИВАЯ идемпотентная миграция журналов, созданных до #40 (вызывается перед первой записью с field). JournalEntryInput.field опционален (статусные переходы не пишут его — совместимо со старыми строками). asset-record.tsx таймлайн: префикс «{поле}: » у записей с field, пустые from/to — «—», старые строки без field рендерятся как раньше; journalHistoryEmpty переформулирован («записи появляются при смене статуса и редактировании полей»).
- П.2 Корзина поля: UserobjectDialog — рядом с карандашом (#39) у подписи каждого поля кнопка удаления (Trash2, гейт canManageFields/MASTER_DATA_EDIT, aria-label «Удалить — {поле}», title deleteFieldActionHint, деструктивный ховер) → AssetDeleteDialog(kind:"field") с предупреждением о потере значений; после DELETE (useDeleteUserfieldDefinition) форма теряет строку поля вживую. i18n ru/en: journalFieldField, deleteFieldActionHint, journalRecordWriteFailed.
- Тесты (+8, всего 554/554): юнит diffRecordValues (5: апдейт только изменённых с from/to; очистка → пустой «в»; создание — только заполненные, нетронутый чекбокс пропускается; поле, добавленное после создания записи, журналирует только реальный ввод; значения полей без определения игнорируются); интеграционные asset-view (3: редактирование через модалку → PUT записи + ленивое создание колонки field в «старом» журнале + журнальная строка {asset_id, field, from, to, author}; создание записи с журналом → строка записи + одна журнальная строка для единственного заполненного поля; корзина в модалке записи → подтверждение с предупреждением → DELETE userfields/11). registerAssetHandlers получил /user (модалка записи резолвит автора); тест #16 «creation checkbox» обновлён с пяти до шести полей журнала.
- Прогоны: tsc 0; eslint 0 err / 9 старых warning; vitest 554/554.
- Инцидент окружения: dev-сервер был мёртв (stale PID), а после рестарта BFF отдавал 503 — в .env отсутствовал GROCY_BASE_URL (была только DATABASE_URL); добавлен GROCY_BASE_URL=https://demo.grocy.info (дефолт из .env.example), сервер перезапущен (PID в .zscripts/dev.pid), /api/connection → connected:true.
- Живая проверка (agent-browser, dev :3000 на demo.grocy.info): журнал-2 существовал со старой схемой (5 полей) — идеальный стенд миграции. Модалка записи: у всех 4 полей «Изменить — …» + новые «Удалить — …». Заполнил «Гарантия до» → 2027-05-01 → Сохранить → curl: значение сохранено; у journal-2 лениво создано поле field (id 19, «Поле»); журнальная строка 8 {asset_id:3, field:«Гарантия до», from:null, to:«2027-05-01», author:«Demo User»}; «История 1» → таймлайн «24 окт., 20:00 · Гарантия до: — → 2027-05-01 · Demo User». Смена двух полей сразу («Где лежит» + «Гарантия до») → строки 9 и 9/10 с обоими from→to; «История 3» с бейджем, три строки таймлайна корректны. Корзина: создал «Проверка корзины» через менеджер → форма вживую «Поля · 5» с карандашом и корзиной у нового поля → «Удалить — Проверка корзины» → подтверждение «Удалить «Проверка корзины»? Значения поля во всех записях будут потеряны» → DELETE → curl: поля нет, форма «Поля · 4» (строка исчезла после рефетча). PUT при этом ушёл только с живыми ключами (удалённое поле не воскресло). Мобайл 360: у каждой подписи ровно 2 кнопки, горизонтального переполнения нет. Ошибок страницы/консоли нет (только старый warning metadataBase). Загадка несвязанная с фичей: между двумя curl'ами значение tags записи 3 изменилось «На гарантии»→«На гарантию» БЕЗ участия приложения (diff не создал ложной записи — previous===submitted на момент сохранения; сид-скрипт при этом не запускался; вероятнее всего — внешний писатель на публичном демо). Демо-данные после проверки: запись 3 с 3 строками истории оставлены как демонстрация. Скриншоты: scripts/{iter40-history-field-entry,iter40-record-dialog-pencil-trash,iter40-field-trash-confirm,iter40-history-three-entries,iter40-record-dialog-mobile}.png.
- CHANGELOG: секция 0.26.0 расширена до «итерации #35–40».

Stage Summary:
- Любой CRUD полей записи (создание/редактирование через модалку) отражается в техническом журнальном активе: по строке на каждое изменённое поле, с автором; старые журналы мигрируются лениво шестой колонкой «Поле»; удаление записи вычищает историю (было). В модалке записи у каждого поля — карандаш + корзина (удаление с подтверждением). 554/554 тестов, tsc/lint чисто, живая проверка на demo.grocy.info с проверкой API-состояния пройдена.
- Релизный ритуал не выполнялся — пользователь смотрит UX, версия 0.26.0 в разработке.
---
Task ID: 42
Agent: main (Z.ai)
Task: Итерация #41 — вычистка гарантийного хардкода до конца (сид + живой стенд), ответ про статус Excel-фильтров

Work Log:
- Ответ на «Так ты так и не вычистил хардкод гарантии?»: в ПРИЛОЖЕНИИ гарантий не было с 0.19.0 (rg по src: только исторические комментарии в calendar-logic/view). Оставался хардкод в ДЕМО-СИДЕ: scripts/seed-demo.mjs докладывал полю оборудования «Гарантия до» (warranty-until, date, наследие сида 0.8.0) + значения (Dyson V8 2027-03-01, Мультиварка 2026-12-15); живой стенд поверх того имел тестовое поле «Гарантия до» (garantiya-do, text-single-line, артефакт живых проверок #38) в «Домашнем инвентаре» со значением у записи 3 и две журнальные строки о нём (артефакт #40).
- Сид вычищен: ensureUserfield(equipment, «Гарантия до») удалён; warranty-значения equipment убраны из householdValues; комментарий/лог обновлены («Зона/Типоразмер/Контекст»).
- Сид получил блок «Уборка гарантийного хардкода» (идемпотентный, после уборки exampleuserentity): удаляет userfields equipment/warranty-until (или caption «Гарантия до») и userentity-home-inventory/garantiya-do (или caption «Гарантия до»); затем по журнальным сущностям (regex /^journal-\d+$/ — совпадает с journalEntityName приложения) читает их строки через userfields и удаляет строки с field === «Гаранция до». Опция «На гарантию» чек-листа «Метки» оставлена — данные пользователя, не логика.
- Попутный фикс: идемпотентность записей «Домашнего инвентаря» была по ПОЛНОМУ значению place — дрейф места через UI (тесты #40) заставил сид создать дубль «Набор ножей» (запись 11). Переведено на ПРЕФИКС названия (до « — », первый match), дубль удалён со стенда (DELETE userobjects/11), повторный прогон сида: «Свои записи: создано 0».
- Прогон сида на demo.grocy.info: «Уборка: удалено гарантийное поле equipment/warranty-until», «…userentity-home-inventory/garantiya-do», «…журнальная строка 8/10 о гарантии». Значения полей умирают вместе с определением (equipment GET → []), гарантиya-do исчез из значений записей.
- Живая проверка (agent-browser, dev :3000): на дашборде текста «Гарантия» нет; активы — «Поля · 3», «3 записи», статусные чипы Отлично 1/Норма 2/Заменить 0; карточка «Набор ножей» — секция «Данные записи» без гарантии, «История 1»; модалка изменения — 3 поля (Где лежит/Состояние/Метки) с карандашом+корзиной у каждого; оборудование — 3 позиции без гарантийных полей; журнал операций (таблица) — воронки фильтров у Продукт/Тип/Магазин, открыт попап «Магазин»: «Поиск по значениям», «Выбрать все», чекбоксы «—/Лента/Магнит/Пятёрочка», «Отмена/ОК» — Excel AutoFilter из #35 работает живьём. Ошибок страницы/консоли нет. Скриншоты: scripts/{iter41-filter-excel-popup,iter41-assets-no-warranty}.png.
- Ворота: tsc 0; eslint 0 err / 9 старых warning (seed-demo.mjs вне lint-scope); vitest 554/554.
- CHANGELOG: секция 0.26.0 расширена до «итерации #35–41» (+ подраздел «Изменения (демо-стенд) — итерация #41»).

Stage Summary:
- Гарантийный хардкод вычищен полностью: сид не создаёт гарантийные поля и активно удаляет их (плюс журнальные строки о них) с существующих стендов; живой стенд чист (userfields без warranty/garantiya, 3 записи без дублей, 3 журнальные строки — только статусные переходы и смена «Где лежит»). Excel-фильтры (#35) подтверждены живьём. 554/554, tsc/lint чисто.
- Релизный ритуал не выполнялся — пользователь смотрит UX, версия 0.26.0 в разработке.
---
Task ID: 43
Agent: main (Z.ai)
Task: Релиз 0.26.0 — релизный ритуал по запросу «Подготовь архивы»: ворота, возврат лимита 500 строк, синхронизация SBOM, архивы deploy/github + SHA256SUMS

Work Log:
- Триггер: «Подготовь архивы» — с релиза 0.25.8+build.65 накоплены итерации #35–41 (Excel AutoFilter, сортировка заголовков, графики цены/расходов, «Пополнить склад», поля из модалок, разбивка по магазинам, «История», журналирование CRUD полей, вычистка гарантийного хардкода), релизный ритуал не проводился. Разведка: git чист (74 коммита), все файлы ритуала на месте.
- Ворота: tsc 0; eslint 0 err / 9 известных warning; vitest 554/554 (53 файла); npm audit --omit=dev 0 vulns; prod build ✓ (версия 0.26.0 заинлайнена в SSR-чанк settings-view — как в #34).
- Ловушка ворот №1 — правило 1.11 (≤500 строк на файл): asset-dialogs.tsx (557) и dashboard-grid.tsx (563) молча переросли лимит в итерациях #38–40. Сплит: assets/userfield-dialogs.tsx (373, листовой модуль — редактор поля, менеджер полей раздела, подтверждение удаления; старые пути импорта сохранены re-export'ами, asset-dialogs.tsx 209 остался фасадом записи) и dashboard/expenses-widget.tsx (136 — тело виджета «Расходы на покупки»: чипы магазинов + разбивка; локаль — useLocale внутри виджета, проп не нужен). DOM-вывод не изменился — 554/554 без единой правки тестов; новых циклов импорта нет (userfield-dialogs — лист, expenses-widget → dashboard-view только import type).
- Ловушка ворот №2 — SBOM: генератор (gen-sbom.mjs) читает package-lock.json как «resolved tree», а тот не обновлялся с итерации #31 — не знал @radix-ui/react-popover из #35 (жил только в bun.lock). npm install --package-lock-only (node_modules не тронуты), SBOM 672 → 717 компонентов. В архивы уходит bun.lock (всегда актуален), package-lock.json в состав архивов не входит — поставка не пострадала, пострадала бы только инвентаризация.
- Версионирование: VERSION 0.25.8 → 0.26.0; CHANGELOG — дата релиза (2026-10-25) + секция «Релизная гигиена»; tz.md §7 — строка ворот 2.2 обновлена (554 теста) + сводовая строка итераций #35–41.
- Ритуал (порядок сверен с историей: код-коммит → сборка → релиз-коммит): рефакторинг+версия закоммичены (№75) → build-release.sh 0.26.0 → штамп 0.26.0+build.75 → SBOM → верификация.
- Верификация: sha256sum -c OK (оба архива); unzip -t OK; VERSION внутри обоих архивов 0.26.0+build.75; новые файлы (userfield-dialogs.tsx, expenses-widget.tsx) в обоих архивах; react-popover в bun.lock обоих архивов; гварды (private-network-guard, rate-limit, http-origin-guard) в поставке; утечек нет — единственный матч по .env это штатный .env.example (11.2), Caddyfile/логи/конфиг песочницы не входят.
- Инцидент-мелочь: запуск «node scripts/gen-sbom.mjs --help» создал мусорный файл «--help» в корне (argv[2] трактуется как путь вывода) — удалён; lesson: у скрипта нет --help, только позиционный аргумент.

Stage Summary:
- Релиз 0.26.0+build.75 собран по регламенту RULES.md 11.2/11.3: download/deploy-0.26.0.zip (282 файла, 1,87 МБ), download/github-0.26.0.zip (351 файл, 2,26 МБ), download/SHA256SUMS.txt, download/kladovaya-sbom.json (717 компонентов).
- SHA256: deploy 8e60cfaa60ef77f4da572bc9059cd40a99252f188534c75c8283155abb4815db; github 6368d4445a79f9fd5554fa6dcf5d8500826b90d4b79ae5a12c6911d54adb7c56.
- Долги, найденные воротами и закрытые в ритуале: лимит 500 строк (2 файла) и рассинхрон package-lock.json → SBOM. Ворота: 554/554, tsc/eslint 0, 0 prod vulns, prod build ✓.
---
Task ID: 44
Agent: main (Z.ai)
Task: «Подними сервер» — запуск dev-сервера после простоя

Work Log:
- Стартовое состояние: PID 2814 из .zscripts/dev.pid мёртв, порт 3000 свободен.
- Инцидент повторился (как в #40): в .env не было GROCY_BASE_URL — BFF отдал бы 503. Добавлен GROCY_BASE_URL=https://demo.grocy.info (дефолт .env.example).
- Запуск: nohup bun run dev в фоне, PID 1042 → .zscripts/dev.pid, лог .zscripts/dev-server.log.
- Верификация: GET / → 200 (первый рендер ~10с — компиляция, далее 243мс); /api/connection → {"connected":true,"baseUrl":"https://demo.grocy.info","source":"env","hasKey":false}. В логе только известные старые warning (ENVIRONMENT_FALLBACK timeZone next-intl; middleware→proxy codemod подсказка Next 16) — ошибок нет.

Stage Summary:
- Dev-сервер 0.26.0 работает на localhost:3000, связь с demo.grocy.info установлена. PID 1042 (.zscripts/dev.pid), лог .zscripts/dev-server.log.
---
Task ID: 45
Agent: main (Z.ai)
Task: «Приложение готово к проксированию через nginx?» — верификация по коду + живые тесты заголовков

Work Log:
- Разведка: хардкодов хоста в src нет; WebSocket/SSE нет (Upgrade не нужен); CSP 'self' — все URL относительные; output: standalone в next.config.ts; origin-guard сравнивает только host-часть Origin vs Host (осознанно — за TLS-прокси схемы легитимно расходятся); rate-limit ключуется по ПОСЛЕДНЕЙ записи XFF; cookie ставит Secure при x-forwarded-proto=https.
- Инцидент: окружение сброшено между сообщениями (dev-сервер мёртв, .zscripts/dev-server.log исчез). Перезапуск: PID 1157, /api/connection → connected:true.
- Живые тесты (curl в nginx-схеме заголовков): (1) Host=home.example + Origin=https://home.example → 200 — доверенный; (2) Origin=evil.example → 403 forbidden_origin; (3) Sec-Fetch-Site: cross-site → 403; (4) X-Forwarded-Proto: https → Set-Cookie содержит Secure (без proto — нет); (5) рейт-лимит: 10 POST /api/connection с РАЗНЫМИ подделанными префиксами XFF, но одинаковым последним IP → один бакет, 11-й → 429 (ротацию бакетов через XFF-спуфинг не провернёшь).
- Найдено при тестах: SESSION_SECRET отсутствовал в .env (cookie подключения не ставился, warning в логе) — добавлен openssl rand -hex 32. Для prod это обязательная переменная (README-DEPLOY/.env.example).
- Требования к конфигу nginx (см. ответ пользователю): proxy_set_header Host $host (критично для origin-gate), X-Forwarded-For $proxy_add_x_forwarded_for, X-Forwarded-Proto $scheme (Secure-cookie), client_max_body_size 5m (дефолт nginx 1m режет легитимные PUT — приложение допускает 5 MiB); WebSocket не нужен; /api/ не кэшировать (app ставит no-store, proxy_cache по умолчанию выключен).

Stage Summary:
- Приложение полностью готово к проксированию через nginx: проверено кодом и живыми тестами (origin-gate, Secure-cookie, XFF-ключинг рейт-лимита). Достаточно 4 стандартных proxy_set_header + client_max_body_size 5m. Пресейл-паттерн уже доказан живьём: песочница работает за Caddy :81 с той же схемой заголовков. SESSION_SECRET добавлен в dev .env.
---
Task ID: 46
Agent: main (Z.ai)
Task: «А где 0.26? Проверь tmp папку» — верификация архивов релиза 0.26.0

Work Log:
- Разведка: /home/z/my-project/download содержит полный релизный набор 0.26.0 (deploy-0.26.0.zip 752 931 байт, github-0.26.0.zip 878 325 байт, SHA256SUMS.txt, kladovaya-sbom.json, все от 24 окт 18:52-53 — время релизного ритуала #43).
- /tmp-папка: обнаружен /tmp/my-project — ПОЛНОЕ зеркало проекта (механизм синхронизации песочницы, .initial_snapshot.json обновляется при изменениях). Его download/ идентичен списком, архивы 0.26 есть и там.
- Верификация: sha256sum -c OK для обоих архивов; хеши зеркала /tmp/my-project/download ПОБАЙТОВО совпадают с релизными (deploy 8e60cfaa…, github 6368d444… — те же, что в worklog #43); VERSION внутри обоих архивов = 0.26.0+build.75.

Stage Summary:
- Ничего не потеряно: релиз 0.26.0+build.75 лежит в download/ проекта и идентичным экземпляром в зеркале /tmp/my-project (это механизм песочницы, не резервная копия — источником истины остаётся /home/z/my-project). Все хеши сходятся с релизной записью.
---
Task ID: 47
Agent: main (Z.ai)
Task: Итерация #46 — полный security-аудит (SAST/DAST/OWASP ZAP/PAT) + релиз 0.26.1 «с секретом»

Work Log:
- Триггер: «Проведи sast/dast/owasp zap/payloadallthethings. Потом пересобирай с секретом».
- Инструментарий: ZAP 2.16.0 скачан с GitHub (235 МБ, /tmp/ZAP_2.16.0, java 21 — zap.sh в комплекте, запуск java -jar); PAT-корпус восстановлен из master-архива в security/ (66 разделов, gitignored — как в #34); semgrep/gitleaks в окружении нет — линейка собственных сканеров продолжена (sast-46/dast-46 от #34).
- SAST-46 (scripts/sast-46.mjs): наследие #34 + NEW: A02 Cryptographic Failures (5 контролей cookie AES-256-GCM), XFF-граница одного прокси (4), A05 nginx-профиль (2), gitleaks по env-файлам (4), PAT-инвентарь. Прогон 1: 5 сломанных контейлей — 4 ложных сканера (SSRF→«Server Side Request Forgery», gitignore .env* шаблон, allowlist-сборка вместо exclude) + 1 РЕАЛЬНАЯ: src/app/api/route.ts — мёртвый «Hello, world!» без no-store. Прогон 2 после фиксов: 67 контролей, 0 сломано, 12 находок (0 C/H/M — все LOW/INFO, диспозиции наследия).
- ИНЦИДЕНТ (крупный): прод-сборка валилась на TS-ошибках в custom-data-tab.tsx (несуществующие i18n-ключи). Разбор: авто-коммиты песочницы после сбоев окружения вмержили ~2970 строк ЗОМБИ-файлов из старого снапшота: api/route.ts (воскрешён после удаления #31 — потому SAST и поймал), custom-data-tab.tsx (орфан со старыми ключами/хуками), connection-view.tsx (старая версия), 25 shadcn/ui-компонентов. src/ и tests/ восстановлены побайтово из релизного коммита 7df60d1 (git checkout + git rm зомби по списку diff). Проверка: git diff --stat 7df60d1 -- src/ tests/ → пусто.
- DAST-46 (scripts/dast-46.mjs): наследие #34 (129) + NEW: PAT-CORPUS-RUN (живой прогон Intruder-списков из security/: dotdotpwn + exotic-encoding traversal ×24 против BFF; JHADDIX + polyglots XSS ×25 против рефлексии), COOKIE-TAMPER (перевёрнутый символ/мусор/пустой blob → fail-secure env-фолбэк без 500), XFF-BOUNDARY (спуф-префиксы → один бакет → 429; host-match за TLS; direct-бакет). Прогоны: dev :3000 — 188 тестов 0 FAIL; прод standalone :3001 (PORT=3001 node .next/standalone/server.js) — 188 тестов 0 FAIL. Ловушка: undici fetch дропает Host (forbidden header) — XFF-BOUNDARY-2/3 переведены на raw node:http; sed-правка «»→" ломала унаследованные строки — починено точечно.
- ZAP 2.16.0 (scripts/zap-46.sh): quick-scan (spider+passive+active) по ОБЕИМ целям. Итог: 0 High/Critical на обеих; прод: 2 Medium 10055-CSP (img-src wildcard https: и style-src unsafe-inline — обе с обоснованными диспозициями в zap-report.md), 1 Low 10037 (известный), 3 Info (10027/10109/10104 — шум); dev: +unsafe-eval/inline (HMR) и 10096. zap-rules.tsv дополнен двумя строками 10055 WARN. Сверка: эмулированные правила #34 дают те же вердикты, что настоящий ZAP.
- Ворота 0.26.1: tsc 0; eslint 0 err / 9 известных; vitest 554/554 (53 файла); npm audit --omit=dev 0; prod build ✓; лимит 500 строк — messages = словари локализации (искл. по 1.11), src чист.
- Ритуал: VERSION 0.26.1; CHANGELOG (аудит + зомби-чистка + nginx-доки); код-коммит 9402367 (№82) → build-release.sh 0.26.1 → штамп 0.26.1+build.82 → SBOM 717 (зависимости не менялись) → релиз-коммит 8fbb4a9.
- Верификация: sha256 OK ×2; unzip -t OK; VERSION внутри = 0.26.1+build.82; nginx-профиль в deploy README (4 строки); zap-rules 10055 ×2 в github; зомби-файлов нет; .env нет (только .env.example); 282/351 файлов (состав как у 0.26.0).
- Секрет (запрос «с секретом»): SAST-46 закрыл гигиену SESSION_SECRET — .env покр^it gitignore-шаблоном, .env.example только плейсхолдеры, deploy.sh генерирует openssl rand -hex 32 на цели, allowlist-сборка физически не включает .env, локальный секрет 64 hex символа (гейт ≥32); «секрет в поставку НЕ вшивается» — это правильно, отчёт фиксирует конвейер.
- Прод :3001 погашен после аудита; dev :3000 жив (PID в .zscripts/dev.pid).

Stage Summary:
- Релиз 0.26.1+build.82: download/deploy-0.26.1.zip (79bc595e…), download/github-0.26.1.zip (939c0c22…), SHA256SUMS.txt, kladovaya-sbom.json (717).
- Аудит #46: настоящий ZAP 2.16.0 (0 High/Critical ×2 цели) + SAST-46 (67 контролей/0 сломано) + DAST-46 (188×2/0 FAIL) + PAT-корпус живьём (66 разделов). Отчёты: docs/project/security-qa-46/{sast-report, dast-report-dev, dast-report-prod, zap-report}.md + сырые ZAP JSON.
- Критический побочный результат: выявлена и вычищена порча репозитория после сбоев песочницы (зомби-файлы из старого снапшота в HEAD) — src/tests побайтово = релиз 0.26.0; ворота подтверждены на чистом дереве.

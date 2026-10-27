# Архитектура

## Обзор

Одностраничное PWA-приложение (app shell) на Next.js 16 (App Router, server-mode, standalone-output) с BFF-прокси к REST API Grocy. Единственная видимая точка входа — маршрут `/`; вьюхи переключаются на клиенте через query-params (`/?view=...&id=...`) с поддержкой back/forward.

```
Браузер (PWA, sw.js)
   │  fetch('/api/grocy/...')          — same-origin, cookie SameSite=Strict
   ▼
Next.js Route Handler (BFF)  /api/grocy/[...path]
   │  разрешение конфига: cookie (AES-256-GCM) → env (GROCY_BASE_URL/GROCY_API_KEY)
   │  валидация: схема URL, методы GET/POST/PUT/DELETE, таймаут, лимит размера
   ▼
Grocy REST API (4.7.x) — заголовок GROCY-API-KEY (опционален в demo-режиме)
```

## Слои кода

| Слой | Путь | Ответственность |
|------|------|-----------------|
| BFF | `src/app/api/grocy/[...path]/route.ts` | Проксирование, разрешение конфига, анти-SSRF-валидация, нормализация ошибок |
| Конфиг подключения | `src/lib/grocy/config.ts` | env/cookie, шифрование AES-256-GCM, SECRET из env |
| Клиент API | `src/lib/grocy/endpoints/*` | 87 типизированных операций над `/api/grocy/*`, zod-схемы (`src/lib/grocy/schemas/*`) |
| Серверное состояние | TanStack Query v5 | Кэш, инвалидация; фабрика дефолтов `src/lib/query-client.ts` (мутации `networkMode: "offlineFirst"` — обязаны доходить до mutationFn при офлайне, решает очередь) |
| App shell | `src/components/app-shell/*` | Сворачиваемый сайдбар (256px ↔ rail 56px, localStorage), таббар+шестерёнка настроек на мобайле, шапка, переключатель вьюх |
| Вьюхи-модули | `src/modules/*` | stock, shopping, recipes, scanner, master-data, settings (вкл. секцию подключения), offline — вертикальные срезы |
| Акцентные палитры | `src/lib/accent.ts`, `globals.css`, `use-accent-switch` | 7 пресетов через `[data-accent]` на `<html>`; cookie `kladovaya-accent` читается в SSR (без FOUC); семантика success/warning/destructive не зависит от акцента |
| Офлайн-очередь | `src/modules/offline/*` | IndexedDB-очередь мутаций, FIFO-синхронизация, оптимистичные патчи кэша, контроллер автосинхронизации |
| i18n | `src/i18n/*` | next-intl, словари ru/en, локаль в cookie |
| PWA | `public/sw.js`, `public/manifest.webmanifest` | Precache оболочки, network-first для GET /api/grocy с офлайн-фолбэком в кэш |
| CSP-nonce | `src/proxy.ts` | Per-request CSP `nonce + strict-dynamic` для script-src (без unsafe-inline в prod); middleware→proxy — конвенция Next 16 (#48) |

## Свои данные Grocy (0.4.0 → 0.7.0)

Слой `src/lib/grocy/endpoints/custom.ts` + `src/modules/master-data/use-custom-data.ts`:

- **Userfields** (поля): определения `/objects/userfields`; значения встроены в
  `/objects/products` (только там — вложенные продукты их не несут) и НЕ
  встроены в `/objects/userobjects` — для своих сущностей значения читаются
  построчно через `/userfields/userentity-{name}/{objectId}` (проверено вживую).
- **Userentities / userobjects** (свои сущности): generic `/objects/*` ядро;
  имя сущности строк — `userobjects` (не `userentity_rows` — демо отдавал 400).
- Запись userobject сохраняется двумя шагами: POST/PUT объекта, затем PUT
  значений полей — не атомарно, ошибки показываются в диалоге.
- Управление списками-«покупками» (создание/переименование/удаление) —
  онлайн-без-очереди, как остальные мастер-данные (метаданные, а не поток
  данных); позиции списков по-прежнему идут через офлайн-шов.
- **Нативные типы (0.7.0)**: полный паритет с Grocy 4.7.1 — 14 типов из
  UserfieldsService; списковые — `preset-list`/`preset-checklist`
  (конфиг: значение на строку, сплит `/\r\n|\r|\n/`; значение чеклиста —
  строка через запятую), «dropdown-list» — легаси-совместимость на рендер,
  редактор его больше не предлагает. Форматы значений: file/image —
  `b64(storedName)_b64(displayName)` + raw-PUT в `/files/userfiles`
  (отдача через BFF по самому значению), link-with-title — JSON
  `{title, link}`.
- **Инлайн-добавление значений (0.7.0)**: `addUserfieldListValue` —
  fresh GET определения (не потерять чужие правки конфига), дедуп без
  регистра, PUT только `config` (мерж неуказанных колонок проверен вживую);
  UI — пункт «Добавить значение…» в селекте / чип «＋» у чеклиста,
  строка ввода с Enter/Escape, новое значение сразу выбирается в форме.

## Рецепты и план питания (0.5.0)

Слой `src/lib/grocy/endpoints/recipes.ts` + `src/modules/recipes/*`:

- **Вьюха** — вкладки «Рецепты»/«План питания»; карточка рецепта — отдельная
  вьюха `?view=recipe&id=N` (паттерн product-detail).
- **Каталог**: `/objects/recipes` фильтруется по `type === "normal"` (внутренние
  mealplan-рецепты Grocy с отрицательными id отбрасываются), статус наличия —
  серверный `/recipes/fulfillment`; сортировка: выполненные → меньше
  недостающих → выше due_score (готовка «спасает» истекающее) → имя.
- **Наличие по ингредиентам** — клиентский расчёт `recipes-logic.ts`
  (зеркалит SQL-представление `recipes_pos_resolved`: масштабирование по
  desired_servings, конверсии единиц, вкусовые позиции, missing-семантика).
- **«Приготовить»** — через офлайн-шов: op `recipe.consume` (исполнитель
  сначала PUT desired_servings, затем POST consume); подтверждение со
  списком списываемого (min(остаток, нужно) — семантика Grocy).
- **«Недостающее — в покупки»** — клиентский расчёт минус уже-в-списке,
  далее поэлементно через офлайн-шов `shopping.add` в ВЫБРАННЫЙ список
  (Grocy-эндпоинт add-not-fulfilled пишет только в дефолтный список 1 —
  см. gotchas №15; слияние с существующими строками — как у executor'а).
- **CRUD рецептов/позиций и план питания** — онлайн-без-очереди
  (метаданные, паттерн справочников); grid неделя × приём пищи,
  done-переключение записей.
- **Картинки** — `/api/files/{group}/{base64(name)}?force_serve_as=picture`
  (хелпер `grocyPictureUrl`, productpictures/recipepictures).

## Бытовой блок (0.6.0)

Слои `src/lib/grocy/endpoints/chores.ts` / `tasks.ts` / `batteries.ts`
(equipment — в `objects.ts`) + `src/lib/grocy/schemas/household.ts` +
`src/modules/household/*`:

- **Вьюха** — вкладки Дела/Задачи/Батарейки/Оборудование (`?view=household`),
  единый паттерн «срочность-вперёд + действие в строке + журнал в деталях».
- **Два формата данных** (gotchas №19): редактируемая строка
  `/objects/{chores,batteries,tasks}` и серверный расчёт расписания
  `/chores`, `/batteries` (chores_current/batteries_current). UI-обзор читает
  current, формы — object-строки. `GET /tasks` скрывает выполненные — читаем
  `/objects/tasks` (№20).
- **Действия расписания — офлайн-шов**: ops `chore.execute`,
  `battery.charge`, `task.complete`, `task.undo` (+ оптимистичные патчи:
  last_tracked_time, временная строка журнала с отрицательным id, done-флаг).
  Undo выполнений/зарядок — только онлайн: нужен серверный id записи журнала
  (POST `/chores/executions/{id}/undo`, `/batteries/charge-cycles/{id}/undo`).
- **Журналы** — `/objects/chores_log` и `/objects/battery_charge_cycles`
  с фильтром `query[]=…` и `order=…:desc` (синтаксис №21), монтируются
  только при открытом диалоге. Детали — `GET /chores/{id}`,
  `GET /batteries/{id}` (tracked_count, средний интервал, циклы).
- **Справочный CRUD** (дела, задачи, категории, батарейки, оборудование) —
  онлайн-без-очереди, паттерн справочников; assignment-логика
  мультипользовательских хозяйств — вне объёма (plans/005).
- **Мануалы оборудования** — `/api/grocy/files/equipmentmanuals/{base64(имя)}`
  через BFF-прокси (хелпер `grocyFileUrl`, без force_serve_as: PDF
  открывается инлайн).

## Календарь, свои поля быта, картинки (0.8.0)

`src/modules/calendar/*` + расширения household/master-data:

- **Календарь** — пятая вкладка «Дома»; чистая логика
  `calendar-logic.ts` (зеркало `CalendarService::GetEvents`, gotchas №30:
  5 источников, sentinel 2999 и shadow-рецепты отбрасываются) и вьюха
  `calendar-view.tsx` (месячная сетка md+ / агенда mobile, день-диалог,
  чипы-фильтры со счётчиками месяца, iCal-экспорт и sharing-link —
  онлайн-only с тостом). Данные — СУЩЕСТВУЮЩИЕ запросы (stock, tasks,
  chores+objects, batteries, meal plan, recipes) — отдельного
  /calendar-эндпоинта в API нет, агрегация клиентская.
- **Навигация из событий** — view-router расширена `?tab=` (deep-link
  плана питания); фокус-диалоги дел/батареек — производное состояние
  `detail ?? focusRow` (без effect-setState), закрытие сбрасывает фокус
  колбэком родителя.
- **Свои поля быта** — `UserfieldSection`/`UserfieldControl` переиспользованы
  из master-data; хук `useEntityUserfieldValues` (бэка-филл при позднем
  прибытии определений — фикс тихого затирания значений, gotchas №32);
  сохранение — `PUT /userfields/{chores,tasks,batteries,equipment}/{id}`
  после записи строки (как у товаров). Read-only показ — `UserfieldFacts`
  (батарейки: значения только из `/objects/batteries`, №31).
- **Картинки** — `src/lib/grocy/pictures.ts` (имя
  `RandomString()+CleanFileName`, семантика productform.js, №31) +
  `PictureField` в обеих формах (товар, рецепт): превью, выбор файла —
  ничего не грузится до сохранения строки; после — `putFile` и удаление
  старого файла (ошибки удаления проглатываются). Сид загружает
  детерминированные имена через DELETE+PUT (замена идемпотентна).

## Хвосты бытового блока: назначения, перенос, объединение (0.9.0)

Расширение `src/modules/household/*` + `endpoints/chores.ts` (план 009 —
паритет со штатным UI до критерия «полное покрытие API»):

- **Назначения** — форма дела: `ASSIGNMENT_TYPES` (4 константы
  ChoresService) + чипы-участники (валидация «хотя бы один»);
  `choreFormToBody` всегда пишет `assignment_type` (строкой, как штатный
  serializeJSON) и `assignment_config` (id через запятую, null без
  ротации). `useSaveChore` после записи строки зовёт точечный
  `POST /chores/executions/calculate-next-assignments {chore_id}` —
  best-effort (try/catch: строка уже сохранена, ошибка пересчёта не
  должна выглядеть проваленным сейвом). Отметка выполнения пересчёт НЕ
  дублирует — TrackChore пересчитывает на сервере (gotchas №34а).
- **Перенос** — `rescheduleToBody` (ровно две колонки: generic PUT
  мержит прочее) + `rescheduleDateToValue` (date-only при
  track_date_only); диалог в карточке дела, преффилл
  rescheduled_date → next_execution; сброс — те же PUT null,null.
  Отображение: факт «Перенесено на …» + бейдж `RescheduledBadge`
  (is_rescheduled из view /chores; дата-только показывается как
  «…23:59:59» — семантика SQL-вью, №34б).
- **Объединение** — `useMergeChores` → `POST /chores/{keep}/merge/{remove}`
  (транзакция: журнал переезжает, поглощаемое удаляется; отката нет —
  поэтому Alert-предупреждение и destructive-подтверждение, №34в).
- **printlabel** (chores/batteries) — клиентский эндпоинт существует,
  UI не экспонирует: работает только при настроенном webhook
  labelprinter (железо) — задокументированное исключение в одном
  ряду с print-queue (plans/006), №34г.

## Ключевые решения

- **BFF вместо прямых вызовов**: API-ключ не попадает в JS-контекст (OWASP A04), нет зависимости от CORS целевого инстанса, единая точка валидации и логирования.
- **Single-route app shell**: совместимо с ограничением превью-гейтвея песочницы и классическая PWA-архитектура; диплинки через query-params.
- **Без собственной БД**: состояние подключения — зашифрованная cookie; всё остальное — серверное состояние Grocy через TanStack Query. Prisma из каркаса не используется.
- **Модульность**: новый модуль = новая папка `src/modules/<name>` + пункт навигации; ядро (shell, BFF, клиент) не меняется.
- **Справочники — онлайн-мутации без очереди** (0.3.0): создание товара — составная операция (product + barcode + conversion), офлайн-очередь не даёт атомарности между шагами; справочные правки редки, ошибки показываются тостами.

## Потоки данных

1. **Чтение**: компонент → useQuery(grocyQueryKeys...) → клиент API → fetch /api/grocy/* (GET) → BFF → Grocy → zod-парсинг → кэш Query → SW дополнительно кладёт GET-ответ в Cache Storage (офлайн-фолбэк).
2. **Мутация (единый шов `useQueuedMutationRun`)**: форма (RHForm+zod) → мутация → если онлайн: прямой вызов через BFF, при сетевой ошибке — деградация в очередь; если офлайн: операция сразу кладётся в IndexedDB-очередь с оптимистичным патчем кэша. Возврат сети → `QueueSyncController` синхронизирует FIFO, строки списка покупок переразрешаются свежим GET (строка, созданная офлайн, получает серверный id только в момент синка; отсутствующая строка = операция устарела = успех).
3. **Подключение** (секция в Настройках с 0.3.0) → POST /api/connection → BFF проверяет живость (GET system/info + /stock) → успешный конфиг шифруется в httpOnly-cookie.
4. **Акцент**: cookie `kladovaya-accent` → SSR ставит `<html data-accent="…">` → CSS-палитры в `globals.css`; смена = запись cookie + `router.refresh()` (тот же механизм, что у локали).

### Офлайн-модель (уровень «шелл + кэш + очередь мутаций»)

- Чтения офлайн: SW отдаёт последний GET-ответ из Cache Storage (`x-pantrify-offline: 1`).
- Мутации офлайн: очередь IndexedDB `pantrify-offline/mutation-queue`, zod-граница на строках (битые строки — в дисципку), автосинх при событии `online` и на старте.
- Конкуренция: серверные отклонения не удаляют строку (attempts/lastError растут, показываются в настройках), сетевые ошибки останавливают проход синка.
- Тупиковый контроль (регрессия итерации #2, тест `offline-mutation.test.tsx`): мутации обязаны выполняться при `navigator.onLine === false` — `networkMode: "offlineFirst"`; запрос очереди читает IndexedDB и работает всегда (`networkMode: "always"`), иначе бейдж «N операций отложено» не появляется.

## Обработка ошибок

- BFF нормализует ошибки Grocy/сети в JSON `{ error: { code, message } }` без стека и внутренностей (A10).
- Клиент API различает: сеть недоступна (offline-подсказка), 401 (проблема ключа → экран подключения), 422/400 (ошибка валидации → форма), 5xx (общая).
- Error boundary на уровне вьюх; скелетоны при загрузке; пустые состояния — одна ясная строка (RULES.md 6.5).

## Оболочка 2.0: профиль, календарь, свои активы (0.10.0)

- **Модуль user** (`src/modules/user/`): `useCurrentUser` (GET /user, демо-массив нормализуется, включение по connection), `UserAvatar` (BFF-картинка userpictures → инициалы → Person-заглушка; onError-фолбэк), `UserMenuButton` (Radix dropdown: тема-радио через next-themes + «Настройки»; SSR-safe mounted через useSyncExternalStore), `useSaveAvatar` (строка → файл → уборка старого; №35а).
- **Роутер**: view `calendar`/`assets`; параметр `entity` (слаг userentity); `tab` расширен вкладками бытового блока (chores/tasks/batteries/equipment). HouseholdView ремоунтится ключом при смене deep-link (фокус-состояния не протухают).
- **Календарь** — самостоятельный экран (`modules/calendar`): клик по дню (десктоп-ячейка/число, мобайл-компакт-сетка) → карточка дня (DayCard: расписание + быстрое создание задачи с due_date дня через useSaveTask). Мобайл перешёл с агенды на компакт-сетку с точками.
- **Модуль assets** (`src/modules/assets/`): asset-view (список + поиск + чипы полей + «⋯»-меню раздела), страница записи с богатыми значениями (AssetValue: ссылки/чеклисты/файлы/картинки), диалоги раздела/поля/записи (переехали из master-data), asset-icons (маппинг Font Awesome → lucide, 44 имени + generic). Таб «Своё» в справочниках упразднён.
- **Навигация**: сайдбар (юзер-блок сверху, календарь, группа «Своё» с userentities по show_in_sidebar_menu, логотип внизу), мобайл — «Ещё» bottom sheet (Dialog с bottom-позиционированием). Настройки — только из меню аккаунта. dropdown-menu ui-компонент (Radix) добавлен.
- **BFF/контракт**: `updateUserPicture` (полный набор полей из GET /user — EditUser затирает всё, №35а), PictureGroup += userpictures, grocyAvatarUrl. Сид 0.10.0 ставит иконку fa-box сущности «Домашний инвентарь».

## UX простого пользователя: права, режимы списков, настройки Grocy (0.11.0)

- **Права** (`lib/grocy/permissions.ts` + `modules/user/use-permissions.ts`): PERMISSION_NAMES (30), resolvePermissionNames — «родитель ⇒ потомки» (зеркало user_permissions_resolved, №36), assignedPermissionIds. usePermissions: GET /objects/permission_hierarchy + GET /users/{myId}/permissions (обе retry:false), состояние ready/unknown; `can(name)` — fail-open при unknown (не-админский ключ не читает свой скоп; сервер проверяет записи сам). Гейты: NAV_ITEMS/TAB_ITEMS/MoreSheet (модули + MASTER_DATA_EDIT для «Своё»/Справочников), вкладки HouseholdView, действия склада (покупка/расход/инвентаризация/перенос/вскрытие/undo + быстрые ±), покупок (добавить/отметить/удалить/очистить/«недостающее»), рецептов (создать/править/удалить/готовить/«недостающее»/порции), быта (отметить дело/зарядить/завершить/верратить/CRUD/быстрая задача), активов (создание раздела/поля/записи, правка, удаление), профиль (USERS_EDIT_SELF — просмотр без права).
- **Кит списков** (`components/list/`): list-prefs (useListPrefs — localStorage per-list `kladovaya-list-{key}` через useSyncExternalStore + событие; ListDisplayMenu — радио Вид/Строк на странице; ListPagination; usePagedItems — клемп+сброс при смене resetKey/размера, без эффектов) и list-views (ListView: таблица по ListColumn[] (hiddenOnMobile), карточки, компактные строки — <li> с общими классами). 8 списков: stock (дефолт table), chores/tasks/batteries/equipment/recipes/assets/journal (дефолт cards). Журнал: без slice(0,200).
- **Календарь**: viewMode (month/week/day/list) + anchor-дата (шаг навигации по виду, «Сегодня»); weekDays (ISO-понедельник); вид «День» — инлайн-агенда + DayTaskForm (общая с DayCard); «Список» — секции-дни месяца. Цвета: DEFAULT_SOURCE_COLOR (дефолты Grocy) + settingString(calendar_color_*) → inline-style точки/левой рамки пилюли и чипов-фильтров.
- **Настройки** (`modules/settings/`): Tabs (7 вкладок); useUserSettings (GET /user/settings) + useSaveUserSetting (PUT /user/settings/{key} {value}, инвалидация, тост) + коэрсеры settingNumber/Boolean/String ("1"/"0"); контролы NumberSetting (коммит по blur/Enter, клемп), SwitchSetting, ColorSetting (input[type=color]), ShoppingListSetting (выбор списка автодобавления). useDecimalPlaces — знаки после запятой для formatAmount/formatPrice склада. Профиль-вкладка: карточка с аватаром (редактирование только с USERS_EDIT_SELF).
- **Иконки и имена**: icon-picker (36 канонических fa-имён → lucide, ICON_LABELS i18n; хранит `fa-solid fa-{name}`), lib/slug (slugify транслит, autoSlug с fallback `razdel-`/`pole-` + base36-суффикс). Формы раздела/поля: только Название/Значок/Описание/флаги; name генерируется на сейве.
- **Оболочка**: UserMenuButton — триггер-аватар в хедере (compact; align=end; меню: имя, тема-радио, Журнал, Настройки); сайдбар — BrandMark+name/tagline сверху, toggle внизу, rail px-1 + overflow-x-hidden; мобильный хедер — BrandMark слева + аватар справа.

## Дашборд и массовые списки (0.12.0)

- **Дашборд** (`src/modules/dashboard/dashboard-view.tsx`): реестр из 16 виджетов (13×1×1 + 3×2×1), данные — существующие кэшируемые запросы (stock/volatile/shopping/chores/tasks/batteries/equipment/recipes/fulfillment/meal_plan/products), права режут группы виджетов теми же гейтами, что и навигация. Видимость — localStorage `kladovaya-dashboard` (`useSyncExternalStore`, паттерн list-prefs). Глубокие ссылки: `?status=` для склада (`parseStockStatus` в view-router) — StockOverview ремоунтится по ключу статуса и принимает `initialStatus`.
- **Кит выбора** (`src/components/list/list-selection.tsx`): `useListSelection` хранит ключи строк (не индексы) — выделение независимо от пагинации и режима; сброс при смене фильтров (adjust-during-render по resetKey). `ListView.selectionAdapter` добавляет чек-боксы во все три режима отображения. Массовые операции вызывают СУЩЕСТВУЮЩИЕ мутации построчно (офлайн-шов семантики не меняет: очередь обрабатывает их как отдельные операции).
- **Покупки — единый флоу добавления**: `InlineAddProduct` показывает продукты-подсказки + два действия («заметка», «создать продукт»); `ProductFormDialog` получил `defaultName`/`onSaved(productId)` — после создания продукт цепочкой добавляется в список (qu_id опускается — Grocy берёт единицу покупки по умолчанию). Мульти-диалог удалён (решение человека: «оставить что-то одно»).
- **Настройки**: карточка «Как сохраняются настройки» документирует три слоя персистентности (localStorage устройства / user_settings Grocy / зашифрованная cookie подключения).

## Дашборд v2, справочники определений, инструкции оборудования (0.13.0)

- **Дашборд** (`modules/dashboard/`): `dashboard-logic.ts` — чистые агрегации (weeklyExpenses по ISO-неделям из /stock/log с transaction_type=purchase; dueTimeline из /stock по best_before_date; stockValueByGroups), покрыты юнит-тестами; `dashboard-charts.tsx` — CSS-бары; `dashboard-settings.tsx` — реестр WIDGETS (id/size/group), SECTION_ORDER, prefs (localStorage), модалка; `dashboard-view.tsx` — сборка. Секционная сетка кратна колонкам — дыр нет (см. design §16).
- **Чипы-фильтры** (`components/list/status-chips.tsx`): единый StatusChips; вкладки быта и склад отдают ему счётчики из уже загруженных данных; задачи получили статусный фильтр (overdue/today поверх открытых).
- **Склад — инлайн-создание**: поиск → «Создать продукт «имя»» → ProductFormDialog(defaultName) → onSaved(productId) → useStockProduct → PurchaseDialog (цепочка «товар сразу в таблице»).
- **Оборудование — инструкции**: EquipmentFormValues.manual ({replace|remove} + oldManualFileName); порядок Grocy: строка с instruction_manual_file_name → DELETE старого файла (свайп ошибок) → PUT байтов в equipmentmanuals (b64-имя). Проверено вживую (200 application/pdf).
- **Справочники**: вкладки «Свои разделы»/«Свои поля»; UserfieldDialog переведён на entityKey: string (работает и для стандартных сущностей products/chores/…, и для userentity-*); экран активов очищен от редактирования определений (записи + быстрая правка раздела).
- **Валюта**: строка в Настройках→Подключение из GET /system/config (CURRENCY инстанса); форматирование цен уже использует её во всём UI.

## Конвейер данных XLSX/CSV и фильтры столбцов склада (0.24.0)

- **CSV-ридер** (`src/lib/csv-reader.ts`, 0 зависимостей): `readCsv(file) → XlsxReadResult` — та же структура, что у `readXlsx`, поэтому импорт товаров один конвейер на оба формата. Декодирование: UTF-8 (BOM учитывается) с фатальной проверкой → откат на Windows-1251 (типовой экспорт русского Excel). Разделитель — автоопределение по первой физической строке вне кавычек (`;`/`,`/таб, дефолт `,`). Парсер — автомат состояний RFC 4180: кавычки с вложенными разделителями/переводами строк, `""` → `"`; CR/LF/CRLF — концы строк, хвостовой перевод строки не создаёт пустую строку.
- **Склад — колоночные фильтры**: `useColumnFilters` подключён к собственной таблице склада (дескрипторы `filterText` для Продукт/Срок/Место); строка фильтров — вторая строка в `TableHeader` (как у ListView). resetKey выделения и пагинации включает значения фильтров; массовые действия (экспорт/«В покупки») работают по отфильтрованному списку.
- **Экспорт XLSX**: `BulkActionBar.onExport` добавлен в батарейки/оборудование/рецепты; сборка листов — `downloadXlsx` из `src/lib/xlsx.ts` (writer итерации #23, без изменений). Живая проверка: три скачивания валидны `zipfile`, ячейки совпадают с экраном.

## История цен, merge/copy товаров и экспорт журнала (0.25.0)

- **История цен**: `usePriceHistory(productId)` (ключ `grocyKeys.priceHistory`) → секция в `product-detail.tsx` — таблица Дата/Цена/Магазин, сортировка по дате убыванием, секция не рендерится при пустой истории. Схема `priceHistoryEntrySchema` отражает живой API: `shopping_location: storeSchema | null` (вложенный объект, гоча №39) — имя магазина берётся из объекта без запроса /objects/stores.
- **Merge/copy товаров** (`src/modules/master-data/product-actions.tsx`): оба POST-эндпоинта из StockApiController гейтятся правом STOCK_EDIT (гоча №36). `useCopyProduct` — POST copy (`z.coerce.number()`: живой id строкой, гоча №40) → GET созданной строки → форма открывается для переименования (сервер называет копию «Copy of …»). `ProductMergeDialog` — радио-список кандидатов с поиском; `useMergeProduct` — POST /stock/products/{keep}/merge/{remove} с инвалидацией всего `["grocy"]` (перенос остатков/журнала/штрихкодов).
- **Экспорт журнала**: `useListSelection` в `transactions-view.tsx` (resetKey = поиск|тип|колоночные фильтры) + `BulkActionBar` с `onExport` (XLSX) и `onExportCsv` (CSV). `src/lib/csv.ts` — `buildCsv`/`downloadCsv`: экранирование RFC 4180 (кавычки при разделителе/кавычке/переводе строки, `""`), CRLF, UTF-8 BOM, даты — ISO; принимает XlsxCell-строки, один набор строк кормит оба формата.
- **resetKey выделения**: `useListSelection` перенесён ниже `useColumnFilters` в делах/батарейках/оборудовании/активах — ключ включает значения колоночных фильтров; у активов дополнительно текущий раздел (id записи — per-entity, протечка в соседний раздел исключена) и статус-чипы.

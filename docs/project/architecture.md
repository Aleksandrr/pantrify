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
| Серверное состояние | TanStack Query v5 | Кэш, инвалидация, офлайн-кэш SW повторно использует GET-ответы |
| App shell | `src/components/app-shell/*` | Навигация (сайдбар ≥lg / таббар <md), шапка, переключатель вьюх |
| Вьюхи-модули | `src/modules/*` | stock, scanner, connection, settings — вертикальные срезы |
| i18n | `src/i18n/*` | next-intl, словари ru/en, локаль в cookie |
| PWA | `public/sw.js`, `public/manifest.webmanifest` | Precache оболочки, network-first для GET /api/grocy с офлайн-фолбэком в кэш |

## Ключевые решения

- **BFF вместо прямых вызовов**: API-ключ не попадает в JS-контекст (OWASP A04), нет зависимости от CORS целевого инстанса, единая точка валидации и логирования.
- **Single-route app shell**: совместимо с ограничением превью-гейтвея песочницы и классическая PWA-архитектура; диплинки через query-params.
- **Без собственной БД**: состояние подключения — зашифрованная cookie; всё остальное — серверное состояние Grocy через TanStack Query. Prisma из каркаса не используется.
- **Модульность**: новый модуль = новая папка `src/modules/<name>` + пункт навигации; ядро (shell, BFF, клиент) не меняется.

## Потоки данных

1. **Чтение**: компонент → useQuery(grocyQueryKeys...) → клиент API → fetch /api/grocy/* (GET) → BFF → Grocy → zod-парсинг → кэш Query → SW дополнительно кладёт GET-ответ в Cache Storage (офлайн-фолбэк).
2. **Мутация**: форма (RHForm+zod) → useMutation → POST/PUT/DELETE через BFF → invalidateQueries → SW НЕ кэширует мутации.
3. **Подключение**: экран подключения → POST /api/connection → BFF проверяет живость (GET system/info + /stock) → успешный конфиг шифруется в httpOnly-cookie.

## Обработка ошибок

- BFF нормализует ошибки Grocy/сети в JSON `{ error: { code, message } }` без стека и внутренностей (A10).
- Клиент API различает: сеть недоступна (offline-подсказка), 401 (проблема ключа → экран подключения), 422/400 (ошибка валидации → форма), 5xx (общая).
- Error boundary на уровне вьюх; скелетоны при загрузке; пустые состояния — одна ясная строка (RULES.md 6.5).

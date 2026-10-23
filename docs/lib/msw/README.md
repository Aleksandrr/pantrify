# msw — кэш знаний (RULES.md 5.2)

- **Зачем в проекте:** перехват HTTP-запросов в юнит/интеграционных тестах (vitest + happy-dom) — эмуляция Grocy-BFF без реальной сети.
- **Версия:** msw 2.x (см. package.json; node-интерсептор `msw/node`).
- **Дата актуализации:** 2026-10-23 (итерация #30 — при написании tests/integration/bff-proxy.test.ts).
- **Первоисточники:** https://mswjs.io/docs/api/setup-server ; https://mswjs.io/docs/faq#jsdom-happy-dom

## Используемое API (кратко)

- `setupServer()` из `msw/node` — один общий инстанс в `tests/msw-server.ts`, `server.listen({ onUnhandledFrame: "bypass" })` в `tests/setup.ts`.
- `server.use(http.get/post(url, handler))` — регистрация per-test; `HttpResponse.json(...)` — ответы.
- `server.resetHandlers()` в `afterEach`.

## Главные мины (см. gotchas.md)

1. **Перехватываются ТОЛЬКО same-origin запросы** (origin окна happy-dom, `environmentOptions.happydom.url` = `http://localhost:3000`). Кросс-доменный fetch (например, на `https://какой-то-хост.test`) уходит в РЕАЛЬНУЮ сеть молча (bypass) — тест падает с DNS-ошибкой или, хуже, ходит в живой сервер. Мокайте upstream через URL на origin окна.
2. `onUnhandledFrame: "bypass"` маскирует несматченные хендлеры — регистрируйте хендлер ДО вызова и проверяйте побочные флаги («forwarded = false»), если тестируете «запрос НЕ должен уйти».

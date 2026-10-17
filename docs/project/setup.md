# Окружение и запуск

## Требования

- Node.js ≥ 20, Bun ≥ 1.2 (менеджер и тест-раннер)
- Grocy 4.7.x, доступный по http(s) (для песочницы — demo.grocy.info)

## Переменные окружения (`.env`, в git не попадает)

```
GROCY_BASE_URL=https://demo.grocy.info   # дефолт подключения (переопределяется cookie из UI)
GROCY_API_KEY=                            # ключ API (пусто для demo-режима)
SESSION_SECRET=<openssl rand -hex 32>     # ключ шифрования cookie подключения
NEXT_PUBLIC_APP_VERSION=0.1.0
```

## Команды

```bash
bun install          # зависимости
bun run dev          # dev-сервер :3000
bun run lint         # ESLint
bunx tsc --noEmit    # типы
bunx vitest run      # юнит/интеграционные тесты
bunx vitest run               # юнит/интеграционные тесты (MSW)
node scripts/generate-icons.mjs  # перегенерация PWA-иконок (требует sharp: bun add -d sharp)
node scripts/gen-sbom.mjs     # CycloneDX SBOM
```

## Стенд

- Песочница: превью обслуживает `/`; Grocy — demo.grocy.info (demo-режим без авторизации, данные сбрасываются периодически).
- Локальный инстанс: укажите свой URL/ключ в env или через экран подключения в UI.

## Отладка

- Лог dev-сервера: `dev.log`.
- Ошибки BFF: см. консоль сервера — логируются метод/путь/статус/длительность.

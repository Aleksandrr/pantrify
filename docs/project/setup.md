# Окружение и запуск

## Требования

- Node.js ≥ 20, Bun ≥ 1.2 (менеджер и тест-раннер)
- Grocy 4.7.x, доступный по http(s) (для песочницы — demo.grocy.info)

## Переменные окружения (`.env`, в git не попадает)

```
GROCY_BASE_URL=https://demo.grocy.info   # дефолт подключения (переопределяется cookie из UI)
GROCY_API_KEY=                            # ключ API (пусто для demo-режима)
SESSION_SECRET=<openssl rand -hex 32>     # ключ шифрования cookie подключения
```

Версия приложения в `.env` не задаётся: `next.config.ts` читает `VERSION`
(единый источник правды, RULES.md 11.1) и инлайнит `NEXT_PUBLIC_APP_VERSION`
на этапе сборки — dev, prod и Docker-сборка получают одно значение.

## Команды

```bash
bun install          # зависимости
bun run dev          # dev-сервер :3000 (лог — dev.log)
bun run lint         # ESLint
bunx tsc --noEmit    # типы
bunx vitest run      # юнит/интеграционные тесты (MSW)
node scripts/generate-icons.mjs  # перегенерация PWA-иконок (требует sharp: bun add -d sharp)
node scripts/gen-sbom.mjs        # CycloneDX SBOM
node scripts/sast-34.mjs         # SAST-сканер ворот 2.2 (7.2): наследие #33 + публичный контур (SSRF-гвард, rate-limit, no-store, конфиг поставки) — 51 контроль
node scripts/dast-34.mjs http://localhost:3000 dev   # DAST-сканер ворот 2.2 (7.3), требует dev на :3000
# вторая цель — прод standalone (строгая CSP, source maps 404):
#   PORT=3001 HOSTNAME=127.0.0.1 GROCY_BASE_URL=… SESSION_SECRET=… node .next/standalone/server.js
#   node scripts/dast-34.mjs http://127.0.0.1:3001 prod
bash scripts/build-release.sh <version>  # релизные архивы + SHA256SUMS (11.2/11.3)
```

Аудит зависимостей (`npm audit --omit=dev`) читает `package-lock.json` —
локальный артефакт для аудита/SBOM; канонический lockfile — `bun.lock`
(Dockerfile — `--frozen-lockfile`). После смены зависимостей синхронизировать:
`npm install --package-lock-only --legacy-peer-deps` (ERESOLVE на
optional-peer `effect` — известная гочча, см. docs/lib/hookform-resolvers).

## Стенд

- Песочница: превью обслуживает `/`; Grocy — demo.grocy.info (demo-режим без авторизации, данные сбрасываются периодически).
- Локальный инстанс: укажите свой URL/ключ в env или через экран подключения в UI.
- Docker: `deploy.sh` читает тег образа из `VERSION` (суффикс `+build.N` срезается — `+` недопустим в docker-теге), compose принимает `PANTRIFY_VERSION`.

## Гоччи песочницы

- `.env` затирается мусорной `DATABASE_URL` при возобновлении сессии (повторялось 5 раз): первым делом `git status` → при изменении `git restore .env`.
- Негитреженные артефакты (gitignored) тоже затираются: PAT-корпус в `security/` — перекачать по инструкции из `docs/project/security.md`.
- `dev.log` перезаписывается каждым `bun run dev` (tee) — растёт только в пределах одной сессии.

## Отладка

- Лог dev-сервера: `dev.log`.
- Ошибки BFF: см. консоль сервера — логируются метод/путь/статус/длительность.

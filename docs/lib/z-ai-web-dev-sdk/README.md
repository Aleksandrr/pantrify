# z-ai-web-dev-sdk — кэш знаний агента

## Зачем в проекте

SDK даёт доступ к чат-LLM (текст), vision-LLM (изображения), TTS/ASR и генерации картинок.
В «Кладовой» используется ТОЛЬКО вне продакшн-кода: скрипты Vision QA в `/scripts/vlm-qa-*.mjs`
(итерации #8–#28) — прогон скриншотов UI через vision-модель по чек-листу RULES.md 2.4.
В поставляемое приложение (deploys/github-архивы) SDK не входит.

- Версия: 0.0.18 (`^0.0.18`, dependency проекта)
- Дата актуализации кэша: 2026-10-23 (итерация #28)
- Первоисточники: `node_modules/z-ai-web-dev-sdk/dist/index.d.ts` (типы), skill `VLM` в окружении агента

## Используемые API

- `await ZAI.create()` — инициализация (без аргументов), возвращает инстанс.
- `zai.chat.completions.create({ messages: [{ role: "user", content: string }] })` —
  ТОЛЬКО текст. `content` как массив с `image_url` → 400.
- `zai.chat.completions.createVision({ messages: [...], thinking: { type: "disabled" } })` —
  изображения: `content: [{ type: "text", text }, { type: "image_url", image_url: { url } }]`,
  где `url` — https-ссылка или `data:image/png;base64,...` (рабочий пример — `scripts/vlm-qa-27.mjs`).
- 429-ретраи: обёртка попыток в вызывающем скрипте (см. цикл attempt/sleep в vlm-qa-27.mjs).

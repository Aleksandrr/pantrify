# z-ai-web-dev-sdk — подводные камни

## Vision: `create` ≠ `createVision` (главная мина)

Инцидент итерации #27: все vlm-qa-скрипты вызывали `zai.chat.completions.create()` с
`content: [{ type: "image_url", ... }]` и получали 400:

```text
{"error":{"code":"1210","message":"messages.content.type 参数非法，取值范围 ['text']"}}
```

Причина: `create()` ходит в `/chat/completions` и принимает ТОЛЬКО текстовый `content`.
Изображения принимает отдельный метод **`createVision()`** → POST `/chat/completions/vision`.
Диагноз «VLM-API сломан/недоступен» был неверным — 25+ минут 429 до этого отвели на ложный след.

Правильно (проверено итерацией #28, все 8 скриншотов):

```js
const completion = await zai.chat.completions.createVision({
  messages: [{ role: "user", content: [
    { type: "text", text: prompt },
    { type: "image_url", image_url: { url: `data:image/png;base64,${b64}` } },
  ]}],
  thinking: { type: "disabled" },
});
```

- `model` в типах числится обязательным, но backend подставляет дефолт сам — скрипт
  без `model` работает (не передавать).
- `thinking: { type: "disabled" }` SDK подставляет по умолчанию — можно опускать.
- `temperature` в `createVision` не поддерживается (в отличие от текстового `create`).

## Прочее

- База64-картинки надёжнее URL (URL должен быть достижим из окружения SDK).
- Ретраи на 429 обязательны: периодические окна недоступности; 60-секундные паузы
  между попытками, ≤6 попыток на чек — рабочий режим.
- Грубый регекс «плохих слов» в vlm-qa-скриптах даёт ложные срабатывания на отрицаниях
  («наложений НЕ наблюдается», «нет обрезок»). Флаг SUSPICIOUS = повод ручного разбора,
  не вердикт; разбор ответа VLM обязателен (показано в #28: 6/8 флагов — ложные).
- SDK импортируется как default: `import ZAI from "z-ai-web-dev-sdk"` (ESM, .mjs ок).

# z-ai-web-dev-sdk — используемые API (рабочие примеры)

Проверено в итерации #28 на SDK 0.0.18 (скрипты `scripts/vlm-probe-28.mjs`, `scripts/vlm-qa-27.mjs`).

## Текстовый чат (не используется в «Кладовой», для справки)

```js
import ZAI from "z-ai-web-dev-sdk";
const zai = await ZAI.create();
const res = await zai.chat.completions.create({
  messages: [{ role: "user", content: "текст" }],
  temperature: 0,
});
```

## Vision — изображение из файла (наш сценарий Vision QA)

```js
import ZAI from "z-ai-web-dev-sdk";
import { readFileSync } from "node:fs";

const image = readFileSync("docs/project/vision-qa-27/01-desktop-dashboard.png");
const zai = await ZAI.create();
const completion = await zai.chat.completions.createVision({
  messages: [
    {
      role: "user",
      content: [
        { type: "text", text: "Вопрос по скриншоту — кратко." },
        { type: "image_url", image_url: { url: `data:image/png;base64,${image.toString("base64")}` } },
      ],
    },
  ],
  thinking: { type: "disabled" },
});
const verdict = completion.choices[0]?.message?.content ?? "(empty)";
```

Паттерн устойчивости к 429 (окна недоступности API):

```js
for (let attempt = 1; attempt <= 6 && !ok; attempt += 1) {
  try { /* вызов createVision */ ok = true; }
  catch { await new Promise((r) => setTimeout(r, 60000)); }
}
```

## Что НЕ используется

TTS/ASR (`zai.audio.*`), генерация изображений (`zai.images.*`), стриминг, видео/файлы
(`video_url` / `file_url`). В продакшн-коде «Кладовой» SDK не используется вовсе —
только dev-скрипты QA (см. gotchas.md).

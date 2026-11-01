#!/usr/bin/env node
/** Vision QA (iteration #59, after) — the fixed record dialog on desktop
 *  and mobile + the prod build dialog. */
import ZAI from "z-ai-web-dev-sdk";
import { readFileSync } from "node:fs";

const DIR = "scripts";

const CHECKS = [
  {
    file: "iter59-new-record-dialog-desktop-after.png",
    prompt:
      "Диалог «Новая запись · Кухонный инвентарь» на десктопе после фикса: шапка с заголовком слева и крестиком справа вверху (БЕЗ кнопки «Поля»), поля Название/Статус/Дата покупки/Стоимость/Комментарий, футер Отмена/Сохранить. Вопросы: 1) заголовок и крестик не наезжают друг на друга, ничего не вылезает за правый край карточки? 2) в шапке НЕТ кнопки «Поля · N»? 3) все поля и футер внутри границ карточки, ровно? Кратко по пунктам.",
  },
  {
    file: "iter59-new-record-dialog-mobile-after.png",
    prompt:
      "Тот же диалог на мобильном (390px, нижний шит): шапка «Новая запись · Кухонный инвентарь» с крестиком, поля, футер. Вопросы: 1) ничего не вылезает за края, горизонтальной обрезки нет? 2) кнопки «Поля · N» в шапке нет? 3) поля читаемы? Кратко.",
  },
  {
    file: "iter59-prod-dialog-final.png",
    prompt:
      "Продакшен-сборка, десктоп: диалог новой записи раздела. Вопросы: 1) карточка диалога целая, без переполнения справа? 2) крестик закрытия на своём месте? 3) наложения элементов? Кратко.",
  },
];

const zai = await ZAI.create();
let failures = 0;
for (const check of CHECKS) {
  const image = readFileSync(`${DIR}/${check.file}`);
  console.log(`\n=== ${check.file} ===`);
  let text = "";
  let ok = false;
  for (let attempt = 1; attempt <= 6 && !ok; attempt += 1) {
    try {
      const completion = await zai.chat.completions.createVision({
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: check.prompt },
              { type: "image_url", image_url: { url: `data:image/png;base64,${image.toString("base64")}` } },
            ],
          },
        ],
        thinking: { type: "disabled" },
      });
      text = completion.choices[0]?.message?.content ?? "(empty)";
      ok = true;
    } catch (error) {
      if (attempt === 6) {
        text = `VLM ERROR: ${String(error)}`;
      } else {
        console.log(`rate-limited, retry ${attempt}/5 in 60s...`);
        await new Promise((resolve) => setTimeout(resolve, 60000));
      }
    }
  }
  console.log(text);
  if (/VLM ERROR/i.test(text)) failures += 1;
}
console.log(`\nVision QA done, ${failures} VLM failures.`);

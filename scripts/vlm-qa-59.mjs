#!/usr/bin/env node
/** Vision QA (iteration #59 repro) — the user-reported «кривая форма» of the
 *  custom-asset record dialog + list/record pages on desktop and mobile. */
import ZAI from "z-ai-web-dev-sdk";
import { readFileSync } from "node:fs";

const DIR = "scripts";

const CHECKS = [
  {
    file: "iter59-new-record-dialog-desktop.png",
    prompt:
      "Диалог «Новая запись · Кухонный инвентарь» на десктопе (шапка с заголовком, кнопка «Поля · 5», крестик закрытия справа вверху; ниже поля Название/Статус/Дата покупки/Стоимость/Комментарий; футер Отмена/Сохранить). Вопросы: 1) вылезает ли кнопка «Поля · 5» за правый край карточки диалога или наезжает на крестик? 2) заголовок обрезан/налезает на кнопку? 3) поля выровнены по ширине карточки, ничего не торчит за границы? 4) другие наложения/обрезки? Ответь конкретно по пунктам.",
  },
  {
    file: "iter59-list-desktop.png",
    prompt:
      "Список записей раздела «Кухонный инвентарь» на десктопе (карточки-строки с чекбоксом, названием, подписью «Статус: …», карандашом и корзиной). Вопросы: 1) строки ровные, без наложений? 2) видно ли, что название записи кликабельно (подчёркивание/курсор)? 3) наложения/обрезки? Кратко.",
  },
  {
    file: "iter59-record-mobile.png",
    prompt:
      "Карточка записи «Чайник электрический Bosch» на мобильном (390px): кнопки «История 2», «QR-этикетка», «Изменить», «Удалить», список полей. Вопросы: 1) кнопки в одну-две строки, ничего не обрезано? 2) поле «Комментарий» читаемо? 3) наложения? Кратко.",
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

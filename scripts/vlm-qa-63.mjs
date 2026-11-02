#!/usr/bin/env node
/** Vision QA (iteration #63) — redesigned record card of a custom asset:
 *  icon-tile header + primary «Изменить» + 2-column tile grid of fields.
 *  Dark desktop (the user's theme), dark mobile 390px, light desktop. */
import ZAI from "z-ai-web-dev-sdk";
import { readFileSync } from "node:fs";

const DIR = "scripts";

const CHECKS = [
  {
    file: "iter63-record-desktop.png",
    prompt:
      "Карточка записи «Нож шефский» кастомного раздела (тёмная тема, десктоп): сверху назад «Все записи · Кухонный инвентарь», затем заголовок с иконкой в скруглённом квадрате слева, кнопки «История 5 / QR-этикетка / Изменить / Удалить», ниже карточка с плитками полей в 2 колонки (Название+Количество, Место хранения+Стоимость, Дата покупки+Дата начала использования, Расходник+пустая, Комментарий во всю ширину). Вопросы: 1) плитки выровнены в ровные 2 колонки, без наложений и обрезки текста? 2) заголовок и иконка не наезжают друг на друга и на кнопки? 3) читаемы ли подписи и значения в плитках (контраст на тёмном)? 4) кнопка «Изменить» выделена цветом сильнее остальных? 5) другой мусор/кривизна? Ответь по пунктам кратко.",
  },
  {
    file: "iter63-record-mobile.png",
    prompt:
      "Та же карточка записи на мобильном 390px (тёмная тема). Вопросы: 1) плитки полей в 2 узкие колонки — подписи и значения читаемы, ничего не обрезано по краю? 2) кнопки действий не вылезают за экран? 3) горизонтальной прокрутки или наложений не видно? 4) «Комментарий» занимает всю ширину и текст виден полностью? Кратко по пунктам.",
  },
  {
    file: "iter63-record-desktop-light.png",
    prompt:
      "Карточка записи «Нож шефский» в светлой теме (десктоп): та же структура — иконка в скруглённом квадрате, заголовок, кнопки, плитки полей в 2 колонки. Вопросы: 1) плитки различимы на светлом фоне (фоновая заливка/контуры)? 2) контраст подписей и значений достаточный? 3) наложения/обрезки/мусор? Кратко.",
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

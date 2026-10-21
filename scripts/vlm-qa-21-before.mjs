#!/usr/bin/env node
/** Vision QA (iteration #21) — BEFORE pass: hunt the reported regressions
 *  (extra scroll, missing calendar icon, overlaps, untranslated strings)
 *  across the full app tour. */
import ZAI from "z-ai-web-dev-sdk";
import { readFileSync } from "node:fs";

const DIR = "docs/project/vision-qa-21";

const BASE_PROMPT = `Ты строгий QA мобильного приложения (тёмная тема, 390px, русский). Проверь ЭКРАН строго по чек-листу и отвечай ОЧЕНЬ кратко по пунктам:
1) НАЛОЖЕНИЯ: какие элементы наезжают друг на друга (текст на текст, иконки на текст, кнопки на контент)?
2) ОБРЕЗАНИЯ: какие тексты/элементы срезаны краем экрана?
3) ЛИШНЯЯ ПРОКРУТКА: видна ли полоса прокрутки/скроллящаяся зона там, где контент явно помещается?
4) ИКОНКА КАЛЕНДАРЯ: есть ли иконка календаря на экране (у дат, в списке, в шапке)? Ожидается ли она там по смыслу (поля даты, сроки)?
5) НЕПЕРЕВОД: английские строки или технические ключи (вида nav.xxx)?
Отвечай: «чисто» по каждому пункту или конкретика.`;

const CHECKS = [
  { file: "before-chores.png", note: "Экран: вкладка «Дела» (список домашних дел со сроками)." },
  { file: "before-batteries.png", note: "Экран: вкладка «Батарейки»." },
  { file: "before-equipment.png", note: "Экран: вкладка «Оборудование»." },
  { file: "before-calendar.png", note: "Экран: «Календарь» (месяц, чипы источников событий)." },
  { file: "before-stock.png", note: "Экран: «Склад» (список продуктов)." },
  { file: "before-shopping.png", note: "Экран: «Покупки» (список покупок)." },
  { file: "before-recipes.png", note: "Экран: «Рецепты»." },
  { file: "before-master.png", note: "Экран: «Справочники»." },
  { file: "before-scanner.png", note: "Экран: «Сканер» штрихкодов." },
  { file: "before-assets-list.png", note: "Экран: «Домашний инвентарь» (список записей: Набор ножей, Пылесос, Фен). Особо: иконки карандаш/корзина в строках наезжают на текст?" },
  { file: "before-record-detail.png", note: "Экран: карточка записи «Набор ножей» (детали, свои поля)." },
  { file: "before-tasks-list.png", note: "Экран: вкладка «Задачи» (сроки у задач — значки календаря-часов у дат)." },
  { file: "before-settings-nav.png", note: "Экран: Настройки → Навигация (селекты «Пункт 1..4»)." },
];

async function main() {
  const zai = await ZAI.create();
  for (const check of CHECKS) {
    try {
      const b64 = readFileSync(`${DIR}/${check.file}`).toString("base64");
      const response = await zai.chat.completions.createVision({
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: `${BASE_PROMPT}\n\n${check.note}` },
              { type: "image_url", image_url: { url: `data:image/png;base64,${b64}` } },
            ],
          },
        ],
        thinking: { type: "disabled" },
      });
      const verdict = response.choices[0]?.message?.content ?? "(no answer)";
      console.log(`\n=== ${check.file} ===\n${verdict}`);
    } catch (error) {
      console.log(`\n=== ${check.file} === ERROR: ${error.message}`);
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

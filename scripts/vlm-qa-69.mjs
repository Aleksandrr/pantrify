#!/usr/bin/env node
/** Vision QA (iteration #69) — dependency-update smoke on dev :3000:
 *  dashboard + stock table after lucide-react 1.61→1.70, tailwind 4.3.5,
 *  react-query 5.107, react-hook-form 7.91 + resolvers 7. */
import ZAI from "z-ai-web-dev-sdk";
import { readFileSync } from "node:fs";

const DIR = "scripts";

const CHECKS = [
  {
    file: "iter69-dashboard.png",
    prompt:
      "Дашборд «Кладовая» (тёмная тема, десктоп 1440px): сайдбар слева с иконками и русскими пунктами (Обзор, Склад, Покупки, Рецепты, Хозяйство, Календарь, Справочники, Сканер), справа виджеты-плитки «Хозяйство/Покупки/Склад» с числами и иконками. Вопросы: 1) иконки в сайдбаре и виджетах отображаются (не пустые квадраты/битые глифы)? 2) плитки виджетов выровнены, текст не обрезан, числа на месте? 3) наложения/мусор/битая вёрстка? 4) верхняя панель с заголовком и аватаром аккуратная? Кратко по пунктам.",
  },
  {
    file: "iter69-stock.png",
    prompt:
      "Страница «Склад» (тёмная тема, десктоп 1440px): таблица товаров с колонками, панель фильтров/поиска, иконки-кнопки действий у строк. Вопросы: 1) таблица отрисована: заголовки колонок, строки с названиями продуктов и числами? 2) иконки (поиск, фильтры, действия строк) видны и не битые? 3) наложения, обрезанный текст, съехавшие колонки? 4) другой мусор/кривизна? Кратко по пунктам.",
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
              { type: "image_url", image_url: { url: `data:image/png;base64,${image.toString("base64")}` } },
              { type: "text", text: check.prompt },
            ],
          },
        ],
      });
      text = completion.choices[0]?.message?.content ?? "";
      ok = true;
    } catch (err) {
      console.log(`  attempt ${attempt} failed: ${err.message}`);
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  if (!ok) {
    failures += 1;
    console.log("  VLM-FAIL: все попытки не удались");
    continue;
  }
  console.log(text.trim().slice(0, 900));
}
console.log(`\n=== VLM summary: ${CHECKS.length - failures}/${CHECKS.length} checked ===`);
process.exit(failures ? 1 : 0);

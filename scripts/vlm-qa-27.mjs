#!/usr/bin/env node
/** Vision QA (iteration #27) — refactor-only tour: prove the decomposed
 *  shopping/dashboard/tasks/chores/master-data/stock surfaces render
 *  identically (no visual regressions).
 *  Deferred VLM pass (iteration #28): run only after the structural tour;
 *  uses zai.chat.completions.createVision — plain `create` rejects image
 *  content with 400 code 1210 (content.type allowed: ['text'] only). */
import ZAI from "z-ai-web-dev-sdk";
import { readFileSync } from "node:fs";

const DIR = "docs/project/vision-qa-27";

const CHECKS = [
  {
    file: "01-desktop-dashboard.png",
    prompt:
      "Десктопный дашборд приложения «Кладовая». Вопросы: 1) слева сайдбар с навигацией? 2) карточки-виджеты в секциях читаются, сетка без дыр и наложений? 3) обрезки текста? Кратко.",
  },
  {
    file: "02-desktop-stock.png",
    prompt:
      "Склад, табличный режим. Вопросы: 1) таблица с колонками (Продукт/Кол-во/Срок/Место/Стоимость) читается? 2) под заголовками строка фильтров-инпутов видна? 3) наложения/обрезки? Кратко.",
  },
  {
    file: "03-desktop-shopping.png",
    prompt:
      "Список покупок. Вопросы: 1) чипы-«покупки» (списки) с бейджами счётчиков видны? 2) строки товаров с чекбоксами и степперами количества читаются? 3) справа сводка/действия? 4) наложения/обрезки? Кратко.",
  },
  {
    file: "04-desktop-tasks.png",
    prompt:
      "Хозяйство, вкладка «Задачи». Вопросы: 1) список/таблица задач с колонками (Задача/Срок/Категория/Исполнитель) читается? 2) чекбоксы и кнопки действий у строк? 3) наложения/обрезки? Кратко.",
  },
  {
    file: "05-desktop-chores.png",
    prompt:
      "Хозяйство, вкладка «Дела». Вопросы: 1) список дел с колонками и бейджами расписания читается? 2) кнопки «Отметить выполненным»/иконки действий у строк видны? 3) наложения/обрезки? Кратко.",
  },
  {
    file: "06-desktop-master-products.png",
    prompt:
      "Справочники, вкладка «Товары». Вопросы: 1) строка вкладок с бейджами-счётчиками видна? 2) список товаров с действиями (изменить/копировать/объединить/удалить) читается? 3) наложения/обрезки? Кратко.",
  },
  {
    file: "07-desktop-master-locations.png",
    prompt:
      "Справочники, вкладка «Места хранения». Вопросы: 1) список мест с действиями (изменить/удалить) читается? 2) бейдж «Морозильник» или подпись мест видны? 3) наложения/обрезки? Кратко.",
  },
  {
    file: "08-mobile-shopping.png",
    prompt:
      "Мобильный список покупок (390px). Вопросы: 1) строки покупок с чекбоксами и количеством не выходят за края? 2) нижняя навигация цела? 3) наложения? Кратко.",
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
  const errored = text.startsWith("VLM ERROR");
  const bad =
    !errored &&
    /наложени|обрезан|обрезк|выходит за|перекрывает|не видно|отсутствует|дыр/i.test(text) &&
    !/нет наложений|без наложений|без обрезок|не обрезан|нет обрез/i.test(text);
  if (errored || bad) {
    failures += 1;
    console.log(errored ? ">>> VLM UNAVAILABLE" : ">>> SUSPICIOUS — needs manual review");
  } else {
    console.log(">>> OK");
  }
}
console.log(`\nVLM checks: ${CHECKS.length - failures}/${CHECKS.length} clean`);
process.exit(failures > 0 ? 1 : 0);

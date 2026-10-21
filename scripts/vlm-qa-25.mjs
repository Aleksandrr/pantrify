#!/usr/bin/env node
/**
 * Vision QA (iteration #25) — VLM verdicts for the new surfaces: the price
 * history section of the product page, journal selection with the XLSX/CSV
 * bulk bar, and the product copy/merge flows. Live behavior (merge POST,
 * downloads, schema) is verified separately — see worklog #26.
 */
import ZAI from "z-ai-web-dev-sdk";
import { readFileSync } from "node:fs";

const DIR = "docs/project/vision-qa-25";

const CHECKS = [
  {
    file: "01-product-price-history.png",
    prompt:
      "Десктопная карточка товара. Вопросы: 1) есть ли секция «История цен» с таблицей (колонки Дата/Цена/Магазин)? 2) сколько строк в ней и как цены отформатированы? 3) наложения/обрезки элементов? Кратко.",
  },
  {
    file: "02-journal-selection.png",
    prompt:
      "Журнал операций в табличном виде с выделенной строкой. Вопросы: 1) есть ли колонка с чекбоксами слева? 2) видна ли панель массовых действий с количеством выбранных? 3) есть ли на панели кнопки «XLSX» и «CSV»? 4) наложения/обрезки? Кратко.",
  },
  {
    file: "03-copy-form.png",
    prompt:
      "Диалог редактирования товара после копирования. Вопросы: 1) заголовок «Изменить · Товары»? 2) поле «Название» заполнено значением вида «Copy of …»? 3) остальные поля формы читаются, наложений нет? Кратко.",
  },
  {
    file: "04-merge-dialog.png",
    prompt:
      "Диалог «Объединить товар». Вопросы: 1) виден поясняющий текст про удаление товара и перенос остатков? 2) есть поле поиска и список товаров-радиокнопок? 3) внизу кнопка «Объединить»? 4) наложения/обрезки? Кратко.",
  },
  {
    file: "05-merge-done.png",
    prompt:
      "Список товаров справочника после объединения. Вопросы: 1) товара с именем «QA25 Хлеб» в списке НЕТ? 2) список не поломан, строки читаются? 3) наложения? Кратко.",
  },
  {
    file: "06-mobile-product.png",
    prompt:
      "Мобильная карточка товара (390px). Вопросы: 1) заголовок с названием и количеством читается? 2) карточка с полями (наличие/место/цены) не выходит за края? 3) нижняя навигация цела? Кратко.",
  },
  {
    file: "07-mobile-journal-selection.png",
    prompt:
      "Мобильный журнал операций (390px) с выделенной записью. Вопросы: 1) видна панель массовых действий? 2) кнопки «XLSX» и «CSV» на ней помещаются? 3) список записей и нижняя навигация не обрезаны? Кратко.",
  },
];

async function main() {
  const zai = await ZAI.create();
  for (const check of CHECKS) {
    const b64 = readFileSync(`${DIR}/${check.file}`).toString("base64");
    const response = await zai.chat.completions.createVision({
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: check.prompt },
            { type: "image_url", image_url: { url: `data:image/png;base64,${b64}` } },
          ],
        },
      ],
      thinking: { type: "disabled" },
    });
    const verdict = response.choices[0]?.message?.content ?? "";
    console.log(`\n=== ${check.file} ===\n${verdict}`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

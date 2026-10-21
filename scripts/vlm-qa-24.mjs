#!/usr/bin/env node
/**
 * Vision QA (iteration #24) — VLM verdicts for the new surfaces: stock column
 * filters, XLSX export in the batteries/equipment/recipes bulk bars, and the
 * CSV import path of the product import dialog. Live behavior (filter math,
 * downloads, import POST) is verified separately — see worklog #25.
 */
import ZAI from "z-ai-web-dev-sdk";
import { readFileSync } from "node:fs";

const DIR = "docs/project/vision-qa-24";

const CHECKS = [
  {
    file: "01-stock-filters.png",
    prompt:
      "Десктопная таблица склада. Вопросы: 1) есть ли ПОД строкой заголовков (Продукт/Остаток/Срок/Место/Цена) вторая строка с полями ввода-фильтрами? 2) у каких колонок видны поля ввода? 3) обрезки/наложения элементов? Кратко.",
  },
  {
    file: "02-stock-filter-typed.png",
    prompt:
      "Та же таблица склада, в фильтре колонки «Место» введён текст. Вопросы: 1) виден ли текст в поле фильтра под колонкой «Место»? 2) строк в таблице стало заметно меньше, чем в autres случаях (мало строк)? 3) таблица не поломана (нет наложений)? Кратко.",
  },
  {
    file: "03-batteries-export.png",
    prompt:
      "Список батареек с выделенной строкой и панелью массовых действий. Вопросы: 1) видна ли панель «Выбрано: 1»? 2) есть ли на ней кнопка «XLSX»? 3) наложения/обрезки? Кратко.",
  },
  {
    file: "04-equipment-export.png",
    prompt:
      "Список оборудования с выделенной строкой. Вопросы: 1) панель «Выбрано: 1» видна? 2) кнопка «XLSX» есть? 3) наложения/обрезки? Кратко.",
  },
  {
    file: "05-recipes-export.png",
    prompt:
      "Список рецептов в табличном виде с выделенной строкой. Вопросы: 1) панель «Выбрано: 1» видна? 2) кнопка «XLSX» есть? 3) колонки таблицы (Название/Порций/Стоимость/Статус) читаются, наложений нет? Кратко.",
  },
  {
    file: "07-import-csv-preview.png",
    prompt:
      "Диалог импорта товаров с загруженным CSV. Вопросы: 1) заголовок диалога упоминает XLSX / CSV? 2) видна строка «Строк: 2 · новых: 2 · дублей: 0»? 3) в списке предпросмотра две строки-товара с бейджами «новый»? 4) внизу кнопка «Создать 2 товара»? Кратко.",
  },
  {
    file: "08-import-csv-done.png",
    prompt:
      "Диалог импорта после создания. Вопросы: 1) видна строка «Создано: 2, пропущено: 0»? 2) наложения/обрезки? Кратко.",
  },
  {
    file: "09-mobile-stock-filters.png",
    prompt:
      "Мобильный экран склада (390px). Вопросы: 1) под заголовками таблицы есть строка с полями фильтров (у «Продукт» и «Срок»)? 2) поля не наезжают друг на друга и не обрезаны краем экрана? 3) нижняя навигация цела? Кратко.",
  },
  {
    file: "11-mobile-import-dialog.png",
    prompt:
      "Мобильный диалог «Импорт товаров из XLSX / CSV» (390px). Вопросы: 1) заголовок читается целиком? 2) кнопка выбора файла и подсказка влезают в экран? 3) наложения? Кратко.",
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

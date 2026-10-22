#!/usr/bin/env node
/** Vision QA (iteration #26) — refactor-only tour: prove the decomposed
 *  shell/views/dialogs render identically (no visual regressions). */
import ZAI from "z-ai-web-dev-sdk";
import { readFileSync } from "node:fs";

const DIR = "docs/project/vision-qa-26";

const CHECKS = [
  {
    file: "01-desktop-dashboard.png",
    prompt:
      "Десктопный дашборд приложения «Кладовая». Вопросы: 1) слева сайдбар с навигацией (Обзор/Склад/Покупки/Рецепты/Хозяйство/Календарь/Справочники/Сканер)? 2) карточки-виджеты дашборда читаются, сетка без дыр? 3) наложения/обрезки элементов? Кратко.",
  },
  {
    file: "02-desktop-household.png",
    prompt:
      "Раздел «Хозяйство», вкладка дел. Вопросы: 1) таблица/список дел с колонками читается? 2) чипы-фильтры и счётчики на месте? 3) наложения/обрезки? Кратко.",
  },
  {
    file: "03-desktop-calendar.png",
    prompt:
      "Календарь, вид «месяц». Вопросы: 1) сетка месяца с днями и событиями-пилюлями видна? 2) заголовок периода и переключатель видов (Месяц/Неделя/День/Список) на месте? 3) наложения/обрезки? Кратко.",
  },
  {
    file: "04-desktop-master.png",
    prompt:
      "Справочники (мастер-данные). Вопросы: 1) вкладки (Товары/Места/...) видны? 2) таблица читается? 3) наложения/обрезки? Кратко.",
  },
  {
    file: "05-desktop-settings.png",
    prompt:
      "Настройки. Вопросы: 1) вкладки настроек видны (Общие/Склад/Хозяйство/Профиль/Подключение и т.п.)? 2) секция с настройками читается? 3) наложения/обрезки? Кратко.",
  },
  {
    file: "06-chore-dialog.png",
    prompt:
      "Диалог «Добавить · Дело». Вопросы: 1) поля формы (название, описание, период) читаются? 2) селект «Кому назначается» виден? 3) кнопки Сохранить/Отмена внизу? 4) наложения/обрезки? Кратко.",
  },
  {
    file: "07-mobile-dashboard.png",
    prompt:
      "Мобильный дашборд (390px). Вопросы: 1) нижняя навигация с 5+ слотами цела? 2) карточки не выходят за края? 3) наложения? Кратко.",
  },
  {
    file: "08-mobile-calendar.png",
    prompt:
      "Мобильный календарь (390px). Вопросы: 1) компактная сетка месяца с точками событий видна? 2) ничего не обрезано по краям? Кратко.",
  },
];

const zai = await ZAI.create();
for (const check of CHECKS) {
  const image = readFileSync(`${DIR}/${check.file}`).toString("base64");
  const res = await zai.chat.completions.createVision({
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: check.prompt },
          { type: "image_url", image_url: { url: `data:image/png;base64,${image}` } },
        ],
      },
    ],
    thinking: { type: "disabled" },
  });
  const verdict = res.choices[0]?.message?.content ?? "(no verdict)";
  console.log(`\n=== ${check.file} ===\n${verdict}`);
}

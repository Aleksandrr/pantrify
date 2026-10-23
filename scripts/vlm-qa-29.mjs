#!/usr/bin/env node
/** Vision QA (iteration #29) — deps majors tour: lucide-react 0.525→1.61
 *  touches every icon. Focus: do icons render as proper line glyphs (not
 *  empty boxes, not broken SVG, not blank spots where icons should be)?
 *  Uses createVision (see docs/lib/z-ai-web-dev-sdk/gotchas.md). */
import ZAI from "z-ai-web-dev-sdk";
import { readFileSync } from "node:fs";

const DIR = "docs/project/vision-qa-29";

const CHECKS = [
  {
    file: "01-desktop-dashboard.png",
    prompt:
      "Десктопный дашборд. Вопросы: 1) в левом сайдбаре у пунктов навигации видны иконки-пиктограммы? 2) иконки выглядят как нормальные линейные знаки, а не пустые квадраты/битые символы? 3) в карточках-виджетах иконки на месте? 4) наложения/обрезки? Кратко.",
  },
  {
    file: "02-desktop-stock.png",
    prompt:
      "Склад, таблица. Вопросы: 1) иконки в шапке/фильтрах/строках таблицы отображаются как нормальные знаки? 2) пустые прямоугольники или «битые» глифы вместо иконок? 3) наложения/обрезки? Кратко.",
  },
  {
    file: "03-desktop-shopping.png",
    prompt:
      "Список покупок. Вопросы: 1) у строк кнопки +/-/удаление — иконки видны и выглядят нормально? 2) чипы-списки с иконками читаются? 3) пустые места/битые глифы вместо иконок? 4) наложения/обрезки? Кратко.",
  },
  {
    file: "04-desktop-chores.png",
    prompt:
      "Хозяйство, дела. Вопросы: 1) кнопки «Отметить выполненным» и иконки действий у строк отображаются корректно? 2) бейджи расписания читаются? 3) пустые/битые иконки? 4) наложения/обрезки? Кратко.",
  },
  {
    file: "05-desktop-calendar.png",
    prompt:
      "Календарь, месяц. Вопросы: 1) сетка месяца с днями и пилюлями событий рендерится? 2) иконки в тулбаре (навигация по месяцам/режимы) видны как нормальные знаки? 3) наложения/обрезки? Кратко.",
  },
  {
    file: "06-desktop-settings.png",
    prompt:
      "Настройки. Вопросы: 1) вкладки/иконки настроек отображаются? 2) контролы (переключатели, поля) выглядят целыми? 3) пустые/битые иконки? 4) наложения/обрезки? Кратко.",
  },
  {
    file: "07-desktop-chore-dialog.png",
    prompt:
      "Диалог редактирования дела. Вопросы: 1) форма с полями и иконками отрисована целиком? 2) кнопки «Сохранить/Отмена» с иконками видны? 3) пустые/битые глифы? 4) наложения/обрезки? Кратко.",
  },
  {
    file: "08-mobile-dashboard.png",
    prompt:
      "Мобильный дашборд (390px). Вопросы: 1) в нижней навигации у всех 5 пунктов иконки видны (не пустые)? 2) иконки в шапке/карточках нормальные? 3) наложения/обрезки/выход за края? Кратко.",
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
    (/пустые|битые|отсутствуют иконки|не отображаются|нет иконок|наложени|обрезан|обрезк|выходит за|перекрывает/i.test(text)) &&
    !/нет наложений|без наложений|без обрезок|не обрезан|нет обрез|не выходят|нет пустых|нет битых|без пустых|наложени\w* (?:или |и )?.{0,30}нет|обрезок[^.]{0,20}нет/i.test(text);
  if (errored || bad) {
    failures += 1;
    console.log(errored ? ">>> VLM UNAVAILABLE" : ">>> FINDING — needs review");
  } else {
    console.log(">>> OK");
  }
}
console.log(`\nVLM checks: ${CHECKS.length - failures}/${CHECKS.length} clean`);
process.exit(failures > 0 ? 1 : 0);

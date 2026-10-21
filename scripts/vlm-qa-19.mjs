#!/usr/bin/env node
/**
 * Vision QA (iteration #19) — VLM review of the affected mobile screens.
 * Screens: calendar (5 chips / 44px controls / +N dots), household rows
 * (44px action buttons), shopping (steppers), scanner (hint), dashboard
 * (charts after the overlap fix). Verdict per screen: ЧИСТО / findings.
 */
import ZAI from "z-ai-web-dev-sdk";
import { readFileSync } from "node:fs";

const DIR = "docs/project/vision-qa-19";

const CHECKS = [
  {
    file: "09-calendar-month-360.png",
    prompt:
      "Мобильный календарь 360px. Проверь: 1) чипы-фильтры источников — сколько их, есть ли среди них «Гарантии» или «Активы»? 2) стрелки периода (◄ ►) и переключатель видов (Месяц/Неделя/День/Список) — выглядят ли достаточно крупными для пальца, не обрезаны? 3) в ячейках месяца — видны ли цветные точки, есть ли где-то подсказка «+N»? 4) наложения/обрезки? Кратко по пунктам.",
  },
  {
    file: "10-household-chores-360.png",
    prompt:
      "Мобильный список домашних дел 360px. Проверь: 1) иконки-кнопки действий в строках (галочка/карандаш/корзина) — крупные ли (примерно 44px), не наезжают ли на текст? 2) нижняя панель — у активной вкладки видна ли пилюля-подложка за иконкой? 3) обрезки/наложения? Кратко.",
  },
  {
    file: "11-household-tasks-360.png",
    prompt:
      "Мобильный список задач 360px. Проверь: 1) иконки-кнопки в строках — крупные, не наезжают? 2) чекбоксы — достаточная зона? 3) обрезки/наложения текста? Кратко.",
  },
  {
    file: "12-shopping-360.png",
    prompt:
      "Мобильный список покупок 360px. Проверь: 1) кнопки-степперы количества (−/+ и значение) — читаемы, не налезают на название? 2) все кнопки в пределах экрана? 3) обрезки? Кратко.",
  },
  {
    file: "13-scanner-360.png",
    prompt:
      "Экран сканера штрихкодов 360px. Проверь: 1) в тёмной зоне камеры до старта — есть ли иконка камеры, подсказка-текст и кнопка «Включить камеру»? 2) кнопки режимов сверху — подписи читаемы полностью? 3) обрезки/наложения? Кратко.",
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

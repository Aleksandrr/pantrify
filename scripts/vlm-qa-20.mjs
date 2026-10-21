#!/usr/bin/env node
/**
 * Vision QA (iteration #20) — VLM verdicts for the bottom-sheet restructure
 * (docked footer vs the old sticky overlay) and the navigation changes.
 */
import ZAI from "z-ai-web-dev-sdk";
import { readFileSync } from "node:fs";

const DIR = "docs/project/vision-qa-20";

const CHECKS = [
  {
    file: "before-chore-dialog.png",
    prompt:
      "Мобильная форма «Новое дело» (низ — кнопки Отмена/Сохранить). Вопрос 1: наезжает ли нижний блок кнопок на поля формы — есть ли поле, обрезанное этим блоком (видно только начало поля, низ спрятан под кнопками)? Вопрос 2: видно ли последнее поле формы целиком? Ответь строго по увиденному.",
  },
  {
    file: "after-chore-dialog.png",
    prompt:
      "Мобильная форма «Новое дело» после правки (низ — отдельная панель кнопок Отмена/Сохранить с верхней границей). Вопрос 1: наезжают ли кнопки на какое-либо поле формы? Вопрос 2: область скролла заканчивается над панелью кнопок — видно ли это как аккуратная граница? Ответь строго по увиденному.",
  },
  {
    file: "before-moresheet.png",
    prompt:
      "Нижняя шторка-меню «Ещё». Вопросы: 1) кнопки-пункты — читаются ли подписи целиком? 2) наезжает ли что-то на содержимое шторки? 3) низ шторки — помещается ли последний пункт («Создать свой раздел») целиком? Кратко.",
  },
  {
    file: "after-chore-dialog-360.png",
    prompt:
      "Мобильная форма «Новое дело» на экране 360px после правки. Проверь: 1) наезжают ли нижние кнопки (Отмена/Сохранить) на поля формы? 2) все ли видимые поля формы целые, без обрезок середин? 3) не вылезает ли что-то за края экрана? Кратко.",
  },
  {
    file: "after-dashboard.png",
    prompt:
      "Мобильный дашборд. Проверь понятность названий виджетов: 1) перечисли названия виджетов, которые видишь; 2) есть ли названия, смысл которых неочевиден без контекста (непонятно, о чём виджет)? 3) обрезки/наложения текста в карточках? Кратко.",
  },
  {
    file: "after-entity-bar.png",
    prompt:
      "Мобильный экран списка записей «Домашний инвентарь». Внизу навигационная панель: Склад, Покупки, Рецепты, Домашний инвентарь, Ещё. Проверь: 1) подсвечен ли ТОЛЬКО пункт «Домашний инвентарь» (остальные неактивны)? 2) влезают ли все 5 пунктов панели в экран? 3) обрезки/наложения? Кратко.",
  },
  {
    file: "after-moresheet.png",
    prompt:
      "Нижняя шторка-меню «Ещё» после правки. Проверь: 1) все ли пункты читаются целиком; 2) помещается ли последний пункт «Создать свой раздел» целиком; 3) обрезки/наложения? Кратко.",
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

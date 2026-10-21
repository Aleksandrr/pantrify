#!/usr/bin/env node
/**
 * Vision QA (iteration #22) — VLM verdicts for the new surfaces: the «Дела»
 * rename, the section fields manager, the QR label dialog, the record header
 * with three actions, and the scanner entry. Every verdict is re-checked
 * against DOM math separately (see worklog #25).
 */
import ZAI from "z-ai-web-dev-sdk";
import { readFileSync } from "node:fs";

const DIR = "scripts";

const CHECKS = [
  {
    file: "iter22-household-renamed.png",
    prompt:
      "Мобильный экран. Вопросы: 1) какой заголовок экрана (h1, сверху)? 2) перечисли вкладки; 3) обрезки/наложения текста? Кратко.",
  },
  {
    file: "iter22-dashboard-renamed.png",
    prompt:
      "Мобильный дашборд. Вопросы: 1) перечисли названия ГРУПП виджетов (заголовки секций); 2) есть ли обрезки/наложения текста в карточках? Кратко.",
  },
  {
    file: "iter22-assets-fields-entry.png",
    prompt:
      "Мобильный экран списка записей «Домашний инвентарь». Вопросы: 1) видна ли под шапкой кнопка-чип «Поля · N»? 2) наезжает ли что-то на что-то, обрезки? 3) нижняя навигация цела? Кратко.",
  },
  {
    file: "iter22-fields-manager.png",
    prompt:
      "Модальное окно «Поля · Домашний инвентарь» со списком полей. Вопросы: 1) сколько строк-полей видно, читаются ли названия и подписи типов? 2) у каждой строки есть 4 иконки (вверх/вниз/карандаш/корзина)? 3) наезжают ли иконки на текст, обрезки строк? 4) внизу видны кнопки «Новое поле» и «Закрыть» целиком? Кратко.",
  },
  {
    file: "iter22-fields-manager-360.png",
    prompt:
      "То же окно «Поля» на экране 360px. Вопросы: 1) влезают ли строки в экран (нет выхода за края)? 2) иконки не наезжают на текст? 3) кнопки низа видны целиком? Кратко.",
  },
  {
    file: "iter22-qr-dialog.png",
    prompt:
      "Диалог «QR-этикетка»: QR-код, под ним название и раздел, ниже подсказка, внизу кнопки «Закрыть» и «Печать». Вопросы: 1) QR-код отрисован целиком (не обрезан)? 2) текст рядом читается? 3) наложения? Кратко.",
  },
  {
    file: "iter22-qr-dialog-360.png",
    prompt:
      "Диалог «QR-этикетка» на 360px. Вопросы: 1) QR и подписи влезают в экран? 2) кнопки видны целиком? 3) наложения? Кратко.",
  },
  {
    file: "iter22-record-header-360-after.png",
    prompt:
      "Карточка записи на 360px, сверху справа кнопки «QR-этикетка», «Изменить», «Удалить» (могут занять две строки). Вопросы: 1) все кнопки ПОЛНОСТЬЮ в экране (не обрезаны правым краём)? 2) наезжают ли кнопки на заголовок или друг на друга? Кратко.",
  },
  {
    file: "iter22-scanner.png",
    prompt:
      "Экран сканера: три режима сверху и тёмная зона камеры с подсказкой и кнопкой. Вопросы: 1) подписи трёх режимов читаются целиком? 2) обрезки/наложения? Кратко.",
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

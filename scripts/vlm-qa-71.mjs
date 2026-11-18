#!/usr/bin/env node
/** Vision QA (iteration #71) — CSP-фикс smoke на прод standalone :3001:
 *  dashboard под nonce-CSP (как до фикса) + offline.html, отданный
 *  service worker'ом под его новым worker-scope CSP (default-src 'self'). */
import ZAI from "z-ai-web-dev-sdk";
import { readFileSync } from "node:fs";

const DIR = "scripts";

const CHECKS = [
  {
    file: "iter71-dashboard.png",
    prompt:
      "Дашборд «Кладовая» (тёмная тема, десктоп 1440px): сайдбар слева с иконками и русскими пунктами, справа виджеты-плитки с числами и иконками, верхняя панель с аватаром. Вопросы: 1) страница полностью гидрирована и интерактивна (не «пустой каркас»)? 2) иконки отображаются (не битые глифы/пустые квадраты)? 3) наложения, обрезанный текст, мусор? Кратко по пунктам.",
  },
  {
    file: "iter71-offline.png",
    prompt:
      "Офлайн-страница приложения «Pantrify — офлайн» (тёмная тема): заголовок/иконка, короткий текст про отсутствие соединения, минималистичная вёрстка без внешних ресурсов. Вопросы: 1) страница офлайн-фолбэка отрисована (не браузерная ошибка про динозавров/«нет интернета»)? 2) текст читаем, ничего не обрезано/не наложено? 3) есть ли мусор/битые элементы? Кратко по пунктам.",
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

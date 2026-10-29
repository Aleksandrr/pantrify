#!/usr/bin/env node
/** Vision QA (iteration #53) — login screen surfaces: url+key mode, key mode
 *  (pinned server), English locale, mobile 360px, dark theme.
 *  Uses createVision (see docs/lib/z-ai-web-dev-sdk/gotchas.md). */
import ZAI from "z-ai-web-dev-sdk";
import { readFileSync } from "node:fs";

const DIR = "scripts";

const CHECKS = [
  {
    file: "iter53-login-urlkey-desktop.png",
    prompt:
      "Экран входа в приложение «Кладовая» (десктоп): логотип-полки, заголовок, карточка-форма с полями «Адрес сервера Grocy» и «Ключ API», кнопки «Войти» и «Демо Grocy (без ключа)», переключатель языка в углу. Вопросы: 1) форма отцентрирована и целая, оба поля с подписями видны? 2) наложения/обрезки/мусор? 3) тексты читаемы, ничего не вылезает за карточку? Кратко.",
  },
  {
    file: "iter53-login-english.png",
    prompt:
      "Login screen in English: heading 'Kladovaya', fields 'Grocy server address' and 'API key', buttons 'Sign in' and 'Grocy demo (no key)'. Questions: 1) all texts are in English (no Russian leftovers)? 2) layout intact, no overlaps/clipping? Briefly.",
  },
  {
    file: "iter53-login-keymode.png",
    prompt:
      "Экран входа с ЗАФИКСИРОВАННЫМ сервером: вместо поля адреса — строка «Сервер Grocy» с адресом https://demo.grocy.info и иконкой замка, поле «Ключ API», кнопка «Войти» (без кнопки демо). Вопросы: 1) строка сервера с адресом видна и обрезана аккуратно? 2) поля адреса НЕТ (только ключ)? 3) наложения/обрезки? Кратко.",
  },
  {
    file: "iter53-login-mobile.png",
    prompt:
      "Мобильный (360px) экран входа. Вопросы: 1) форма помещается в ширину экрана без горизонтальной прокрутки и обрезок? 2) подпись-подсказка под полем ключа читаема, не вылезает за края? 3) наложения? Кратко.",
  },
  {
    file: "iter53-login-dark.png",
    prompt:
      "Экран входа в тёмной теме. Вопросы: 1) тёмный фон и светлая карточка-форма корректны (не инвертирован ли текст, не чёрное-на-чёрном)? 2) логотип и кнопки различимы? 3) наложения/обрезки? Кратко.",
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
  if (/VLM ERROR/i.test(text)) failures += 1;
}
console.log(`\nVision QA done, ${failures} VLM failures.`);

#!/usr/bin/env node
/** Vision QA (iteration #66) — custom asset record import dialog (XLSX/CSV):
 *  ru preview desktop, ru result, en preview desktop, ru mobile 390px,
 *  imported record card mobile. */
import ZAI from "z-ai-web-dev-sdk";
import { readFileSync } from "node:fs";

const DIR = "scripts";

const CHECKS = [
  {
    file: "iter66-import-preview.png",
    prompt:
      "Диалог «Импорт записей из XLSX / CSV» (тёмная тема, десктоп): заголовок с иконкой, подсказка про распознавание колонок, кнопка с именем файла, строка итогов «Строк: 4 · новых: 1 · дублей: 2 · ошибок: 1», две серые строки-уведомления про пропущенные колонки, список из 4 строк с пилюлями статусов (дубль/новая/ошибка/дубль), у строки «Вилка» под ней красная строка ошибки валидации. Вопросы: 1) пилюли статусов не наезжают на названия строк? 2) текст ошибки «Поле «Количество»: «abc» — не число …и ещё 1 ошибка» виден полностью? 3) диалог не обрезан по краям, скролл внутри списка аккуратный? 4) внизу кнопки «Закрыть» и «Импортировать 1 запись» (акцентная)? 5) другой мусор/кривизна? Кратко по пунктам.",
  },
  {
    file: "iter66-import-done.png",
    prompt:
      "Тот же диалог после импорта (тёмная тема, десктоп): появился пунктирный блок результата «Импортировано: 1, пропущено: 3», кнопка импорта задизейблена. Вопросы: 1) блок результата читаем и не наезжает на список? 2) список строк и пилюли статусов без наложений? 3) другой мусор/кривизна? Кратко.",
  },
  {
    file: "iter66-import-en.png",
    prompt:
      "Import records dialog in English (dark desktop): summary «Rows: 4 · new: 0 · duplicates: 3 · errors: 1», notices about skipped columns, list of 4 rows (Нож/Ложка/Вилка/Ложка) with status pills, «Import 0 records» button disabled. Questions: 1) are all texts fully in English except record names (Нож, Ложка, Вилка are data)? 2) any overlaps, clipped text or misalignment? 3) is the disabled state of the import button visually clear? Brief answers.",
  },
  {
    file: "iter66-import-mobile.png",
    prompt:
      "Диалог импорта записей на мобильном 390px (тёмная тема). Вопросы: 1) заголовок и подсказка не обрезаны? 2) строки списка и пилюли статусов помещаются, названия не вылезают за экран? 3) горизонтальной прокрутки или наложений не видно? 4) кнопки внизу доступны? Кратко по пунктам.",
  },
  {
    file: "iter66-record-mobile.png",
    prompt:
      "Карточка импортированной записи «Ложка» на мобильном 390px (тёмная тема): плитки полей (Название, Количество, Стоимость «49,90 $», Дата покупки, Расходник «Нет», Место «Гараж», Фото «—»). Вопросы: 1) плитки в 2 колонки, подписи и значения читаемы, ничего не обрезано? 2) деньги отображаются со знаком валюты? 3) наложения/мусор? Кратко.",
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

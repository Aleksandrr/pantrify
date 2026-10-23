#!/usr/bin/env node
/** Vision QA (iteration #31) — DOMPurify sanitization touches RichText
 *  (chore/equipment/battery descriptions) and RecipeDetail descriptions.
 *  Focus: descriptions render as readable formatted text — no raw HTML tags
 *  visible, formatting (headings/lists/bold) preserved, no broken/empty blocks.
 *  Uses createVision (see docs/lib/z-ai-web-dev-sdk/gotchas.md). */
import ZAI from "z-ai-web-dev-sdk";
import { readFileSync } from "node:fs";

const DIR = "docs/project/vision-qa-31";

const CHECKS = [
  {
    file: "01-desktop-recipes-list.png",
    prompt:
      "Список рецептов, десктоп. Вопросы: 1) список рецептов с названиями/картинками отрисован? 2) сырые HTML-теги (вроде <p>, <h1>) видны где-то как текст? 3) наложения/обрезки? Кратко.",
  },
  {
    file: "02-desktop-recipe-detail.png",
    prompt:
      "Карточка рецепта (Pizza), секция «Приготовление» с отформатированным описанием. Вопросы: 1) описание — читаемый отформатированный текст (заголовки/абзацы), а не сырые HTML-теги на экране? 2) блок описания не пустой и не «битый» (нет пустых квадратов)? 3) вёрстка секций не поехала, наложений/обрезок нет? Кратко.",
  },
  {
    file: "03-desktop-chores.png",
    prompt:
      "Список дел хозяйства. Вопросы: 1) строки дел с бейджами расписания читаются? 2) сырые HTML-теги где-то видны как текст? 3) наложения/обрезки? Кратко.",
  },
  {
    file: "04-desktop-chore-detail.png",
    prompt:
      "Карточка дела (Clean the litter box) с журналом выполнений. Вопросы: 1) карточка отрисована целиком (заголовок, детали, журнал)? 2) если есть описание — это читаемый текст, а не сырые HTML-теги? 3) пустые/битые блоки, наложения/обрезки? Кратко.",
  },
  {
    file: "05-desktop-equipment.png",
    prompt:
      "Вкладка оборудования (Хозяйство). Вопросы: 1) карточки/строки оборудования с названиями отрисованы? 2) описания (если видны) — читаемый текст, не сырые HTML-теги? 3) наложения/обрезки? Кратко.",
  },
  {
    file: "06-desktop-battery-detail.png",
    prompt:
      "Вкладка батарей или карточка батареи. Вопросы: 1) элементы списка/карточка батарей отрисованы? 2) описания (если есть) — читаемый текст, не HTML-теги? 3) наложения/обрезки? Кратко.",
  },
  {
    file: "07-mobile-recipe-detail.png",
    prompt:
      "Мобильная (390px) карточка рецепта. Вопросы: 1) описание «Приготовления» — читаемый текст без сырых HTML-тегов? 2) контент не вылезает за края вьюпорта, наложений на нижнюю навигацию нет? 3) пустые/битые блоки? Кратко.",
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
    (/сыры[е|х] HTML|HTML-теги видны|теги .{0,12}видны как текст|пустые квадраты|битые глифы|наложени|обрезан|обрезк|выходит за|перекрывает|не отрисован/i.test(text)) &&
    !/нет наложений|без наложений|без обрезок|не обрезан|нет обрез|не выходят|нет пустых|нет битых|без пустых|без сырых|наложени\w*[^.]{0,45}(?:нет|отсутствуют|не наблюдается)|обрезк\w*[^.]{0,45}(?:нет|отсутствуют|не наблюдается)|перекрыва\w*[^.]{0,40}(?:нет|отсутствуют)|перекрыва\w*[^.]{0,60}модальн|наложени\w*[^.]{0,60}модальн|затемняющ\w*\s+наложени|теги .{0,20}не видны|HTML.{0,20}не видн|не сырые/i.test(text);
  if (errored || bad) {
    failures += 1;
    console.log(errored ? ">>> VLM UNAVAILABLE" : ">>> FINDING — needs review");
  } else {
    console.log(">>> OK");
  }
}
console.log(`\nVLM checks: ${CHECKS.length - failures}/${CHECKS.length} clean`);
process.exit(failures > 0 ? 1 : 0);

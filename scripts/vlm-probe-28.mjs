#!/usr/bin/env node
/** Минимальная проба VLM-API: принимает ли messages.content с image_url
 *  (в итерации #27 был 400 "недопустимый type у messages.content"). */
import ZAI from "z-ai-web-dev-sdk";
import { readFileSync } from "node:fs";

const image = readFileSync("docs/project/vision-qa-27/08-mobile-shopping.png");
const zai = await ZAI.create();
try {
  const completion = await zai.chat.completions.createVision({
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: "Опиши одним предложением, что на скриншоте." },
          {
            type: "image_url",
            image_url: { url: `data:image/png;base64,${image.toString("base64")}` },
          },
        ],
      },
    ],
    thinking: { type: "disabled" },
  });
  console.log("PROBE OK:", completion.choices[0]?.message?.content ?? "(empty)");
} catch (error) {
  console.log("PROBE FAIL:", String(error));
  process.exit(1);
}

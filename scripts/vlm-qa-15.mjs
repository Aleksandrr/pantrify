import ZAI from 'z-ai-web-dev-sdk';
import fs from 'node:fs';

// Проверка 6-го источника «Гарантии» (итерация #15) на живых скриншотах.
const shots = [
  ['19-desktop-calendar-october.png', 'Календарь, октябрь 2026, десктоп: чипы источников (Склад/Задачи/Дела/Батарейки/План питания/Гарантии), сетка месяца; 1 ноября (серо-серый день соседнего месяца) должно быть событие гарантии «Набор ножей — Кухня, верхний ящик» с фиолетовой точкой/полосой'],
  ['20-desktop-calendar-december.png', 'Календарь, декабрь 2026, десктоп: 15 декабря — событие гарантии «Мультиварка Redmond RMC-M90» (фиолетовый), чип «Гарантии 1» со счётчиком 1'],
  ['21-desktop-calendar-list.png', 'Календарь, вид «Список», декабрь 2026: хронологический список дня 15 декабря с событием «Мультиварка Redmond RMC-M90» (источник Гарантии)'],
];

const zai = await ZAI.create();
let clean = 0;
for (const [file, desc] of shots) {
  const b64 = fs.readFileSync(`docs/project/vision-qa-15/${file}`).toString('base64');
  const response = await zai.chat.completions.createVision({
    messages: [
      {
        role: 'user',
        content: [
          {
            type: 'text',
            text: `Строгий ревьюер UI. Скриншот: ${desc}. Вопросы: 1) есть ли чип «Гарантии» со счётчиком? 2) есть ли само событие гарантии (заголовок с названием вещи) в ожидаемом месте? 3) иконка щита на событии/чипе? 4) нет ли наложений/обрезок в этом месте? Ответь кратко по-русски: «ЧИСТО» если всё подтвердилось, иначе список проблем.`,
          },
          { type: 'image_url', image_url: { url: `data:image/png;base64,${b64}` } },
        ],
      },
    ],
    thinking: { type: 'disabled' },
  });
  const verdict = (response.choices[0]?.message?.content ?? '').trim();
  const ok = /ЧИСТО/i.test(verdict);
  if (ok) clean += 1;
  console.log(`── ${file}: ${ok ? 'ЧИСТО' : 'НАХОДКИ'}\n${verdict.slice(0, 500)}\n`);
}
console.log(`Итого: ${clean}/${shots.length}`);

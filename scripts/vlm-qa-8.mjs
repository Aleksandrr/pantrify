import ZAI from 'z-ai-web-dev-sdk';
import fs from 'node:fs';

const shots = [
  ['01-household-tabs.png', 'Вид «Дом» с пятью вкладками (Дела/Задачи/Батарейки/Оборудование/Календарь), открыт список дел'],
  ['02-calendar-month.png', 'Вкладка «Календарь»: месячная сетка с событиями 5 источников, чипы-фильтры со счётчиками, кнопки iCal'],
  ['03-calendar-day-dialog.png', 'Диалог «день» со списком всех событий дня'],
  ['04-calendar-dark.png', 'Календарь в тёмной теме'],
  ['05-chore-dialog-userfield.png', 'Карточка дела из календаря с полем «Зона»'],
  ['06-chore-form-userfields.png', 'Форма дела с секцией «Свои поля» (Зона)'],
  ['07-product-form-picture.png', 'Форма товара с блоком «Картинка» (превью, «Заменить», «Убрать»)'],
  ['08-recipe-detail-picture.png', 'Карточка рецепта с картинкой'],
  ['09-calendar-mobile.png', 'Календарь на мобиле 390px: агенда месяца'],
];

const zai = await ZAI.create();
for (const [file, desc] of shots) {
  const b64 = fs.readFileSync(`docs/project/vision-qa-8/${file}`).toString('base64');
  const response = await zai.chat.completions.createVision({
    messages: [
      {
        role: 'user',
        content: [
          {
            type: 'text',
            text: `Ты — строгий ревьюер UI домашнего склада (русский язык, дизайн-система: terracotta primary, oklch-палитра, скруглные карточки, аккуратные отступы). Скриншот: ${desc}. Проверь: 1) выравнивание и отступы; 2) читабельность текста (контраст, обрезки); 3) наложения/пересечения элементов; 4) консистентность стилей с современным зрелым продуктом. Ответь кратко по-русски: вердикт «ЧИСТО» или список конкретных проблем с координатами.`,
          },
          { type: 'image_url', image_url: { url: `data:image/png;base64,${b64}` } },
        ],
      },
    ],
    thinking: { type: 'disabled' },
  });
  const verdict = response.choices[0]?.message?.content ?? '(no answer)';
  console.log(`\n=== ${file} ===\n${verdict}`);
}

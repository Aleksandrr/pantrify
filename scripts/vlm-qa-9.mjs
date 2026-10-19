import ZAI from 'z-ai-web-dev-sdk';
import fs from 'node:fs';

const shots = [
  ['01-chores-rescheduled-badge.png', 'Обзор дел: строки со статусными бейджами, у одной строки мягкий бейдж «перенесено» рядом с бейджем срока'],
  ['02-chore-form-assignment.png', 'Форма дела: секция «Кому назначается» с селектом «По очереди (по алфавиту)», подсказкой и чипами-участниками (два выбраны, залиты primary)'],
  ['03-chore-detail-actions.png', 'Карточка дела: факты расписания, подвал с действиями «Перенести…», «Объединить…», «Изменить»'],
  ['04-reschedule-dialog.png', 'Диалог «Перенос выполнения»: поле даты, селект назначения, подсказка, кнопки Отмена/Сохранить'],
  ['05-merge-dialog.png', 'Диалог «Объединить дела»: селект «Поглотить (будет удалено)» с выбранным делом, предупреждение, кнопка «Объединить» (destructive)'],
  ['06-chore-form-assignment-dark.png', 'Форма дела в тёмной теме: секция «Кому назначается» с чипами участников'],
  ['07-chore-detail-mobile.png', 'Мобильная (390px) карточка дела: факты, действия в подвале переносятся строками'],
];

const zai = await ZAI.create();
for (const [file, desc] of shots) {
  const b64 = fs.readFileSync(`docs/project/vision-qa-9/${file}`).toString('base64');
  const response = await zai.chat.completions.createVision({
    messages: [
      {
        role: 'user',
        content: [
          {
            type: 'text',
            text: `Ты — строгий ревьюер UI домашнего склада (русский язык, дизайн-система: terracotta primary, oklch-палитра, скруглённые карточки, аккуратные отступы). Скриншот: ${desc}. Проверь: 1) выравнивание и отступы; 2) читабельность текста (контраст, обрезки); 3) наложения/пересечения элементов; 4) консистентность стилей с современным зрелым продуктом. Ответь кратко по-русски: вердикт «ЧИСТО» или список конкретных проблем с координатами.`,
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

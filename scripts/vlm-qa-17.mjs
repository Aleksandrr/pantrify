import ZAI from 'z-ai-web-dev-sdk';
import fs from 'node:fs';

// VLM-ревью мобильного UI, итерация #17 (тур «ДО» и «ПОСЛЕ»).
// Строгий ревьюер по чек-листу вкладок/диалогов/обрезок/целей тапа.
// Ответ — список проблем с указанием ГДЕ на экране, либо «ЧИСТО».
const dir = process.argv[2] ?? 'docs/project/vision-qa-17';
const out = process.argv[3] ?? `${dir}/VLM-FINDINGS.md`;

const shots = [
  ['01-mobile-dashboard.png', 'Мобильный дашборд 390px: секции виджетов в 2 колонки'],
  ['02-mobile-stock.png', 'Мобильный склад 390px: шапка с поиском/фильтрами, чипы-статусы, список товаров'],
  ['03-mobile-product.png', 'Мобильная карточка продукта 390px'],
  ['04-mobile-purchase-dialog.png', 'Мобильный диалог «Пополнить» 390px: форма количества/даты/цены'],
  ['05-mobile-shopping.png', 'Мобильные покупки 390px: прогресс, группы, позиции со степперами'],
  ['06-mobile-recipes.png', 'Мобильные рецепты 390px: вкладки Рецепты/План питания, сетка карточек'],
  ['07-mobile-household-chores.png', 'Мобильный блок «Дом», вкладка Дел 390px: полоса вкладок сверху, чипы, список дел'],
  ['08-mobile-household-tasks.png', 'Вкладка Задачи 390px'],
  ['09-mobile-household-batteries.png', 'Вкладка Батарейки 390px'],
  ['10-mobile-household-equipment.png', 'Вкладка Оборудование 390px'],
  ['11-mobile-calendar-month.png', 'Мобильный календарь 390px: компактная сетка месяца с точками, чипы источников, переключатель вида'],
  ['12-mobile-calendar-daycard.png', 'Мобильная карточка дня 390px: расписание с событиями'],
  ['13-mobile-assets-list.png', 'Мобильный список своих активов 390px: чипы-статусы, строки'],
  ['22-mobile-assets-record.png', 'Мобильный экран раздела активов 390px'],
  ['14-mobile-master.png', 'Мобильные справочники 390px: полоса вкладок (Товары/Места/Магазины/Группы/Единицы/Свои разделы/Свои поля)'],
  ['15-mobile-scanner.png', 'Мобильный сканер 390px'],
  ['16-mobile-settings.png', 'Мобильные настройки 390px: тематические вкладки'],
  ['17-mobile-history.png', 'Мобильный журнал 390px'],
  ['18-mobile-moresheet.png', 'Мобильная шторка «Ещё» 390px'],
  ['23-mobile-chore-dialog.png', 'Мобильный диалог создания дела 390px (длинная форма)'],
  ['31-narrow-master-tabs.png', 'Справочники на узком экране 360px: полоса из 7 вкладок'],
  ['32-narrow-settings-tabs.png', 'Настройки на узком экране 360px: полоса из 7 вкладок'],
  ['33-narrow-household-tabs.png', 'Блок «Дом» на узком экране 360px: полоса из 4 вкладок'],
  ['34-narrow-chore-dialog.png', 'Диалог создания дела на узком экране 360px'],
  ['41-desktop-master-tabs.png', 'Справочники на десктопе 1920px: полоса вкладок'],
  ['42-desktop-settings-tabs.png', 'Настройки на десктопе 1920px: полоса вкладок'],
];

const zai = await ZAI.create();
const findings = [];
for (const [file, desc] of shots) {
  const path = `${dir}/${file}`;
  if (!fs.existsSync(path)) {
    console.log(`── ${file}: ПРОПУЩЕН (нет файла)`);
    continue;
  }
  const b64 = fs.readFileSync(path).toString('base64');
  const response = await zai.chat.completions.createVision({
    messages: [
      {
        role: 'user',
        content: [
          {
            type: 'text',
            text: `Ты — жёсткий ревьюер мобильного UI/UX (iOS/Android-стандарты: цель тапа ≥44px, никакие элементы не обрезаются, текст читаем, вкладки не теснятся и не переносятся рваными рядами, контент не вылезает за экран). Скриншот: ${desc}. Найди ВСЕ дефекты, приоритет: 1) вкладки: переносятся ли в несколько рваных рядов, теснятся ли, влезают ли подписи, видна ли активная вкладка; 2) диалоги: помещается ли форма в экран, достижима ли кнопка сохранения, не обрезан ли низ; 3) переполнение/обрезка текста и элементов; 4) тесные/мелкие цели тапа; 5) виджеты, куда контент не влезает; 6) элементы за краем экрана или налезающие друг на друга; 7) нечитаемый контраст. Отвечай кратко по-русски списком проблем с указанием ГДЕ на экране; если проблем нет — одно слово «ЧИСТО».`,
          },
          { type: 'image_url', image_url: { url: `data:image/png;base64,${b64}` } },
        ],
      },
    ],
    thinking: { type: 'disabled' },
  });
  const verdict = (response.choices[0]?.message?.content ?? '').trim();
  const clean = /^ЧИСТО/i.test(verdict);
  console.log(`── ${file}: ${clean ? 'ЧИСТО' : 'НАХОДКИ'}`);
  if (!clean) {
    console.log(verdict.slice(0, 900));
    findings.push([file, verdict]);
  }
}

fs.writeFileSync(
  out,
  `# VLM-ревью мобильного UI — итерация #17 (${dir})\n\n${findings
    .map(([file, verdict]) => `## ${file}\n\n${verdict}\n`)
    .join('\n')}\n\nИтого экранов с находками: ${findings.length}/${shots.length}.\n`,
);
console.log(`\nИтого: ${shots.length - findings.length}/${shots.length} чисто; находок на ${findings.length} экранах`);

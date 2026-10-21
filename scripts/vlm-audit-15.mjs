import ZAI from 'z-ai-web-dev-sdk';
import fs from 'node:fs';

// Мобильный UI/UX-аудит (итерация #15): строгий ревьюер, ищем конкретные
// дефекты юзабилити на 390×844 — переполнения, обрезки, тесные цели тапа,
// кривые вкладки/виджеты, навигацию. Ответ — список проблем с координатным
// описанием (где на экране), либо «ЧИСТО».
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
  ['12-mobile-calendar-daycard.png', 'Мобильная карточка дня 390px: расписание с событиями, создание задачи'],
  ['13-mobile-assets-list.png', 'Мобильный список своих активов 390px: чипы-статусы, строки'],
  ['22-mobile-assets-record.png', 'Мобильная карточка записи актива 390px: данные, статус-бейдж, гарантия, история'],
  ['14-mobile-master.png', 'Мобильные справочники 390px: полоса вкладок (Товары/Места/Магазины/Группы/Единицы/Свои разделы/Свои поля)'],
  ['15-mobile-scanner.png', 'Мобильный сканер 390px'],
  ['16-mobile-settings.png', 'Мобильные настройки 390px: тематические вкладки'],
  ['17-mobile-history.png', 'Мобильный журнал 390px (на демо-стенде эндпоинт сломан — ошибка ожидаема)'],
  ['18-mobile-moresheet.png', 'Мобильная шторка «Ещё» 390px: нижний лист с навигацией'],
  ['23-mobile-chore-detail.png', 'Мобильный диалог дела 390px'],
  ['24-mobile-usermenu.png', 'Мобильное меню аккаунта 390px'],
  ['25-mobile-recipe-detail.png', 'Мобильная карточка рецепта 390px'],
];

const zai = await ZAI.create();
const findings = [];
for (const [file, desc] of shots) {
  const b64 = fs.readFileSync(`docs/project/vision-qa-15/${file}`).toString('base64');
  const response = await zai.chat.completions.createVision({
    messages: [
      {
        role: 'user',
        content: [
          {
            type: 'text',
            text: `Ты — жёсткий ревьюер мобильного UI/UX (iOS/Android-стандарты: цель тапа ≥44px, никакие элементы не обрезаются, текст читаем, вкладки не теснятся, контент не вылезает за экран). Скриншот: ${desc}. Найди ВСЕ дефекты: 1) переполнение/обрезка текста и элементов; 2) тесные/мелкие цели тапа; 3) тесные вкладки/чипы (влезает ли подпись); 4) виджеты, куда контент не влезает; 5) кривые отступы/выравнивание; 6) нечитаемый контраст; 7) элементы, уехавшие за край экрана или налезающие друг на друга; 8) неудобные для пальца решения (мелкие контролы внизу, далёкие от большого пальца). Отвечай кратко по-русски списком проблем с указанием ГДЕ на экране; если проблем нет — одно слово «ЧИСТО».`,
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
  'docs/project/vision-qa-15/VLM-FINDINGS.md',
  `# VLM-аудит мобильного UI (390×844) — сырые вердикты\n\n${findings
    .map(([file, verdict]) => `## ${file}\n\n${verdict}\n`)
    .join('\n')}\n\nИтого экранов с находками: ${findings.length}/${shots.length}.\n`,
);
console.log(`\nИтого: ${shots.length - findings.length}/${shots.length} чисто; находок на ${findings.length} экранах`);

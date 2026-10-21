import ZAI from 'z-ai-web-dev-sdk';
import fs from 'node:fs';

// VLM-ревью итерации #18: настраиваемая нижняя панель (4 слота + «Ещё»),
// шторка из пула видов, вкладка «Навигация» в настройках, календарь без
// источника «Активы», сканер без FAB (режимные кнопки со стековыми подписями).
const dir = process.argv[2] ?? 'docs/project/vision-qa-18';
const out = process.argv[3] ?? `${dir}/VLM-FINDINGS.md`;

const shots = [
  ['01-mobile-stock-default-bar.png', 'Мобильный склад 390px: нижняя панель из 5 пунктов (Склад активна, Покупки, Рецепты, Дом, Ещё), БЕЗ круглой кнопки-фабрика в центре'],
  ['02-mobile-moresheet-default.png', 'Шторка «Ещё» 390px: список Обзор/Календарь/Сканер/Справочники + секция «Своё» со своими разделами'],
  ['03-mobile-scanner-modes.png', 'Мобильный сканер 390px: три кнопки режима (Списать/Пополнить/Карточка) — подписи должны быть ЦЕЛИКОМ, не обрезаны; нижняя панель с активной «Ещё»'],
  ['04-mobile-settings-navigation.png', 'Настройки 390px, вкладка «Навигация»: полоса из 8 вкладок настроек одним рядом, секция «Нижняя панель» с 4 селектами «Пункт 1..4», подсказка и кнопка «Сбросить»'],
  ['05-mobile-navigation-scanner-slot.png', 'Настройки → Навигация после выбора «Сканер» в Пункт 1: селектор 1 показывает «Сканер», нижняя панель на скриншоте — Сканер/Покупки/Рецепты/Дом/Ещё'],
  ['06-mobile-navigation-reset.png', 'Настройки → Навигация после сброса: 4 селекта вернулись к Склад/Покупки/Рецепты/Дом'],
  ['07-mobile-custom-bar.png', 'Дашборд 390px с кастомной панелью: Обзор (активна)/Сканер/Календарь/Справочники + Ещё — подписи целые, ничего не обрезано'],
  ['08-mobile-moresheet-custom.png', 'Шторка «Ещё» при кастомной панели: Склад/Покупки/Рецепты/Дом в списке шторки'],
  ['09-mobile-calendar-sources.png', 'Мобильный календарь 390px: чипы источников (Склад/Задачи/Дела/Батарейки/План питания/Гарантии) — чипа «Активы» быть НЕ должно'],
  ['10-narrow-custom-bar.png', 'Узкий экран 360px: панель Обзор/Сканер/Календарь/Справочники + Ещё — подписи влезают целиком'],
  ['11-narrow-settings-navigation.png', 'Узкий экран 360px: настройки, вкладка «Навигация» — полоса 8 вкладок скроллится одним рядом, селекты читаемы'],
  ['12-desktop-sidebar.png', 'Десктоп 1920px: классический сайдбар слева, НИЖНЕЙ панели на десктопе быть не должно'],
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
  console.log(`── ${file}: запрос…`);
  let verdict = '';
  try {
    const response = await zai.chat.completions.createVision({
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: `Ты — жёсткий ревьюер мобильного UI/UX (iOS/Android-стандарты: цель тапа ≥44px, ничего не обрезается, текст читаем, подписи вкладок и панели целые). Скриншот: ${desc}. Найди ВСЕ дефекты, приоритет: 1) нижняя панель: все ли подписи целые, ровная ли сетка, подсвечен ли активный пункт; 2) нет ли обрезанных подписей у кнопок режимов; 3) переполнение/обрезка текста и элементов, выход за край экрана; 4) тесные/мелкие цели тапа; 5) наложения элементов; 6) нечитаемый контраст; 7) мусорный/непереведённый текст. Отвечай кратко по-русски списком проблем с указанием ГДЕ на экране; если проблем нет — одно слово «ЧИСТО».`,
            },
            { type: 'image_url', image_url: { url: `data:image/png;base64,${b64}` } },
          ],
        },
      ],
      thinking: { type: 'disabled' },
    });
    verdict = (response.choices[0]?.message?.content ?? '').trim();
  } catch (error) {
    console.log(`  !! ошибка API: ${String(error).slice(0, 140)}`);
    findings.push([file, `ОШИБКА API: ${String(error).slice(0, 200)}`]);
    continue;
  }
  const clean = /^ЧИСТО/i.test(verdict);
  console.log(`── ${file}: ${clean ? 'ЧИСТО' : 'НАХОДКИ'}`);
  if (!clean) {
    console.log(verdict.slice(0, 900));
    findings.push([file, verdict]);
  }
}

fs.writeFileSync(
  out,
  `# VLM-ревью итерации #18 — настраиваемая панель (${dir})\n\n${findings
    .map(([file, verdict]) => `## ${file}\n\n${verdict}\n`)
    .join('\n')}\n\nИтого экранов с находками: ${findings.length}/${shots.length}.\n`,
);
console.log(`\nИтого: ${shots.length - findings.length}/${shots.length} чисто; находок на ${findings.length} экранах`);

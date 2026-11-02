#!/usr/bin/env node
/**
 * qa67-stand.mjs — QA stand for iteration #67 on demo.grocy.info (key «demo»,
 * same as cleanup-qa-leftovers.mjs; user data untouched — everything lives in
 * the throwaway entity «QA импорт 67»).
 *
 *   node scripts/qa67-stand.mjs setup    → entity + 9 fields + record «Нож»
 *   node scripts/qa67-stand.mjs check    → dump records + field values
 *   node scripts/qa67-stand.mjs cleanup  → remove everything (204s)
 *
 * The seed record carries BOTH a safe https link and a legacy javascript:
 * one — the live check that the record card renders hostile schemes inertly.
 */
const BASE = process.env.GROCY_BASE_URL ?? "https://demo.grocy.info";
const KEY = process.env.GROCY_API_KEY ?? "demo";
const ENTITY_NAME = "qa-import-67";

const api = async (path, method = "GET", body) => {
  const response = await fetch(`${BASE}/api/${path}`, {
    method,
    headers: { "GROCY-API-KEY": KEY, ...(body !== undefined ? { "Content-Type": "application/json" } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (!response.ok && response.status !== 204) {
    throw new Error(`${method} /${path} → ${response.status} ${await response.text()}`);
  }
  const text = await response.text();
  return text.length > 0 ? JSON.parse(text) : null;
};

const NOW = "2026-11-03 12:00:00";

const FIELDS = [
  ["nazvanie", "Название", "text-single-line", 1, null],
  ["primechanie", "Примечание", "text-multi-line", 0, null],
  ["kolichestvo", "Количество", "number-integral", 0, null],
  ["stoimost", "Стоимость", "number-currency", 0, null],
  ["data", "Дата", "date", 0, null],
  ["rashodnik", "Расходник", "checkbox", 0, null],
  ["ssylka", "Ссылка", "link", 0, null],
  ["ssylka_zag", "Ссылка с заголовком", "link-with-title", 0, null],
  ["foto", "Фото", "image", 0, null],
];

const setup = async () => {
  const existing = (await api("objects/userentities")).find((row) => row.name === ENTITY_NAME);
  if (existing !== undefined) {
    console.log(`already set up (entity id ${existing.id}) — run cleanup first`);
    return;
  }
  const entity = await api("objects/userentities", "POST", {
    name: ENTITY_NAME,
    caption: "QA импорт 67",
    description: "Стенд итерации #67: payload-импорт + обновление дублей",
    show_in_sidebar_menu: 1,
    icon_css_class: "fas fa-biohazard",
    row_created_timestamp: NOW,
  });
  const entityId = entity.created_object_id;
  const key = `userentity-${ENTITY_NAME}`;
  for (const [index, [name, caption, type, column, config]] of FIELDS.entries()) {
    await api("objects/userfields", "POST", {
      entity: key,
      name,
      caption,
      type,
      show_as_column_in_tables: column,
      row_created_timestamp: NOW,
      config,
      sort_number: index + 1,
      input_required: 0,
      default_value: null,
    });
  }
  const record = await api("objects/userobjects", "POST", {
    userentity_id: entityId,
    row_created_timestamp: NOW,
  });
  const recordId = record.created_object_id;
  await api(`userfields/${key}/${recordId}`, "PUT", {
    nazvanie: "Нож",
    kolichestvo: "2",
    stoimost: "100",
    data: "2026-10-01",
    rashodnik: "1",
    ssylka: "javascript:alert('старая-запись')",
    ssylka_zag: JSON.stringify({ title: "Рецепт", link: "https://example.com/recipe" }),
    primechanie: "исходная запись для дубли-обновления",
  });
  console.log(`setup: entity id ${entityId}, record id ${recordId} («Нож», с javascript:-ссылкой для проверки рендера)`);
};

const check = async () => {
  const entity = (await api("objects/userentities")).find((row) => row.name === ENTITY_NAME);
  if (entity === undefined) {
    console.log("no stand — run setup");
    return;
  }
  const objects = (await api("objects/userobjects")).filter((row) => row.userentity_id === entity.id);
  console.log(`entity id ${entity.id}, records: ${objects.length}`);
  for (const row of objects) {
    const values = await api(`userfields/userentity-${ENTITY_NAME}/${row.id}`);
    console.log(`  #${row.id}: ${JSON.stringify(values)}`);
  }
};

const cleanup = async () => {
  const entity = (await api("objects/userentities")).find((row) => row.name === ENTITY_NAME);
  if (entity === undefined) {
    console.log("— «QA импорт 67»: не найдена, пропуск");
    return;
  }
  const objects = (await api("objects/userobjects")).filter((row) => row.userentity_id === entity.id);
  for (const row of objects) await api(`objects/userobjects/${row.id}`, "DELETE");
  const defs = (await api("objects/userfields")).filter((row) => row.entity === `userentity-${ENTITY_NAME}`);
  for (const def of defs) await api(`objects/userfields/${def.id}`, "DELETE");
  await api(`objects/userentities/${entity.id}`, "DELETE");
  console.log(`— «QA импорт 67» (id ${entity.id}): ${objects.length} записей, ${defs.length} полей, сущность — удалены`);
};

const mode = process.argv[2] ?? "setup";
await { setup, check, cleanup }[mode]();

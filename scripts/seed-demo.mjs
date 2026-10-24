#!/usr/bin/env node
/**
 * seed-demo.mjs — наполняет demo.grocy.info русскими демо-данными «Кладовой».
 *
 * Идемпотентен: сущности сравниваются по имени, сток/список не дублируются.
 * Демо-стенд периодически сбрасывается — просто запустите скрипт снова:
 *   node scripts/seed-demo.mjs
 * Прямое подключение (не через BFF): демо работает без ключа; при необходимости
 * задайте GROCY_BASE_URL / GROCY_API_KEY.
 *
 * Валюта демо остаётся USD (демо не персистит /system/config) — цены числовые.
 */
import { readFile } from "node:fs/promises";

const BASE = (process.env.GROCY_BASE_URL ?? "https://demo.grocy.info").replace(/\/+$/, "");
const KEY = process.env.GROCY_API_KEY ?? "";

const api = async (path, method = "GET", body) => {
  const response = await fetch(`${BASE}/api/${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(KEY.length > 0 ? { "GROCY-API-KEY": KEY } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(`${method} ${path} → ${response.status}: ${text.slice(0, 200)}`);
  }
  if (method === "GET") return response.json();
  const text = await response.text();
  return text.length > 0 ? JSON.parse(text) : undefined;
};

/** Grocy всегда сериализует created_object_id строкой — приводим к числу. */
const createdId = (response) => Number(response.created_object_id);

const day = (offset) => {
  const date = new Date(Date.now() + offset * 24 * 60 * 60 * 1000);
  return date.toISOString().slice(0, 10);
};

const UNITS = [
  { name: "шт", name_plural: "шт" },
  { name: "упак.", name_plural: "упак." },
  { name: "кг", name_plural: "кг" },
  { name: "л", name_plural: "л" },
  { name: "бут.", name_plural: "бут." },
];

const LOCATIONS = [
  { name: "Холодильник", is_freezer: 0 },
  { name: "Морозильник", is_freezer: 1 },
  { name: "Кухня", is_freezer: 0 },
  { name: "Кладовка", is_freezer: 0 },
];

const GROUPS = [
  "Овощи и фрукты",
  "Молочное",
  "Мясо и рыба",
  "Выпечка",
  "Бакалея",
  "Напитки",
  "Бытовое",
];

const STORES = ["Пятёрочка", "Лента", "Магнит"];

/** name → { unit, plural, location, group, min, days, kcal, barcode, price } */
const PRODUCTS = {
  "Молоко 2,5% 1 л": { u: "л", loc: "Холодильник", g: "Молочное", min: 2, days: 7, kcal: 52, bc: "4600392500001", price: 89.9 },
  "Кефир 1% 950 мл": { u: "л", loc: "Холодильник", g: "Молочное", min: 1, days: 5, kcal: 40, bc: "4600392500018", price: 95.5 },
  "Сметана 20% 300 г": { u: "упак.", loc: "Холодильник", g: "Молочное", min: 1, days: 10, kcal: 204, bc: "4600392500025", price: 110 },
  "Творог 5% 200 г": { u: "упак.", loc: "Холодильник", g: "Молочное", min: 1, days: 5, kcal: 121, bc: "4600392500032", price: 85 },
  "Сыр «Российский»": { u: "кг", loc: "Холодильник", g: "Молочное", min: 0.3, days: 30, kcal: 364, bc: "4600392500049", price: 740 },
  "Масло сливочное 82,5%": { u: "упак.", loc: "Холодильник", g: "Молочное", min: 1, days: 35, kcal: 748, bc: "4600392500056", price: 190 },
  "Яйца С1, 10 шт": { u: "упак.", loc: "Холодильник", g: "Бакалея", min: 1, days: 25, kcal: 157, bc: "4600392500063", price: 110 },
  "Хлеб бородинский": { u: "шт", loc: "Кухня", g: "Выпечка", min: 1, days: 4, kcal: 208, bc: "4600345000007", price: 55 },
  "Батон нарезной": { u: "шт", loc: "Кухня", g: "Выпечка", min: 1, days: 3, kcal: 260, bc: "4600345000014", price: 45 },
  "Гречка 900 г": { u: "упак.", loc: "Кладовка", g: "Бакалея", min: 1, days: 720, kcal: 343, bc: "4600345000021", price: 90 },
  "Рис длиннозёрный": { u: "упак.", loc: "Кладовка", g: "Бакалея", min: 1, days: 720, kcal: 360, bc: "4600345000038", price: 120 },
  "Макароны спагетти": { u: "упак.", loc: "Кладовка", g: "Бакалея", min: 2, days: 720, kcal: 350, bc: "4600345000045", price: 80 },
  "Мука пшеничная в/с": { u: "кг", loc: "Кладовка", g: "Бакалея", min: 1, days: 365, kcal: 334, bc: "4600345000052", price: 70 },
  "Сахар": { u: "кг", loc: "Кладовка", g: "Бакалея", min: 1, days: 1460, kcal: 387, bc: "4600345000069", price: 75 },
  "Соль": { u: "упак.", loc: "Кладовка", g: "Бакалея", min: 1, days: 3650, kcal: 0, bc: "4600345000076", price: 20 },
  "Масло подсолнечное 1 л": { u: "бут.", loc: "Кладовка", g: "Бакалея", min: 1, days: 540, kcal: 899, bc: "4600345000083", price: 130 },
  "Чай чёрный, 100 пак.": { u: "упак.", loc: "Кладовка", g: "Напитки", min: 1, days: 1095, kcal: 0, bc: "4600345000090", price: 150 },
  "Кофе молотый 250 г": { u: "упак.", loc: "Кладовка", g: "Напитки", min: 1, days: 540, kcal: 0, bc: "4600345000106", price: 320 },
  "Куриное филе": { u: "кг", loc: "Морозильник", g: "Мясо и рыба", min: 1, days: 180, kcal: 110, bc: "4600346000003", price: 350 },
  "Фарш «Домашний»": { u: "кг", loc: "Морозильник", g: "Мясо и рыба", min: 0.5, days: 180, kcal: 220, bc: "4600346000010", price: 380 },
  "Сёмга с/м": { u: "кг", loc: "Морозильник", g: "Мясо и рыба", min: 0, days: 240, kcal: 208, bc: "4600346000027", price: 1200 },
  "Помидоры": { u: "кг", loc: "Холодильник", g: "Овощи и фрукты", min: 0.5, days: 7, kcal: 20, bc: "4600347000001", price: 180 },
  "Огурцы": { u: "кг", loc: "Холодильник", g: "Овощи и фрукты", min: 0.5, days: 7, kcal: 15, bc: "4600347000018", price: 120 },
  "Картофель": { u: "кг", loc: "Кладовка", g: "Овощи и фрукты", min: 2, days: 60, kcal: 77, bc: "4600347000025", price: 40 },
  "Лук репчатый": { u: "кг", loc: "Кладовка", g: "Овощи и фрукты", min: 1, days: 90, kcal: 41, bc: "4600347000032", price: 35 },
  "Яблоки «Гала»": { u: "кг", loc: "Кухня", g: "Овощи и фрукты", min: 1, days: 30, kcal: 52, bc: "4600347000049", price: 130 },
  "Бананы": { u: "кг", loc: "Кухня", g: "Овощи и фрукты", min: 1, days: 5, kcal: 96, bc: "4600347000056", price: 100 },
  "Зубная паста": { u: "шт", loc: "Кладовка", g: "Бытовое", min: 1, days: 1095, kcal: 0, bc: "4600348000002", price: 160 },
  "Средство для мытья посуды": { u: "бут.", loc: "Кладовка", g: "Бытовое", min: 1, days: 1095, kcal: 0, bc: "4600348000019", price: 120 },
  "Порошок стиральный 3 кг": { u: "упак.", loc: "Кладовка", g: "Бытовое", min: 1, days: 1095, kcal: 0, bc: "4600348000026", price: 450 },
  "Бумага туалетная, 8 рул.": { u: "упак.", loc: "Кладовка", g: "Бытовое", min: 2, days: 3650, kcal: 0, bc: "4600348000033", price: 280 },
};

/** Покупки: name → { amount, daysToDue, priceFactor? } (null = без стока) */
const STOCK = {
  "Молоко 2,5% 1 л": { amount: 1, due: 4 }, // ниже минимума (2)
  "Кефир 1% 950 мл": { amount: 1, due: -2 }, // просрочен
  "Сметана 20% 300 г": { amount: 2, due: 6 },
  "Творог 5% 200 г": { amount: 1, due: 2 }, // скоро истекает
  "Сыр «Российский»": { amount: 0.4, due: 12 },
  "Масло сливочное 82,5%": { amount: 2, due: 20 },
  "Яйца С1, 10 шт": { amount: 2, due: 15 },
  "Хлеб бородинский": { amount: 1, due: 2 },
  "Батон нарезной": { amount: 1, due: 1 },
  "Гречка 900 г": { amount: 2, due: 300 },
  "Рис длиннозёрный": { amount: 1, due: 400 },
  "Макароны спагетти": { amount: 3, due: 365 },
  "Мука пшеничная в/с": { amount: 2, due: 150 },
  "Сахар": { amount: 3, due: 700 },
  "Соль": { amount: 1, due: 1000 },
  "Масло подсолнечное 1 л": { amount: 2, due: 250 },
  "Чай чёрный, 100 пак.": { amount: 1, due: 900 },
  "Кофе молотый 250 г": { amount: 1, due: 200 },
  "Куриное филе": { amount: 1.5, due: 90 },
  "Фарш «Домашний»": { amount: 1, due: 75 },
  "Сёмга с/м": { amount: 0.5, due: 120 },
  "Помидоры": { amount: 0.4, due: 3 }, // ниже минимума (0.5)
  "Огурцы": { amount: 1, due: 5 },
  "Картофель": { amount: 5, due: 40 },
  "Лук репчатый": { amount: 2, due: 60 },
  "Яблоки «Гала»": { amount: 1.5, due: 14 },
  "Бананы": { amount: 1, due: 3 },
  "Зубная паста": { amount: 1, due: 500 },
  "Средство для мытья посуды": { amount: 1, due: 500 },
  "Порошок стиральный 3 кг": { amount: 1, due: 500 },
  "Бумага туалетная, 8 рул.": { amount: 2, due: 1000 },
};

/** Позиции списка покупок: name → { amount, done } */
const SHOPPING = {
  "Молоко 2,5% 1 л": { amount: 2, done: false },
  "Хлеб бородинский": { amount: 1, done: false },
  "Бананы": { amount: 1, done: false },
  "Сыр «Российский»": { amount: 0.5, done: false },
  "Кофе молотый 250 г": { amount: 1, done: true },
  "Сахар": { amount: 1, done: true },
};
const SHOPPING_NOTE = "Специи для плова: зира, барбарис";

async function ensureList(entity) {
  const existing = await api(`objects/${entity}`);
  const byName = new Map(existing.map((row) => [String(row.name).toLowerCase(), row.id]));
  return {
    async id(name, extra = {}) {
      const key = name.toLowerCase();
      if (byName.has(key)) return byName.get(key);
      const created = await api(`objects/${entity}`, "POST", { name, ...extra });
      byName.set(key, createdId(created));
      return createdId(created);
    },
  };
}

async function main() {
  console.log(`Сид «Кладовой» → ${BASE}`);

  // Уборка: демо-данные должны быть полностью по-русски. Удаляем товары без
  // кириллицы в названии — сток/штрихкоды/позиции списков каскадятся (проверено).
  const allProducts = await api("objects/products");
  const english = allProducts.filter((p) => !/[а-яА-ЯёЁ]/.test(p.name));
  for (const p of english) {
    await api(`objects/products/${p.id}`, "DELETE");
  }
  console.log(`Уборка: удалено английских товаров ${english.length}`);

  // Англоязычные списки покупок — убираем вместе с их позициями
  // (демо сбрасывается периодически, поэтому чистим каждый запуск).
  // ВАЖНО: список по умолчанию (id 1) НЕ удаляем — Grocy адресует ему
  // add-not-fulfilled-products и авто-добавление ниже минимума после
  // consume (см. docs/lib/grocy/gotchas.md): переименовываем и чистим позиции.
  const allLists = await api("objects/shopping_lists");
  const allItems = await api("objects/shopping_list");
  const hasRussianDefaultName = allLists.some(
    (list) => list.id !== 1 && list.name === "Покупки",
  );
  for (const list of allLists) {
    if (list.id === 1) {
      // Если «Покупки» уже занята другим списком (стечение сбросов) — дефолтный
      // получает уточняющее имя, чтобы не плодить дубликаты.
      const target = hasRussianDefaultName ? "Покупки (основной)" : "Покупки";
      if (list.name !== target) {
        await api(`objects/shopping_lists/1`, "PUT", { name: target });
      }
      for (const item of allItems.filter((row) => row.shopping_list_id === 1)) {
        await api(`objects/shopping_list/${item.id}`, "DELETE");
      }
      continue;
    }
    if (/[а-яА-ЯёЁ]/.test(list.name)) continue;
    for (const item of allItems.filter((row) => row.shopping_list_id === list.id)) {
      await api(`objects/shopping_list/${item.id}`, "DELETE");
    }
    await api(`objects/shopping_lists/${list.id}`, "DELETE");
  }

  // Демо-сущность «exampleuserentity» со своими полями и записями — тоже
  // английский мусор: чистим, чтобы вкладка «Своё» была полностью русской.
  const entities = await api("objects/userentities");
  const exampleEntity = entities.find(
    (row) => !/[а-яА-ЯёЁ]/.test(row.caption) && !/[а-яА-ЯёЁ]/.test(row.name ?? ""),
  );
  if (exampleEntity !== undefined) {
    const objects = await api("objects/userobjects");
    for (const object of objects.filter((row) => row.userentity_id === exampleEntity.id)) {
      await api(`objects/userobjects/${object.id}`, "DELETE");
    }
    const fields = await api("objects/userfields");
    for (const field of fields.filter((row) => row.caption === "Тест")) {
      await api(`objects/userfields/${field.id}`, "DELETE");
      console.log("Уборка: удалено тестовое поле «Тест»");
    }
    for (const field of fields.filter((row) => row.entity === `userentity-${exampleEntity.name}`)) {
      await api(`objects/userfields/${field.id}`, "DELETE");
    }
    await api(`objects/userentities/${exampleEntity.id}`, "DELETE");
    console.log("Уборка: удалена демо-сущность exampleuserentity");
  }

  // ---- Вычистка гарантийного хардкода (итерация #41, 0.26.0) ----
  // Гарантии сняты с календаря в 0.19.0 по прямому решению человека («ты
  // захардкодил кастомный актив ведь»), но сид продолжал докладывать поле
  // «Гарантия до» оборудованию (наследие демо-сида 0.8.0), а стенд накопил
  // тестовые гарантийные поля своего раздела (живые проверки #38–#40) и
  // журнальные строки о них. Убираем всё идемпотентно.
  {
    const fields = await api("objects/userfields");
    const isWarrantyField = (row) =>
      (row.entity === "equipment" && (row.name === "warranty-until" || row.caption === "Гарантия до")) ||
      (row.entity === "userentity-home-inventory" && (row.name === "garantiya-do" || row.caption === "Гарантия до"));
    for (const field of fields.filter(isWarrantyField)) {
      await api(`objects/userfields/${field.id}`, "DELETE");
      console.log(`Уборка: удалено гарантийное поле ${field.entity}/${field.name} («${field.caption}»)`);
    }
    // Журнальные строки об удалённых гарантийных полях (сущности «journal-*»).
    const journals = entities.filter((row) => /^journal-\d+$/.test(row.name ?? ""));
    if (journals.length > 0) {
      const objects = await api("objects/userobjects");
      for (const journal of journals) {
        const journalKey = `userentity-${journal.name}`;
        for (const row of objects.filter((item) => item.userentity_id === journal.id)) {
          const values = await api(`userfields/${journalKey}/${row.id}`);
          if (values.field === "Гарантия до") {
            await api(`objects/userobjects/${row.id}`, "DELETE");
            console.log(`Уборка: удалена журнальная строка ${row.id} о гарантии`);
          }
        }
      }
    }
  }

  const units = await ensureList("quantity_units");
  const unitIds = {};
  for (const unit of UNITS) {
    unitIds[unit.name] = await units.id(unit.name, { name_plural: unit.name_plural });
  }
  console.log(`Единицы: ${Object.keys(unitIds).length}`);

  const locations = await ensureList("locations");
  const locationIds = {};
  for (const loc of LOCATIONS) {
    locationIds[loc.name] = await locations.id(loc.name, { is_freezer: loc.is_freezer });
  }
  console.log(`Локации: ${Object.keys(locationIds).length}`);

  const groups = await ensureList("product_groups");
  const groupIds = {};
  for (const name of GROUPS) {
    groupIds[name] = await groups.id(name);
  }
  console.log(`Группы: ${Object.keys(groupIds).length}`);

  const stores = await ensureList("shopping_locations");
  const storeIds = {};
  for (const name of STORES) {
    storeIds[name] = await stores.id(name);
  }
  console.log(`Магазины: ${STORES.length}`);

  const existingProducts = await api("objects/products");
  const byName = new Map(existingProducts.map((p) => [String(p.name).toLowerCase(), p.id]));
  const existingBarcodes = new Set((await api("objects/product_barcodes")).map((row) => String(row.barcode)));

  let createdProducts = 0;
  for (const [name, spec] of Object.entries(PRODUCTS)) {
    if (byName.has(name.toLowerCase())) continue;
    const created = await api("objects/products", "POST", {
      name,
      qu_id_stock: unitIds[spec.u],
      qu_id_purchase: unitIds[spec.u],
      location_id: locationIds[spec.loc],
      product_group_id: groupIds[spec.g],
      min_stock_amount: spec.min,
      default_best_before_days: spec.days,
      calories: spec.kcal,
      due_type: 1,
    });
    byName.set(name.toLowerCase(), createdId(created));
    createdProducts += 1;
    if (spec.bc !== undefined && !existingBarcodes.has(spec.bc)) {
      await api("objects/product_barcodes", "POST", {
        product_id: createdId(created),
        barcode: spec.bc,
      });
      existingBarcodes.add(spec.bc);
    }
  }
  console.log(`Товары: создано ${createdProducts}, всего ${byName.size}`);

  const stockRows = await api("stock");
  const inStock = new Set(stockRows.map((row) => row.product_id));
  let stockAdded = 0;
  let stockIndex = 0;
  for (const [name, spec] of Object.entries(STOCK)) {
    const productId = byName.get(name.toLowerCase());
    if (productId === undefined || inStock.has(productId)) continue;
    const price = PRODUCTS[name]?.price;
    await api(`stock/products/${productId}/add`, "POST", {
      amount: spec.amount,
      price,
      best_before_date: day(spec.due),
      purchased_date: day(0),
      // Итерация #39: круглый обход магазинов — свежий стенд сразу получает
      // покупки с shopping_location_id для разбивки расходов по магазинам.
      shopping_location_id: storeIds[STORES[stockIndex % STORES.length]],
    });
    stockAdded += 1;
    stockIndex += 1;
  }
  console.log(`Сток: пополнено ${stockAdded} позиций`);

  const lists = await api("objects/shopping_lists");
  let listId = lists.find((row) => row.name === "Покупки")?.id;
  if (listId === undefined) {
    listId = createdId(await api("objects/shopping_lists", "POST", { name: "Покупки" }));
  }
  // Построчная идемпотентность: демо-стенд периодически сбрасывает таблицу,
  // поэтому проверяем наличие каждой позиции, а не «список не пуст».
  const freshItems = () =>
    api("objects/shopping_list").then((rows) => rows.filter((row) => row.shopping_list_id === listId));
  let added = 0;
  for (const [name, spec] of Object.entries(SHOPPING)) {
    const productId = byName.get(name.toLowerCase());
    if (productId === undefined) continue;
    if ((await freshItems()).some((row) => row.product_id === productId)) continue;
    await api("stock/shoppinglist/add-product", "POST", {
      list_id: listId,
      product_id: productId,
      product_amount: spec.amount,
    });
    added += 1;
  }
  if (!(await freshItems()).some((row) => row.note === SHOPPING_NOTE)) {
    await api("objects/shopping_list", "POST", {
      shopping_list_id: listId,
      product_id: null,
      note: SHOPPING_NOTE,
      amount: 1,
      qu_id: null,
    });
    added += 1;
  }
  // Отметить купленные (done) у части позиций.
  for (const [name, spec] of Object.entries(SHOPPING)) {
    if (!spec.done) continue;
    const productId = byName.get(name.toLowerCase());
    const row = (await freshItems()).find((item) => item.product_id === productId);
    if (row !== undefined && row.done !== 1) {
      await api(`objects/shopping_list/${row.id}`, "PUT", { done: 1 });
    }
  }
  console.log(`Список «Покупки»: добавлено ${added} позиций`);

  // Вторая «покупка» — демонстрация нескольких параллельных походов.
  let tripId = lists.find((row) => row.name === "Поход в Ленту")?.id;
  if (tripId === undefined) {
    tripId = createdId(await api("objects/shopping_lists", "POST", { name: "Поход в Ленту" }));
  }
  const tripNames = ["Сыр «Российский»", "Молоко 3,2%", "Хлеб «Бородинский»"];
  for (const name of tripNames) {
    const productId = byName.get(name.toLowerCase());
    if (productId === undefined) continue;
    const exists = (await api("objects/shopping_list")).some(
      (row) => row.shopping_list_id === tripId && row.product_id === productId,
    );
    if (!exists) {
      await api("stock/shoppinglist/add-product", "POST", {
        list_id: tripId,
        product_id: productId,
        product_amount: 1,
      });
    }
  }
  console.log("Список «Поход в Ленту»: готов");

  // ---- Пользовательские поля (userfields) ----
  // ensureUserfield(entity, …): идемпотентная докладка определения поля;
  // caption — ключ уникальности в рамках сущности.
  const existingFields = await api("objects/userfields");
  const fieldByCaption = new Map(existingFields.map((row) => [`${row.entity}::${row.caption}`, row]));
  const ensureUserfield = async (entity, caption, name, type, extra = {}) => {
    const existing = fieldByCaption.get(`${entity}::${caption}`);
    if (existing !== undefined) {
      // Миграция 0.7.0: несуществовавший тип dropdown-list → нативный preset-list.
      if (existing.type === "dropdown-list" && type === "preset-list") {
        await api(`objects/userfields/${existing.id}`, "PUT", { type: "preset-list" });
        console.log(`Миграция поля «${caption}»: dropdown-list → preset-list`);
      }
      return existing.id;
    }
    const created = await api("objects/userfields", "POST", {
      entity,
      name,
      caption,
      type,
      show_as_column_in_tables: 1,
      ...extra,
    });
    return createdId(created);
  };
  await ensureUserfield("products", "Поставщик", "supplier", "text-single-line");
  await ensureUserfield("products", "Метка", "label", "preset-list", {
    config: "Своё\nФермерское\nАкция",
  });
  await ensureUserfield("products", "Где купить", "where-to-buy", "preset-checklist", {
    config: "Лента\nПятёрочка\nМаркет\nФермерский рынок",
  });
  const suppliers = {
    "Молоко 2,5% 1 л": { supplier: "Простоквашино", label: "Своё", "where-to-buy": "Лента,Пятёрочка" },
    "Сыр «Российский»": { supplier: "Сыроварня «Пармань»", label: "Фермерское", "where-to-buy": "Фермерский рынок" },
    "Кефир 1% 950 мл": { supplier: "Домик в деревне", label: "", "where-to-buy": "Лента" },
    "Сметана 20% 300 г": { supplier: "Экомол", label: "Акция", "where-to-buy": "Пятёрочка,Маркет" },
  };
  let filledFields = 0;
  for (const [name, values] of Object.entries(suppliers)) {
    const productId = byName.get(name.toLowerCase());
    if (productId === undefined) continue;
    await api(`userfields/products/${productId}`, "PUT", values);
    filledFields += 1;
  }
  console.log(`Поля товаров: заполнено ${filledFields}`);

  // ---- Своя сущность «Домашний инвентарь» с записями ----
  const entitiesList = await api("objects/userentities");
  const existingEntity = entitiesList.find((row) => row.caption === "Домашний инвентарь");
  let entityId = existingEntity?.id;
  if (entityId === undefined) {
    entityId = createdId(
      await api("objects/userentities", "POST", {
        name: "home-inventory",
        caption: "Домашний инвентарь",
        description: "Техника и вещи на учёте: где лежат и в каком состоянии",
        show_in_sidebar_menu: 1,
        icon_css_class: "fa-solid fa-box",
      }),
    );
  } else if (!existingEntity.icon_css_class) {
    // 0.10.0: иконка сущности в сайдбаре (маппинг fa-* → lucide).
    await api(`objects/userentities/${entityId}`, "PUT", { icon_css_class: "fa-solid fa-box" });
    console.log("Сущность «Домашний инвентарь»: добавлена иконка fa-box");
  }
  const entityFields = await api("objects/userfields");
  const hasPlace = entityFields.some((row) => row.entity === "userentity-home-inventory" && row.name === "place");
  if (!hasPlace) {
    await api("objects/userfields", "POST", {
      entity: "userentity-home-inventory",
      name: "place",
      caption: "Где лежит",
      type: "text-single-line",
      show_as_column_in_tables: 1,
    });
  }
  if (!entityFields.some((row) => row.entity === "userentity-home-inventory" && row.name === "state")) {
    await api("objects/userfields", "POST", {
      entity: "userentity-home-inventory",
      name: "state",
      caption: "Состояние",
      type: "preset-list",
      config: "Отлично\nНорма\nЗаменить",
      show_as_column_in_tables: 1,
    });
  } else {
    // Миграция 0.7.0 на старых стендах (в т.ч. чистка тестовых значений).
    const state = entityFields.find(
      (row) => row.entity === "userentity-home-inventory" && row.name === "state",
    );
    if (state.type === "dropdown-list") {
      await api(`objects/userfields/${state.id}`, "PUT", { type: "preset-list" });
      console.log("Миграция поля «Состояние»: dropdown-list → preset-list");
    }
    const options = String(state.config ?? "")
      .split(/\r\n|\r|\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
    if (options.join("\n") !== "Отлично\nНорма\nЗаменить") {
      await api(`objects/userfields/${state.id}`, "PUT", {
        config: "Отлично\nНорма\nЗаменить",
      });
    }
  }
  if (!entityFields.some((row) => row.entity === "userentity-home-inventory" && row.name === "tags")) {
    await api("objects/userfields", "POST", {
      entity: "userentity-home-inventory",
      name: "tags",
      caption: "Метки",
      type: "preset-checklist",
      config: "Подарок\nЗастраховано\nНа гарантию\nПередать по наследству",
      show_as_column_in_tables: 0,
    });
  }
  const INVENTORY = [
    { place: "Кухня, верхний ящик", state: "Норма", title: "Набор ножей", tags: "На гарантию" },
    { place: "Кладовка, полка 2", state: "Заменить", title: "Пылесос Philips", tags: "" },
    { place: "Ванная, шкаф", state: "Отлично", title: "Фен Rowenta", tags: "Подарок,Застраховано" },
  ];
  const existingObjects = (await api("objects/userobjects")).filter(
    (object) => object.userentity_id === entityId,
  );
  // Значения записей не встроены в /objects/userobjects — читаем по одной.
  // Идемпотентность — по ПРЕФИКСУ первого поля (название записи до « — »):
  // место/статус могли уехать в UI (демо-стенд живой, правки журналируются),
  // дублировать запись из-за дрейфа нельзя. Заодно докладываем tags записям,
  // созданным до появления поля (0.7.0).
  const existingByTitle = new Map();
  for (const object of existingObjects) {
    const values = await api(`userfields/userentity-home-inventory/${object.id}`);
    const place = String(values.place ?? "");
    const title = place.includes(" — ") ? place.split(" — ")[0] : place;
    if (title.length > 0 && !existingByTitle.has(title)) {
      existingByTitle.set(title, { object, values });
    }
  }
  let createdObjects = 0;
  let taggedObjects = 0;
  for (const row of INVENTORY) {
    const place = `${row.title} — ${row.place}`;
    const existing = existingByTitle.get(row.title);
    if (existing === undefined) {
      const created = await api("objects/userobjects", "POST", { userentity_id: entityId });
      await api(`userfields/userentity-home-inventory/${createdId(created)}`, "PUT", {
        place,
        state: row.state,
        tags: row.tags,
      });
      createdObjects += 1;
    } else if (existing.values.tags === undefined || existing.values.tags === null) {
      await api(`userfields/userentity-home-inventory/${existing.object.id}`, "PUT", {
        tags: row.tags,
      });
      taggedObjects += 1;
    }
  }
  console.log(`Свои записи: создано ${createdObjects}, помечено ${taggedObjects}`);

  // ---- Рецепты: уборка английских и русские с ингредиентами ----
  const allRecipes = await api("objects/recipes");
  const allPositions = await api("objects/recipes_pos");
  const russianRecipes = allRecipes.filter((r) => r.type === "normal" && /[а-яА-ЯёЁ]/.test(r.name));
  const russianRecipeIds = new Set(russianRecipes.map((r) => r.id));
  for (const recipe of allRecipes) {
    if (recipe.type !== "normal" || russianRecipeIds.has(recipe.id)) continue;
    for (const pos of allPositions.filter((row) => row.recipe_id === recipe.id)) {
      await api(`objects/recipes_pos/${pos.id}`, "DELETE");
    }
    await api(`objects/recipes/${recipe.id}`, "DELETE");
  }

  const RECIPES = [
    {
      name: "Курица с гречкой",
      servings: 4,
      description:
        "<p>Классика домашнего ужина.</p><ol><li>Филе нарезать кубиками, обжарить на масле 5–7 минут.</li><li>Добавить лук, готовить до мягкости.</li><li>Засыпать гречку, залить водой 1:2, посолить.</li><li>Тушить под крышкой 20 минут.</li></ol>",
      positions: [
        { product: "Куриное филе", amount: 0.6 },
        { product: "Гречка 900 г", amount: 1 },
        { product: "Лук репчатый", amount: 0.15 },
        { product: "Масло подсолнечное 1 л", amount: 0.05 },
      ],
    },
    {
      name: "Сырники",
      servings: 4,
      description:
        "<p>Подавать со сметаной и вареньем.</p><ol><li>Творог размять с яйцом и сахаром.</li><li>Добавить муку, сформировать шайбы.</li><li>Обвалять в муке, жарить по 3 минуты с каждой стороны.</li></ol>",
      positions: [
        { product: "Творог 5% 200 г", amount: 3 },
        { product: "Яйца С1, 10 шт", amount: 0.5 },
        { product: "Мука пшеничная в/с", amount: 0.15 },
        { product: "Сахар", amount: 0.05 },
        { product: "Масло сливочное 82,5%", amount: 0.05 },
      ],
    },
    {
      name: "Паста с сыром",
      servings: 3,
      description:
        "<p>Быстрый ужин на 15 минут.</p><ol><li>Отварить спагетти до al dente.</li><li>Смешать с маслом и тёртым сыром.</li><li>Посолить, поперчить.</li></ol>",
      positions: [
        { product: "Макароны спагетти", amount: 0.5 },
        { product: "Сыр «Российский»", amount: 0.1 },
        { product: "Масло сливочное 82,5%", amount: 0.05 },
      ],
    },
    {
      name: "Рис с овощами",
      servings: 4,
      description:
        "<p>Овощи можно менять по сезону.</p><ol><li>Рис отварить.</li><li>Овощи обжарить на масле 5 минут.</li><li>Смешать с рисом, прогреть 2 минуты.</li></ol>",
      positions: [
        { product: "Рис длиннозёрный", amount: 0.5 },
        { product: "Помидоры", amount: 0.2 },
        { product: "Огурцы", amount: 0.15 },
        { product: "Лук репчатый", amount: 0.1 },
        { product: "Масло подсолнечное 1 л", amount: 0.05 },
      ],
    },
    {
      name: "Сэндвич с сыром",
      servings: 2,
      description:
        "<p>Завтрак за 5 минут: хлеб, масло, сыр и свежий огурец.</p>",
      positions: [
        { product: "Хлеб бородинский", amount: 1 },
        { product: "Сыр «Российский»", amount: 0.1 },
        { product: "Масло сливочное 82,5%", amount: 0.05 },
        { product: "Огурцы", amount: 0.1 },
      ],
    },
  ];

  const recipeIdByName = new Map();
  let createdPositions = 0;
  // Свежий срез товаров: часть могла быть создана выше в этом же запуске.
  const productsNow = await api("objects/products");
  const productsNowById = new Map(productsNow.map((p) => [p.id, p]));
  for (const spec of RECIPES) {
    let recipe = russianRecipes.find((r) => r.name === spec.name);
    if (recipe === undefined) {
      const created = await api("objects/recipes", "POST", {
        name: spec.name,
        description: spec.description,
        base_servings: spec.servings,
        type: "normal",
      });
      recipe = { id: createdId(created) };
    } else if (recipe.base_servings !== spec.servings || recipe.description !== spec.description) {
      // Ремонт дрейфа демо-стенда (публичный инстанс правят и другие): сбитые
      // порции/описание известных рецептов возвращаются к спецификации сида.
      await api(`objects/recipes/${recipe.id}`, "PUT", {
        base_servings: spec.servings,
        description: spec.description,
      });
      console.log(`Рецепт «${spec.name}»: порции/описание возвращены к сиду (${recipe.base_servings} → ${spec.servings})`);
    }
    recipeIdByName.set(spec.name, recipe.id);
    const existingPositions = allPositions.filter((row) => row.recipe_id === recipe.id);
    if (existingPositions.length > 0) continue; // ингредиенты уже сидированы
    for (const pos of spec.positions) {
      const productId = byName.get(pos.product.toLowerCase());
      if (productId === undefined) continue;
      const productRow = productsNowById.get(productId);
      await api("objects/recipes_pos", "POST", {
        recipe_id: recipe.id,
        product_id: productId,
        amount: pos.amount,
        qu_id: productRow?.qu_id_stock,
      });
      createdPositions += 1;
    }
  }
  console.log(`Рецепты: ${russianRecipes.length} русских, позиций создано ${createdPositions}`);

  // ---- План питания: секции и записи текущей недели ----
  const SECTION_NAMES = ["Завтрак", "Обед", "Ужин"];
  const sectionIds = {};
  const ensureSection = async (name, sortNumber) => {
    const existing = (await api("objects/meal_plan_sections")).find((row) => row.name === name);
    if (existing !== undefined) return existing.id;
    return createdId(await api("objects/meal_plan_sections", "POST", { name, sort_number: sortNumber }));
  };
  for (const [index, name] of SECTION_NAMES.entries()) {
    sectionIds[name] = await ensureSection(name, (index + 1) * 10);
  }
  // Уборка: английские записи плана (рецепты/заметки/продукты без кириллицы).
  const mealPlanAll = await api("objects/meal_plan");
  const productsById = new Map(productsNow.map((p) => [p.id, p]));
  for (const entry of mealPlanAll) {
    const entryRussian =
      (entry.recipe_id !== null && russianRecipeIds.has(entry.recipe_id)) ||
      (entry.note !== null && /[а-яА-ЯёЁ]/.test(entry.note)) ||
      (entry.product_id !== null &&
        /[а-яА-ЯёЁ]/.test(productsById.get(entry.product_id)?.name ?? ""));
    if (!entryRussian) await api(`objects/meal_plan/${entry.id}`, "DELETE");
  }
  const sectionsFresh = await api("objects/meal_plan_sections");
  for (const section of sectionsFresh) {
    if (section.id === -1 || section.name === null) continue;
    if (/[а-яА-ЯёЁ]/.test(section.name)) continue;
    await api(`objects/meal_plan_sections/${section.id}`, "DELETE");
  }

  // Записи недели (понедельник текущей недели + смещения).
  const now = new Date();
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  const weekDay = (offset) => {
    const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + offset);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  const PLAN = [
    { day: 0, section: "Завтрак", recipe: "Сэндвич с сыром", servings: 2 },
    { day: 1, section: "Обед", recipe: "Курица с гречкой", servings: 4 },
    { day: 2, section: "Ужин", recipe: "Паста с сыром", servings: 3, done: true },
    { day: 3, section: "Обед", recipe: "Рис с овощами", servings: 4 },
    { day: 4, section: "Завтрак", recipe: "Сэндвич с сыром", servings: 2 },
    { day: 5, section: "Ужин", recipe: "Паста с сыром", servings: 3 },
    { day: 6, section: "Обед", recipe: "Курица с гречкой", servings: 4 },
    { day: 6, section: "Ужин", note: "Гости — купить пирожные и чай" },
  ];
  const mealPlanFresh = await api("objects/meal_plan");
  let plannedEntries = 0;
  for (const item of PLAN) {
    const day = weekDay(item.day);
    const recipeId = item.recipe !== undefined ? recipeIdByName.get(item.recipe) : undefined;
    const exists = mealPlanFresh.some((entry) => {
      if (entry.day !== day || entry.section_id !== sectionIds[item.section]) return false;
      if (recipeId !== undefined) return entry.recipe_id === recipeId;
      return entry.note !== null && item.note !== undefined && entry.note === item.note;
    });
    if (exists) continue;
    await api("objects/meal_plan", "POST", {
      day,
      type: recipeId !== undefined ? "recipe" : "note",
      ...(recipeId !== undefined
        ? { recipe_id: recipeId, recipe_servings: item.servings ?? 1 }
        : { note: item.note }),
      section_id: sectionIds[item.section],
      ...(item.done ? { done: 1 } : {}),
    });
    plannedEntries += 1;
  }
  console.log(`План питания: секции ${SECTION_NAMES.length}, записей добавлено ${plannedEntries}`);


  // ─── Бытовой блок: дела / задачи / батарейки / оборудование ────────────────
  // Уборка английских демо-данных (журналы/циклы каскадятся по FK).
  for (const [entity, order] of [
    ["tasks", 0],
    ["task_categories", 1],
    ["chores", 2],
    ["batteries", 3],
    ["equipment", 4],
  ]) {
    const rows = await api(`objects/${entity}`);
    const foreign = rows.filter((row) => !/[а-яА-ЯёЁ]/.test(row.name ?? ""));
    for (const row of foreign) {
      await api(`objects/${entity}/${row.id}`, "DELETE");
    }
    if (foreign.length > 0) console.log(`Уборка ${entity}: удалено ${foreign.length}`);
  }

  // Дела: name → { period_type, interval, config, day, start, tracked?[] }
  // start/tracked — смещения в днях от сегодня; состояния: просрочено/сегодня/скоро.
  // Состояния подобраны под SQL-вью chores_current (gotchas №25):
  // daily при tracked берёт ВРЕМЯ из start_date → для daily старт с " 00:00:00".
  const CHORES = [
    { name: "Вынести мусор", period: "daily", interval: 1, start: "-2dt" }, // просрочено (старт без отметок)
    { name: "Протереть пыль", period: "daily", interval: 3, start: "-1dt", tracked: [-9, -3] }, // сегодня
    { name: "Помыть пол", period: "weekly", interval: 1, config: "friday", start: -20, tracked: [-3] }, // скоро
    { name: "Сменить постельное белье", period: "weekly", interval: 2, config: "monday", start: -30, tracked: [-7] }, // запланировано
    { name: "Помыть окна", period: "monthly", interval: 2, day: 15, start: -45, tracked: [-40] }, // запланировано
    { name: "Проверить аптечку", period: "yearly", interval: 1, start: -300, tracked: [-300] }, // запланировано
    { name: "Разобрать кладовку", period: "manually" }, // без расписания
  ];
  const existingChores = await api("objects/chores");
  const choreIdByName = new Map(existingChores.map((row) => [row.name, row.id]));
  for (const chore of CHORES) {
    const body = {
      name: chore.name,
      period_type: chore.period,
      period_interval: chore.interval ?? 1,
      period_config: chore.config ?? null,
      period_days: chore.day ?? null,
      track_date_only: 1,
      rollover: 0,
      active: 1,
      ...(chore.start !== undefined
        ? {
            start_date:
              typeof chore.start === "string" && chore.start.endsWith("dt")
                ? `${day(Number(chore.start.slice(0, -2)))} 00:00:00`
                : day(chore.start),
          }
        : {}),
    };
    if (choreIdByName.has(chore.name)) {
      await api(`objects/chores/${choreIdByName.get(chore.name)}`, "PUT", body);
    } else {
      const created = await api("objects/chores", "POST", body);
      choreIdByName.set(chore.name, createdId(created));
    }
    // Журнал выполнений в прошлое — детерминированное состояние демо.
    // chores_log/battery_charge_cycles — NoDelete-сущности (gotchas №26):
    // строки нельзя удалить через /objects. Но вью chores_current считает
    // MAX(tracked_time) только по undone=0 → «лишние» записи отменяем
    // (POST …/undo), они остаются в журнале помеченными «отменено».
    // track_date_only=1 усекает время отметки до 00:00:00 (ChoresService).
    const choreId = choreIdByName.get(chore.name);
    const wanted = new Set((chore.tracked ?? []).map((offset) => `${day(offset)} 00:00:00`));
    const log = await api(`objects/chores_log?query[]=chore_id=${choreId}&order=tracked_time:desc`);
    for (const row of log) {
      if (row.undone === 1) continue;
      if (wanted.has(row.tracked_time)) continue;
      await api(`chores/executions/${row.id}/undo`, "POST");
    }
    const logFresh = await api(`objects/chores_log?query[]=chore_id=${choreId}`);
    for (const offset of chore.tracked ?? []) {
      const when = `${day(offset)} 12:00:00`; // сервис усечёт до 00:00:00 сам
      if (logFresh.some((row) => row.undone === 0 && row.tracked_time === `${day(offset)} 00:00:00`)) continue;
      await api(`chores/${choreId}/execute`, "POST", { tracked_time: when });
    }
  }
  console.log(`Дела: ${CHORES.length} (расписания: ежедневно/еженедельно/ежемесячно/ежегодно/по необходимости)`);

  // Категории задач и задачи: name → { due (дни), category, done? }
  const TASK_CATEGORIES = ["Покупки", "Дом", "Здоровье", "Финансы"];
  const categoryEnsurer = await ensureList("task_categories");
  const categoryIds = {};
  for (const name of TASK_CATEGORIES) {
    categoryIds[name] = await categoryEnsurer.id(name);
  }
  const TASKS = [
    { name: "Купить фильтр для воды", due: -1, category: "Покупки" },
    { name: "Записаться к стоматологу", due: 0, category: "Здоровье" },
    { name: "Оплатить коммуналку до 25-го", due: 3, category: "Финансы" },
    { name: "Сдать куртку в химчистку", due: null, category: "Дом" },
    { name: "Забрать посылку с почты", due: -4, category: null, done: -2 },
    { name: "Продлить подписку на музыку", due: 9, category: "Финансы" },
  ];
  const existingTasks = await api("objects/tasks");
  const taskIdByName = new Map(existingTasks.map((row) => [row.name, row.id]));
  for (const task of TASKS) {
    const body = {
      name: task.name,
      due_date: task.due === null ? null : day(task.due),
      category_id: task.category === null ? null : categoryIds[task.category] ?? null,
      assigned_to_user_id: null,
      ...(task.done !== undefined
        ? { done: 1, done_timestamp: `${day(task.done)} 15:30:00` }
        : {}),
    };
    if (taskIdByName.has(task.name)) {
      await api(`objects/tasks/${taskIdByName.get(task.name)}`, "PUT", body);
    } else {
      await api("objects/tasks", "POST", body);
    }
  }
  console.log(`Задачи: ${TASKS.length} (просроченная, на сегодня, выполненная)`);

  // Батарейки: name → { interval, usedIn, charged? (дни назад) }
  // Состояния: просрочена к зарядке / сегодня / скоро / запланировано.
  const BATTERIES = [
    { name: "АА пульт ТВ", interval: 30, usedIn: "Гостиная", charged: -40 }, // просрочено (10 дн)
    { name: "ААА беспроводная клавиатура", interval: 60, usedIn: "Кабинет", charged: 0 }, // сегодня
    { name: "АА кухонный термометр", interval: 90, usedIn: "Кухня", charged: -85 }, // скоро (5 дн)
    { name: "Крона дымовый извещатель", interval: 180, usedIn: "Коридор", charged: -180 }, // сегодня
  ];
  const existingBatteries = await api("objects/batteries");
  const batteryIdByName = new Map(existingBatteries.map((row) => [row.name, row.id]));
  for (const battery of BATTERIES) {
    const body = {
      name: battery.name,
      used_in: battery.usedIn,
      charge_interval_days: battery.interval,
      active: 1,
    };
    if (batteryIdByName.has(battery.name)) {
      await api(`objects/batteries/${batteryIdByName.get(battery.name)}`, "PUT", body);
    } else {
      const created = await api("objects/batteries", "POST", body);
      batteryIdByName.set(battery.name, createdId(created));
    }
    if (battery.charged !== undefined) {
      const batteryId = batteryIdByName.get(battery.name);
      const when = `${day(battery.charged)} ${battery.charged === 0 ? "07:00:00" : "12:00:00"}`;
      // Вью batteries_current берёт MAX(tracked_time) по undone=0 → все лишние
      // активные циклы отменяем (undo), целевой пишем/оставляем.
      const cycles = await api(`objects/battery_charge_cycles?query[]=battery_id=${batteryId}&order=tracked_time:desc`);
      for (const row of cycles) {
        if (row.undone === 1) continue;
        if (row.tracked_time === when) continue;
        await api(`batteries/charge-cycles/${row.id}/undo`, "POST");
      }
      const cyclesFresh = await api(`objects/battery_charge_cycles?query[]=battery_id=${batteryId}`);
      if (!cyclesFresh.some((row) => row.undone === 0 && row.tracked_time === when)) {
        await api(`batteries/${batteryId}/charge`, "POST", { tracked_time: when });
      }
    }
  }
  console.log(`Батарейки: ${BATTERIES.length} (просрочена к зарядке, заряжена сегодня)`);

  // Оборудование: описание (HTML у пылесоса), мануал — маленький PDF для одного.
  const EQUIPMENT = [
    {
      name: "Пылесос Dyson V8",
      description: "<p>Мойка фильтра — раз в месяц, полная сушка 24 часа.</p><p>Зарядная станция — у входа.</p>",
      manual: "dyson-v8-manual.pdf",
    },
    {
      name: "Мультиварка Redmond RMC-M90",
      description: "Режим «Тушение» — 2 часа. Прокладку крышки менять раз в год.",
    },
    {
      name: "Стиральная машина LG F1296",
      description: "Чистка фильтра насоса — раз в 2 месяца. Колоть на 800 оборотов.",
    },
  ];
  const existingEquipment = await api("objects/equipment");
  const equipmentIdByName = new Map(existingEquipment.map((row) => [row.name, row.id]));
  for (const item of EQUIPMENT) {
    const body = {
      name: item.name,
      description: item.description,
      instruction_manual_file_name: item.manual ?? null,
    };
    if (equipmentIdByName.has(item.name)) {
      await api(`objects/equipment/${equipmentIdByName.get(item.name)}`, "PUT", body);
    } else {
      await api("objects/equipment", "POST", body);
    }
  }

  // ---- Свои поля бытового блока (0.8.0) ----
  // Зона у дел, типоразмер у батареек, контекст у задач.
  // Гарантия у оборудования снята в итерации #41 — хардкодом быть не должно.
  await ensureUserfield("chores", "Зона", "zone", "preset-list", {
    config: "Кухня\nВанная\nГостиная\nПрихожая\nСпальня",
  });
  await ensureUserfield("batteries", "Типоразмер", "size", "preset-list", {
    config: "AA\nAAA\nC\nD\nКрона\nLi-ion",
  });
  await ensureUserfield("tasks", "Контекст", "context", "preset-list", {
    config: "Дом\nРабота\nУлица\nЗвонки",
  });
  const householdValues = [
    ["chores", choreIdByName, { "Вынести мусор": { zone: "Кухня" }, "Протереть пыль": { zone: "Гостиная" }, "Помыть пол": { zone: "Ванная" } }],
    ["batteries", batteryIdByName, { "АА пульт ТВ": { size: "AA" }, "ААА беспроводная клавиатура": { size: "AAA" }, "АА кухонный термометр": { size: "AA" }, "Крона дымовый извещатель": { size: "Крона" } }],
    ["tasks", taskIdByName, { "Оплатить коммуналку до 25-го": { context: "Дом" }, "Сдать куртку в химчистку": { context: "Улица" }, "Продлить подписку на музыку": { context: "Работа" } }],
  ];
  for (const [entity, ids, valuesByName] of householdValues) {
    for (const [name, values] of Object.entries(valuesByName)) {
      const id = ids.get(name);
      if (id === undefined) continue;
      await api(`userfields/${entity}/${id}`, "PUT", values);
    }
  }
  console.log("Свои поля быта: Зона/Типоразмер/Контекст (+значения)");

  // ---- Картинки: товар «Молоко» и рецепт «Сырники» (0.8.0) ----
  // Имя детерминированное → идемпотентная замена через DELETE + PUT сырыми
  // байтами (семантика PUT /files — fopen 'xb', замена только через удаление).
  const uploadPicture = async (group, fileName, filePath, entity, id) => {
    const b64 = Buffer.from(fileName, "utf8").toString("base64");
    const url = `${BASE}/api/files/${group}/${b64}`;
    const del = await fetch(url, { method: "DELETE" });
    void del; // 204 или 404 — оба допустимы
    const bytes = await readFile(filePath);
    const put = await fetch(url, {
      method: "PUT",
      headers: { "Content-Type": "image/png" },
      body: bytes,
    });
    if (!put.ok) {
      throw new Error(`PUT ${fileName} → ${put.status}: ${(await put.text()).slice(0, 200)}`);
    }
    await api(`objects/${entity}/${id}`, "PUT", { picture_file_name: fileName });
  };
  const milkId = byName.get("молоко 2,5% 1 л".toLowerCase());
  if (milkId !== undefined) {
    await uploadPicture("productpictures", "kladovaya-demo-milk.png", new URL("./assets/kladovaya-milk.png", import.meta.url), "products", milkId);
  }
  const syrnikiId = recipeIdByName.get("Сырники");
  if (syrnikiId !== undefined) {
    await uploadPicture("recipepictures", "kladovaya-demo-syrniki.png", new URL("./assets/kladovaya-syrniki.png", import.meta.url), "recipes", syrnikiId);
  }
  console.log("Картинки: молоко (товар) + сырники (рецепт)");

  // Мини-PDF для демонстрации ссылки «Открыть инструкцию» (латиница — Helvetica).
  // Имя файла в URL — base64 (проверено вживую: плейн-имя в PUT/DELETE — 400).
  const minimalPdf = `%PDF-1.4
1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj
2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj
3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj
4 0 obj << /Length 96 >> stream
BT /F1 16 Tf 72 770 Td (Dyson V8 - quick start guide) Tj 0 -24 Td (Demo manual for Kladovaya) Tj ET
endstream endobj
5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj
trailer << /Root 1 0 R /Size 6 >>
%%EOF`;
  // PUT /files пишет ТЕЛО ЗАПРОСА как есть (без JSON/base64-обёртки) и падает
  // «Error while creating file», если файл уже существует (fopen 'xb') →
  // сначала DELETE (файла может не быть — игнорируем), затем PUT сырыми байтами.
  const manualNameB64 = Buffer.from("dyson-v8-manual.pdf", "utf8").toString("base64");
  const manualUrl = `${BASE}/api/files/equipmentmanuals/${manualNameB64}`;
  const deleteResponse = await fetch(manualUrl, { method: "DELETE" });
  void deleteResponse; // 204 или 404 — оба допустимы
  const uploadResponse = await fetch(manualUrl, {
    method: "PUT",
    headers: { "Content-Type": "application/pdf" },
    body: Buffer.from(minimalPdf, "utf8"),
  });
  if (!uploadResponse.ok) {
    throw new Error(`PUT мануала → ${uploadResponse.status}: ${(await uploadResponse.text()).slice(0, 200)}`);
  }
  console.log(`Оборудование: ${EQUIPMENT.length} (HTML-описание, PDF-мануал у пылесоса)`);

  console.log("Готово. Откройте приложение — данные на русском.");
}

main().catch((error) => {
  console.error("Ошибка сида:", error.message);
  process.exitCode = 1;
});

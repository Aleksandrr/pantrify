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
      byName.set(key, created.created_object_id);
      return created.created_object_id;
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
  const allLists = await api("objects/shopping_lists");
  const allItems = await api("objects/shopping_list");
  for (const list of allLists) {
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
    for (const field of fields.filter((row) => row.entity === `userentity-${exampleEntity.name}`)) {
      await api(`objects/userfields/${field.id}`, "DELETE");
    }
    await api(`objects/userentities/${exampleEntity.id}`, "DELETE");
    console.log("Уборка: удалена демо-сущность exampleuserentity");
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
  for (const name of STORES) {
    await stores.id(name);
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
    byName.set(name.toLowerCase(), created.created_object_id);
    createdProducts += 1;
    if (spec.bc !== undefined && !existingBarcodes.has(spec.bc)) {
      await api("objects/product_barcodes", "POST", {
        product_id: created.created_object_id,
        barcode: spec.bc,
      });
      existingBarcodes.add(spec.bc);
    }
  }
  console.log(`Товары: создано ${createdProducts}, всего ${byName.size}`);

  const stockRows = await api("stock");
  const inStock = new Set(stockRows.map((row) => row.product_id));
  let stockAdded = 0;
  for (const [name, spec] of Object.entries(STOCK)) {
    const productId = byName.get(name.toLowerCase());
    if (productId === undefined || inStock.has(productId)) continue;
    const price = PRODUCTS[name]?.price;
    await api(`stock/products/${productId}/add`, "POST", {
      amount: spec.amount,
      price,
      best_before_date: day(spec.due),
      purchased_date: day(0),
    });
    stockAdded += 1;
  }
  console.log(`Сток: пополнено ${stockAdded} позиций`);

  const lists = await api("objects/shopping_lists");
  let listId = lists.find((row) => row.name === "Покупки")?.id;
  if (listId === undefined) {
    listId = (await api("objects/shopping_lists", "POST", { name: "Покупки" })).created_object_id;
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
    tripId = (await api("objects/shopping_lists", "POST", { name: "Поход в Ленту" })).created_object_id;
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

  // ---- Пользовательские поля (userfields) на товары ----
  const existingFields = await api("objects/userfields");
  const fieldByCaption = new Map(existingFields.map((row) => [row.caption, row]));
  const ensureUserfield = async (caption, name, type, extra = {}) => {
    const existing = fieldByCaption.get(caption);
    if (existing !== undefined) return existing.id;
    const created = await api("objects/userfields", "POST", {
      entity: "products",
      name,
      caption,
      type,
      show_as_column_in_tables: 1,
      ...extra,
    });
    return created.created_object_id;
  };
  await ensureUserfield("Поставщик", "supplier", "text-single-line");
  await ensureUserfield("Метка", "label", "dropdown-list", {
    config: "Своё\nФермерское\nАкция",
  });
  const suppliers = {
    "Молоко 2,5% 1 л": { supplier: "Простоквашино", label: "Своё" },
    "Сыр «Российский»": { supplier: "Сыроварня «Пармань»", label: "Фермерское" },
    "Кефир 1% 950 мл": { supplier: "Домик в деревне", label: "" },
    "Сметана 20% 300 г": { supplier: "Экомол", label: "Акция" },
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
  let entityId = (await api("objects/userentities")).find((row) => row.caption === "Домашний инвентарь")?.id;
  if (entityId === undefined) {
    entityId = (
      await api("objects/userentities", "POST", {
        name: "home-inventory",
        caption: "Домашний инвентарь",
        description: "Техника и вещи на учёте: где лежат и в каком состоянии",
        show_in_sidebar_menu: 1,
      })
    ).created_object_id;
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
    await api("objects/userfields", "POST", {
      entity: "userentity-home-inventory",
      name: "state",
      caption: "Состояние",
      type: "dropdown-list",
      config: "Отлично\nНорма\nЗаменить",
      show_as_column_in_tables: 1,
    });
  }
  const INVENTORY = [
    { place: "Кухня, верхний ящик", state: "Норма", title: "Набор ножей" },
    { place: "Кладовка, полка 2", state: "Заменить", title: "Пылесос Philips" },
    { place: "Ванная, шкаф", state: "Отлично", title: "Фен Rowenta" },
  ];
  const existingObjects = (await api("objects/userobjects")).filter(
    (object) => object.userentity_id === entityId,
  );
  // Значения записей не встроены в /objects/userobjects — читаем по одной,
  // идемпотентность по значению первого поля.
  const existingPlaces = new Set();
  for (const object of existingObjects) {
    const values = await api(`userfields/userentity-home-inventory/${object.id}`);
    if (values.place !== undefined) existingPlaces.add(String(values.place));
  }
  let createdObjects = 0;
  for (const row of INVENTORY) {
    const place = `${row.title} — ${row.place}`;
    if (existingPlaces.has(place)) continue;
    const created = await api("objects/userobjects", "POST", { userentity_id: entityId });
    await api(`userfields/userentity-home-inventory/${created.created_object_id}`, "PUT", {
      place,
      state: row.state,
    });
    createdObjects += 1;
  }
  console.log(`Свои записи: создано ${createdObjects}`);

  console.log("Готово. Откройте приложение — данные на русском.");
}

main().catch((error) => {
  console.error("Ошибка сида:", error.message);
  process.exitCode = 1;
});

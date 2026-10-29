#!/usr/bin/env node
// ZAP-52 — локальный мок Grocy-инстанса (RULES.md 7.3, максимальный профиль).
//
// Зачем: активный скан силы INSANE генерирует десятки тысяч запросов через
// BFF-прокси; направлять их на публичный demo.grocy.info неприемлемо.
// Мок принимает весь поток на 127.0.0.1:9201 — скан идёт на полной скорости,
// а предмет аудита (наш BFF/SSR-код) не меняется: ответы апстрима проходят
// через прокси как есть, находки в них были бы находками Grocy, не нашими.
//
// Метод-требование: НИКАКОЙ рефлексии запросных данных в ответах — иначе
// мок породил бы фейковые XSS-находки на пассивном проксировании.

import http from "node:http";
const PORT = Number(process.env.MOCK_PORT ?? 9201);

const now = () => new Date().toISOString().replace("T", " ").slice(0, 19);

const products = [
  { id: 1, name: "Молоко", location_id: 1, qu_id_stock: 2, qu_id_purchase: 2 },
  { id: 2, name: "Хлеб", location_id: 1, qu_id_stock: 1, qu_id_purchase: 1 },
  { id: 3, name: "Сыр", location_id: 2, qu_id_stock: 3, qu_id_purchase: 3 },
];
const locations = [
  { id: 1, name: "Холодильник", is_freezer: 0 },
  { id: 2, name: "Кухня", is_freezer: 0 },
];
const quantityUnits = [
  { id: 1, name: "Штука", name_plural: "Штуки" },
  { id: 2, name: "Литр", name_plural: "Литры" },
  { id: 3, name: "Грамм", name_plural: "Граммы" },
];
const chores = [
  { id: 1, name: "Уборка", period_type: "dynamic", period_days: 7, track_date_only: 1 },
  { id: 2, name: "Стирка", period_type: "manually", track_date_only: 1 },
];
const tasks = [
  { id: 1, name: "Купить корм", done: 0, due_date: now() },
  { id: 2, name: "Полить цветы", done: 1, due_date: now() },
];
const batteries = [{ id: 1, name: "АА", used_in: "Пульт" }];
const equipment = [{ id: 1, name: "Кофемашина" }];
const recipes = [{ id: 1, name: "Блины", desired_servings: 4 }];
const shoppingList = [{ id: 1, product_id: 1, amount: 2, note: "" }];
const userfields = [{ id: 1, entity: "products", name: "Срок годности", type: "date" }];
const userentities = [{ id: 1, name: "Активы", caption: "Дома" }];
const stockEntries = [
  { id: 1, product_id: 1, amount: 3, best_before_date: "2026-11-15", purchased_date: "2026-10-01" },
];

const routes = new Map([
  ["GET /api/system/info", { grocy_version: { Version: "4.5.0" }, php_version: "8.3.14" }],
  ["GET /api/system/config", { mode: "production", currency: "RUB", locale: "ru" }],
  ["GET /api/user/settings", { locale: "ru", auto_decimals: 0 }],
  ["GET /api/stock", products.map((p, i) => ({ product_id: p.id, amount: i + 2, amount_aggregated: i + 2, best_before_date: "2026-11-20", product: p }))],
  ["GET /api/stock/volatile", { due_products: [], expired_products: [], missing_products: [] }],
  ["GET /api/stock/entries", stockEntries],
  ["GET /api/objects/products", products],
  ["GET /api/objects/locations", locations],
  ["GET /api/objects/quantity_units", quantityUnits],
  ["GET /api/objects/quantity_unit_conversions", []],
  ["GET /api/objects/product_groups", []],
  ["GET /api/objects/product_barcodes", []],
  ["GET /api/objects/shopping_list", shoppingList],
  ["GET /api/objects/shopping_lists", [{ id: 1, name: "Покупки" }]],
  ["GET /api/objects/shopping_locations", []],
  ["GET /api/objects/stock_log", []],
  ["GET /api/objects/stock_entries", stockEntries],
  ["GET /api/objects/chores", chores],
  ["GET /api/objects/chores_log", []],
  ["GET /api/objects/batteries", batteries],
  ["GET /api/objects/battery_charge_cycles", []],
  ["GET /api/objects/equipment", equipment],
  ["GET /api/objects/recipes", recipes],
  ["GET /api/objects/recipes_pos", []],
  ["GET /api/objects/meal_plan", []],
  ["GET /api/objects/meal_plan_sections", []],
  ["GET /api/objects/userfields", userfields],
  ["GET /api/objects/userentities", userentities],
  ["GET /api/objects/userobjects", []],
  ["GET /api/objects/users", [{ id: 1, username: "demo", display_name: "Demo" }]],
  ["GET /api/chores", chores],
  ["GET /api/tasks", tasks],
  ["GET /api/batteries", batteries],
  ["GET /api/equipment", equipment],
  ["GET /api/recipes", recipes],
  ["GET /api/recipes/pos", []],
]);

const server = http.createServer((req, res) => {
  const method = req.method ?? "GET";
  const path = (req.url ?? "/").split("?")[0].replace(/\/+$/, "") || "/";
  const key = `${method} ${path}`;
  const hit = routes.get(key);
  if (hit !== undefined) {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify(hit));
    return;
  }
  // Grocy-семантика: мутации возвращают 204 без тела.
  if (method === "POST" || method === "PUT" || method === "DELETE") {
    req.resume();
    req.on("end", () => {
      res.writeHead(204, {});
      res.end();
    });
    return;
  }
  // Неизвестный GET: как Grocy — 404 с JSON-телом (без рефлексии).
  res.writeHead(404, { "content-type": "application/json" });
  res.end(JSON.stringify({ error_message: "Not found" }));
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`[mock-grocy] listening on 127.0.0.1:${PORT}, ${routes.size} routes`);
});

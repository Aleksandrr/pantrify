#!/usr/bin/env node
/**
 * iter59-repro.mjs — mock Grocy for reproducing the user's four reports:
 *   1) the custom-asset record form (new/edit) layout,
 *   2) the «Поля · N» button inside that modal,
 *   3) the record-card journal («История») on desktop vs mobile,
 *   4) GET /users/2/permissions -> 403 (non-admin API key) + CSP style-src.
 *
 * Standalone: node scripts/iter59-repro.mjs  (127.0.0.1:9999)
 * Every request is logged to stdout with a counter for the permissions endpoint.
 */
import { createServer } from "node:http";

const PORT = Number(process.env.MOCK_PORT ?? 9999);
const NOW = new Date().toISOString().slice(0, 19).replace("T", " ");

// ── the user's real section shape: «Кухонный инвентарь» ──────────────────────
const userentities = [
  {
    id: 5,
    name: "kuhonnyy-inventar",
    caption: "Кухонный инвентарь",
    description: null,
    show_in_sidebar_menu: 1,
    icon_css_class: "far fa-utensils",
    row_created_timestamp: "2026-08-01 10:00:00",
  },
  {
    id: 6,
    name: "journal-5",
    caption: "Журнал: Кухонный инвентарь",
    description: null,
    show_in_sidebar_menu: 0,
    icon_css_class: null,
    row_created_timestamp: "2026-08-01 10:00:01",
  },
];

const userfields = [
  {
    id: 71, entity: "userentity-kuhonnyy-inventar", name: "nazvanie",
    caption: "Название", type: "text-single-line", show_as_column_in_tables: 1,
    row_created_timestamp: NOW, config: null, sort_number: 1, input_required: 1, default_value: null,
  },
  {
    id: 72, entity: "userentity-kuhonnyy-inventar", name: "status",
    caption: "Статус", type: "preset-list", show_as_column_in_tables: 1,
    row_created_timestamp: NOW, config: "Активен\nВ ремонте\nСписан", sort_number: 2,
    input_required: 0, default_value: "Активен",
  },
  {
    id: 73, entity: "userentity-kuhonnyy-inventar", name: "data_pokupki",
    caption: "Дата покупки", type: "date", show_as_column_in_tables: 1,
    row_created_timestamp: NOW, config: null, sort_number: 3, input_required: 0, default_value: null,
  },
  {
    id: 74, entity: "userentity-kuhonnyy-inventar", name: "stoimost",
    caption: "Стоимость", type: "number-currency", show_as_column_in_tables: 0,
    row_created_timestamp: NOW, config: null, sort_number: 4, input_required: 0, default_value: null,
  },
  {
    id: 75, entity: "userentity-kuhonnyy-inventar", name: "kommentariy",
    caption: "Комментарий", type: "text-multi-line", show_as_column_in_tables: 0,
    row_created_timestamp: NOW, config: null, sort_number: 5, input_required: 0, default_value: null,
  },
  // journal entity fields (iteration #40 schema)
  { id: 81, entity: "userentity-journal-5", name: "asset_id", caption: "ID записи", type: "number-integral", show_as_column_in_tables: 1, row_created_timestamp: NOW, config: null, sort_number: 1, input_required: 0, default_value: null },
  { id: 82, entity: "userentity-journal-5", name: "field", caption: "Поле", type: "text-single-line", show_as_column_in_tables: 1, row_created_timestamp: NOW, config: null, sort_number: 2, input_required: 0, default_value: null },
  { id: 83, entity: "userentity-journal-5", name: "from_status", caption: "Было", type: "text-single-line", show_as_column_in_tables: 1, row_created_timestamp: NOW, config: null, sort_number: 3, input_required: 0, default_value: null },
  { id: 84, entity: "userentity-journal-5", name: "to_status", caption: "Стало", type: "text-single-line", show_as_column_in_tables: 1, row_created_timestamp: NOW, config: null, sort_number: 4, input_required: 0, default_value: null },
  { id: 85, entity: "userentity-journal-5", name: "comment", caption: "Комментарий", type: "text-multi-line", show_as_column_in_tables: 0, row_created_timestamp: NOW, config: null, sort_number: 5, input_required: 0, default_value: null },
  { id: 86, entity: "userentity-journal-5", name: "author", caption: "Автор", type: "text-single-line", show_as_column_in_tables: 1, row_created_timestamp: NOW, config: null, sort_number: 6, input_required: 0, default_value: null },
];

const userobjects = [
  { id: 101, userentity_id: 5, row_created_timestamp: "2026-10-01 12:00:00" },
  { id: 102, userentity_id: 5, row_created_timestamp: "2026-10-05 09:30:00" },
  // journal rows for record 101
  { id: 201, userentity_id: 6, row_created_timestamp: "2026-10-02 08:00:00" },
  { id: 202, userentity_id: 6, row_created_timestamp: "2026-10-20 21:00:00" },
];

const userfieldValues = {
  "userentity-kuhonnyy-inventar": {
    101: { nazvanie: "Чайник электрический Bosch", status: "В ремонте", data_pokupki: "2026-10-01", stoimost: "3499", kommentariy: "Перестал выключаться автоматически" },
    102: { nazvanie: "Нож шефский Victorinox", status: "Активен", data_pokupki: "2026-10-05", stoimost: "4200", kommentariy: "" },
  },
  "userentity-journal-5": {
    201: { asset_id: "101", field: "", from_status: "Активен", to_status: "В ремонте", comment: "Отдан в ремонт по гарантии", author: "Alir" },
    202: { asset_id: "101", field: "kommentariy", from_status: "", to_status: "", comment: "Обновил комментарий", author: "Alir" },
  },
};

const permissionHierarchy = [
  { id: 1, name: "ADMIN", parent: null },
  { id: 2, name: "MASTER_DATA_EDIT", parent: null },
  { id: 3, name: "PRODUCTS", parent: null },
  { id: 4, name: "STOCK", parent: null },
  { id: 5, name: "SHOPPINGLIST", parent: null },
  { id: 6, name: "RECIPES", parent: null },
  { id: 7, name: "CHORES", parent: null },
  { id: 8, name: "TASKS", parent: null },
  { id: 9, name: "BATTERIES", parent: null },
  { id: 10, name: "EQUIPMENT", parent: null },
  { id: 11, name: "CALENDAR", parent: null },
];

const counters = { total: 0, permissions: 0 };

const routes = new Map([
  ["GET /api/system/info", { grocy_version: { Version: "4.7.1-mock" } }],
  ["GET /api/user", { id: 2, username: "alir", first_name: "Алексей", last_name: null, display_name: "Alir", picture_file_name: null, row_created_timestamp: "2026-08-01 10:00:00" }],
  ["GET /api/user/settings", {}],
  ["GET /api/users", [{ id: 2, username: "alir", first_name: "Алексей", last_name: null, display_name: "Alir", picture_file_name: null, row_created_timestamp: "2026-08-01 10:00:00" }]],
  ["GET /api/objects/userentities", userentities],
  ["GET /api/objects/userfields", userfields],
  ["GET /api/objects/userobjects", userobjects],
  ["GET /api/objects/permission_hierarchy", permissionHierarchy],
  ["GET /api/objects/products", []],
  ["GET /api/objects/quantity_units", []],
  ["GET /api/objects/locations", []],
  ["GET /api/objects/chores", []],
  ["GET /api/objects/batteries", []],
  ["GET /api/objects/equipment", []],
  ["GET /api/objects/tasks", []],
  ["GET /api/objects/shopping_list", []],
  ["GET /api/objects/api_keys", []],
]);

const server = createServer((req, res) => {
  counters.total += 1;
  const url = (req.url ?? "").split("?")[0];
  const key = `${req.method} ${url}`;

  // The user's live case: a non-admin API key may not read user permissions.
  if (key === "GET /api/users/2/permissions") {
    counters.permissions += 1;
    console.log(`[mock] ${key} -> 403 (non-admin key) [hit #${counters.permissions}]`);
    res.writeHead(403, { "content-type": "application/json" });
    res.end(JSON.stringify({ error_message: "You are not allowed to view permissions" }));
    return;
  }

  // userfield values per entity key: /api/userfields/{entityKey}/{id}
  const valuesMatch = url.match(/^\/api\/userfields\/([^/]+)\/(\d+)$/);
  if (req.method === "GET" && valuesMatch) {
    const [, entityKey, id] = valuesMatch;
    const values = userfieldValues[entityKey]?.[Number(id)] ?? {};
    console.log(`[mock] GET /api/userfields/${entityKey}/${id} -> 200 ${JSON.stringify(values)}`);
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify(values));
    return;
  }

  const route = routes.get(key);
  if (route) {
    console.log(`[mock] ${key} -> 200`);
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify(route));
    return;
  }

  console.log(`[mock] ${key} -> 404`);
  res.writeHead(404, { "content-type": "application/json" });
  res.end(JSON.stringify({ error_message: "not found" }));
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`[iter59-repro] mock grocy on http://127.0.0.1:${PORT}`);
  console.log(`[iter59-repro] permissions 403 counter starts at 0`);
});

process.on("SIGTERM", () => process.exit(0));
process.on("SIGINT", () => process.exit(0));

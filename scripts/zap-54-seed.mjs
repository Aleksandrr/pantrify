#!/usr/bin/env node
// ZAP-54 — разведка поверхности (наследие #52): спайдер + ручной посев URL (RULES.md 7.3).
// SPA с query-роутингом почти не имеет <a>-ссылок, поэтому API-поверхность
// BFF и PWA-файлы сеются вручную через core/action/accessUrl; POST-узлы
// (JSON-тела для фаззинга + origin-gate) прогоняются через прокси ZAP.
import { setTimeout as sleep } from "node:timers/promises";

const API = process.env.ZAP_API ?? "http://127.0.0.1:9095";
const TARGET = process.env.ZAP_TARGET ?? "http://127.0.0.1:3003";
const ORIGIN = TARGET;

async function zap(path, timeoutMs = 60_000) {
  const res = await fetch(`${API}/JSON/${path}`, { signal: AbortSignal.timeout(timeoutMs) });
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Non-JSON (${path.slice(0, 80)}): ${text.slice(0, 200)}`);
  }
}

// --- 0. Опции скана: максимум инъектируемых целей ---
console.log("[0] Опции активного скана (максимум RPC-инъекций + заголовки)…");
for (const opt of [
  "setOptionTargetParamsEnabledRPC/?Integer=127", // все RPC: JSON/XML/multipart/GWT/GraphQL/JSON-RPC/CRS
  "setOptionAddQueryParam/?Boolean=true",
  "setOptionScanHeadersAllRequests/?Boolean=true",
]) {
  console.log(`  ${opt.split("?")[0]} → ${JSON.stringify(await zap(`ascan/action/${opt}`))}`);
}

// --- 1. Спайдер ---
console.log(`[1] Спайдер: ${TARGET} …`);
const s = await zap(`spider/action/scan/?url=${encodeURIComponent(TARGET)}&maxChildren=0&recurse=true&subtreeOnly=false`);
const spiderId = s.scan;
console.log(`  spider id=${spiderId}`);
for (let i = 0; i < 60; i++) {
  await sleep(2000);
  const st = (await zap(`spider/view/status/?scanId=${spiderId}`)).status;
  if (i % 5 === 0) console.log(`  статус: ${st}%`);
  if (String(st) === "100") break;
}
const urls = (await zap("spider/view/allUrls/")).urlsInScope ?? [];
console.log(`  спайдер нашёл: ${urls.length} URL`);

// --- 2. Посев GET-узлов ---
const seeds = [
  "/api/connection",
  "/api/grocy/system/info",
  "/api/grocy/system/config",
  "/api/grocy/user/settings",
  "/api/grocy/stock",
  "/api/grocy/stock/volatile?due_soon_days=5&expired_days=5",
  "/api/grocy/objects/products?query=bread&limit=10",
  "/api/grocy/objects/locations",
  "/api/grocy/objects/quantity_units",
  "/api/grocy/objects/chores",
  "/api/grocy/objects/chores_log",
  "/api/grocy/objects/batteries",
  "/api/grocy/objects/equipment",
  "/api/grocy/objects/recipes",
  "/api/grocy/objects/recipes_pos",
  "/api/grocy/objects/shopping_list",
  "/api/grocy/objects/shopping_lists",
  "/api/grocy/objects/userfields",
  "/api/grocy/objects/userentities",
  "/api/grocy/objects/userobjects",
  "/api/grocy/objects/users",
  "/api/grocy/tasks",
  "/api/grocy/files/userpictures/asset_picture.png",
  "/sw.js",
  "/manifest.webmanifest",
  "/offline.html",
  "/robots.txt",
  "/nonexistent-page-404",
  "/?view=assets&entity=exampleuserentity&id=1",
  "/?view=product&id=1",
  "/?view=household&tab=tasks&id=2",
];
console.log(`[2] Посев GET-узлов: ${seeds.length} URL…`);
for (const path of seeds) {
  const r = await zap(`core/action/accessUrl/?url=${encodeURIComponent(TARGET + path)}&followRedirects=false`);
  if (r.Result !== "OK") console.log(`  ${path}: ${JSON.stringify(r)}`);
}
console.log("  посеяно");

// --- 3. POST-узлы через прокси ZAP (тела JSON для фаззинга, origin-gate) ---
console.log("[3] POST-узлы через прокси ZAP…");
// fetch не ходит через прокси — raw-сокет на порт прокси ZAP (9095).
import net from "node:net";

function proxiedRequest(method, path, body) {
  return new Promise((resolve, reject) => {
    const req = [
      `${method} ${path} HTTP/1.1`,
      `Host: 127.0.0.1:3003`,
      `Origin: ${ORIGIN}`,
      `Content-Type: application/json`,
      `Content-Length: ${Buffer.byteLength(body)}`,
      `Connection: close`,
      "",
      body,
    ].join("\r\n");
    const sock = net.connect(9095, "127.0.0.1", () => sock.write(req));
    let data = "";
    sock.on("data", (c) => (data += c.toString()));
    sock.on("end", () => resolve(data.split("\r\n")[0]));
    sock.on("error", reject);
    setTimeout(() => {
      sock.destroy();
      resolve(data.split("\r\n")[0] || "timeout");
    }, 10_000);
  });
}

console.log(`  POST /api/connection → ${await proxiedRequest("POST", "/api/connection", JSON.stringify({ url: "http://127.0.0.1:9201" }))}`);
console.log(`  POST /api/grocy/objects/tasks → ${await proxiedRequest("POST", "/api/grocy/objects/tasks", JSON.stringify({ name: "тест", done: 0 }))}`);
console.log(`  PUT /api/grocy/objects/tasks/1 → ${await proxiedRequest("PUT", "/api/grocy/objects/tasks/1", JSON.stringify({ name: "тест", done: 1 }))}`);

// --- 4. Итог: дерево сайта ---
console.log("[4] Дерево сайта (верхний уровень+2)…");
const sites = (await zap("core/view/sites/")).sites ?? [];
for (const s of sites.slice(0, 6)) console.log(`  ${s}`);
const tree = await zap("core/view/numberOfMessages/");
console.log(`  сообщений в дереве: ${JSON.stringify(tree)}`);

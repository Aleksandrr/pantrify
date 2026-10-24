#!/usr/bin/env node
/**
 * seed-store-expenses.mjs — дополнение к seed-demo.mjs (итерация #39):
 * наполняет журнал покупками С МАГАЗИНАМИ за последние 8 недель, чтобы на
 * дашборде заработала разбивка расходов по магазинам (чипы + строки).
 *
 * Приём как в seed-price-history.mjs: покупка с датой в прошлом и сроком
 * годности «вчера» (партия становится старейшей по FIFO), затем суммарное
 * списание того же количества — текущий сток не меняется, а в журнале
 * остаются purchase-строки с shopping_location_id.
 *
 * Идемпотентен: если в журнале уже есть ≥ 10 покупок с магазином — пропускает.
 *   node scripts/seed-store-expenses.mjs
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
  const text = await response.text();
  // Grocy отвечает 200 с ПУСТЫМ телом на пустых списках (например, сброшенный
  // журнал демо-стенда) — трактуем как [].
  if (text.trim().length === 0) return method === "GET" ? [] : undefined;
  return JSON.parse(text);
};

const day = (offset) => {
  const date = new Date(Date.now() + offset * 24 * 60 * 60 * 1000);
  return date.toISOString().slice(0, 10);
};

/** Прошлые покупки: [дней назад, цена, количество, магазин].
 *  Продукты без просроченных партий в стоке — FIFO гарантированно снимает
 *  именно «вчерашнюю» партию скрипта, исходный сток не трогаем. */
const PLAN = [
  { name: "Молоко 2,5% 1 л", buys: [[-2, 89.9, 1, "Лента"], [-9, 87.9, 2, "Пятёрочка"], [-16, 85.9, 1, "Лента"], [-23, 84.9, 2, "Магнит"], [-30, 83.9, 1, "Пятёрочка"], [-37, 82.9, 2, "Лента"]] },
  { name: "Хлеб бородинский", buys: [[-3, 55, 2, "Пятёрочка"], [-10, 52, 2, "Пятёрочка"], [-17, 54, 2, "Магнит"], [-24, 51, 2, "Пятёрочка"], [-31, 50, 2, "Магнит"]] },
  { name: "Сыр «Российский»", buys: [[-5, 720, 0.3, "Лента"], [-19, 700, 0.3, "Лента"], [-33, 680, 0.3, "Магнит"]] },
  { name: "Помидоры", buys: [[-4, 175, 0.5, "Лента"], [-11, 160, 0.7, "Пятёрочка"], [-25, 150, 0.6, "Лента"]] },
  { name: "Яйца С1, 10 шт", buys: [[-6, 115, 1, "Магнит"], [-13, 110, 2, "Пятёрочка"], [-27, 105, 2, "Магнит"]] },
  { name: "Куриное филе", buys: [[-8, 345, 1, "Лента"], [-22, 330, 1, "Лента"], [-36, 320, 1, "Пятёрочка"]] },
  { name: "Кофе молотый 250 г", buys: [[-12, 315, 1, "Магнит"], [-26, 300, 1, "Магнит"]] },
  { name: "Бананы", buys: [[-7, 98, 0.8, "Пятёрочка"], [-14, 95, 1, "Пятёрочка"], [-28, 92, 1, "Магнит"]] },
  { name: "Сметана 20% 300 г", buys: [[-15, 108, 2, "Лента"], [-29, 105, 2, "Пятёрочка"]] },
  { name: "Масло сливочное 82,5%", buys: [[-18, 185, 1, "Лента"], [-32, 180, 1, "Магнит"]] },
  { name: "Картофель", buys: [[-20, 38, 2, "Пятёрочка"], [-34, 35, 2, "Магнит"]] },
  { name: "Гречка 900 г", buys: [[-21, 88, 1, "Лента"], [-35, 85, 1, "Пятёрочка"]] },
];

async function main() {
  console.log(`Сид расходов по магазинам → ${BASE}`);

  // objects/stock_log, а не /stock/log: на demo.grocy.info роут /stock/log
  // периодически отвечает пустым text/html (gotchas №38), а objects-роут стабилен.
  const log = await api("objects/stock_log");
  const withStore = log.filter(
    (row) => row.transaction_type === "purchase" && !row.undone && row.shopping_location_id !== null,
  );
  if (withStore.length >= 10) {
    console.log(`✓ уже ${withStore.length} покупок с магазином — пропускаю`);
    return;
  }

  const stores = await api("objects/shopping_locations");
  const storeId = new Map(stores.map((row) => [String(row.name), row.id]));
  const products = await api("objects/products");
  const byName = new Map(products.map((p) => [String(p.name).toLowerCase(), p.id]));

  let added = 0;
  for (const { name, buys } of PLAN) {
    const productId = byName.get(name.toLowerCase());
    if (productId === undefined) {
      console.log(`? ${name}: нет такого продукта — пропускаю (сначала seed-demo.mjs)`);
      continue;
    }
    const missing = buys.filter(([, , , store]) => !storeId.has(store));
    if (missing.length > 0) {
      console.log(`? ${name}: нет магазинов ${missing.map((b) => b[3]).join(", ")} — пропускаю`);
      continue;
    }
    const total = buys.reduce((sum, [, , amount]) => sum + amount, 0);
    for (const [offset, price, amount, store] of buys) {
      await api(`stock/products/${productId}/add`, "POST", {
        amount,
        price,
        best_before_date: day(-1), // старейшая партия → FIFO спишется первой
        purchased_date: day(offset),
        shopping_location_id: storeId.get(store),
      });
      added += 1;
    }
    // Списываем ровно столько же — сток возвращается к исходному состоянию.
    await api(`stock/products/${productId}/consume`, "POST", { amount: total });
    console.log(`+ ${name}: ${buys.length} покупок, сток не изменён`);
  }
  console.log(`Готово: добавлено покупок с магазинами ${added}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

#!/usr/bin/env node
/**
 * seed-price-history.mjs — дополнение к seed-demo.mjs (итерация #37):
 * наполняет историю цен «прошлыми» покупками, чтобы на карточке продукта
 * появился график динамики цены (нужно ≥ 2 точек с ценой).
 *
 * Приём: покупка с датой в прошлом и сроком годности «вчера» (партия
 * становится старейшей по FIFO), затем списание того же количества —
 * текущий сток и партии не меняются, а цена остаётся в price-history
 * (журнал purchase'ов не затирается consume).
 *
 * Идемпотентен: пропускает продукты, у которых уже достаточно точек.
 *   node scripts/seed-price-history.mjs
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

/** Прошлые покупки: [дней назад, цена]. Последняя «сегодняшняя» покупка уже
 *  есть в стоке — её скрипт не трогает. */
const HISTORY = {
  "Молоко 2,5% 1 л": [
    [-28, 79.9],
    [-21, 83.5],
    [-14, 84.9],
    [-7, 86.9],
  ],
  "Кефир 1% 950 мл": [
    [-21, 88.0],
    [-14, 91.5],
    [-7, 93.0],
  ],
  "Хлеб бородинский": [
    [-14, 49.0],
    [-7, 52.0],
  ],
  "Помидоры": [
    [-21, 145.0],
    [-14, 162.5],
    [-7, 174.0],
  ],
  "Сыр «Российский»": [
    [-28, 660.0],
    [-14, 690.0],
    [-7, 715.0],
  ],
};

async function main() {
  const products = await api("objects/products");
  const byName = new Map(products.map((p) => [String(p.name).toLowerCase(), p.id]));

  for (const [name, purchases] of Object.entries(HISTORY)) {
    const productId = byName.get(name.toLowerCase());
    if (productId === undefined) {
      console.log(`? ${name}: нет такого продукта — пропускаю (сначала seed-demo.mjs)`);
      continue;
    }
    const history = await api(`stock/products/${productId}/price-history`);
    const priced = history.filter((entry) => entry.price !== null);
    if (priced.length >= purchases.length + 1) {
      console.log(`✓ ${name}: уже ${priced.length} точек — пропускаю`);
      continue;
    }

    let added = 0;
    for (const [offset, price] of purchases) {
      await api(`stock/products/${productId}/add`, "POST", {
        amount: 1,
        price,
        best_before_date: day(-1), // старейшая партия → FIFO спишется первой
        purchased_date: day(offset),
      });
      added += 1;
    }
    // Списываем ровно столько же — сток возвращается к исходному состоянию.
    await api(`stock/products/${productId}/consume`, "POST", { amount: purchases.length });
    console.log(`+ ${name}: добавлено ${added} прошлых покупок (сток не изменён)`);
  }
  console.log("Готово.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

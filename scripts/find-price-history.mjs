#!/usr/bin/env node
/** Find demo products with the richest price history (for the chart check). */
const BFF = "http://localhost:3000/api/grocy";

async function main() {
  const stockRes = await fetch(`${BFF}/stock`);
  const stock = await stockRes.json();
  const results = [];
  for (const item of stock) {
    const res = await fetch(`${BFF}/stock/products/${item.product_id}/price-history`);
    if (!res.ok) continue;
    const history = await res.json();
    const priced = history.filter((entry) => entry.price !== null);
    if (priced.length >= 2) {
      results.push({ id: item.product_id, name: item.product.name, points: priced.length });
    }
  }
  results.sort((a, b) => b.points - a.points);
  for (const row of results.slice(0, 10)) {
    console.log(`id=${row.id} points=${row.points} name=${row.name}`);
  }
  if (results.length === 0) console.log("NO PRODUCT WITH >=2 PRICED POINTS");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

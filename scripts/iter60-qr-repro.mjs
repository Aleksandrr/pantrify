// Repro: рендерим QR ровно как приложение (uqr, border:2, ecc M),
// смотрим SVG и пробуем декодировать @zxing/library (путь фолбэка сканера).
import { renderSVG, encode } from "uqr";

const payloads = {
  url: "https://alir-01.asuscomm.com:8444/?view=assets&entity=kuhonnyy-inventar&id=5",
  legacy: "kladovaya://asset/kuhonnyy-inventar/5",
};

for (const [name, payload] of Object.entries(payloads)) {
  const svg = renderSVG(payload, { border: 2, ecc: "M" });
  const res = encode(payload, { border: 2, ecc: "M" });
  console.log(`\n=== ${name} (${payload.length} chars) ===`);
  console.log("version:", res.version, "size(modules):", res.size);
  console.log("svg head:", svg.slice(0, 200));
  console.log("svg length:", svg.length);
  // attrs
  for (const attr of ["viewBox", "width=", "height=", "shape-rendering", "path"]) {
    console.log(`  has ${attr}:`, svg.includes(attr));
  }
}

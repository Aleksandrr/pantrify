import { encode } from "uqr";
import { BinaryBitmap, HybridBinarizer, RGBLuminanceSource, MultiFormatReader } from "@zxing/library";

const URL5 = "https://alir-01.asuscomm.com:8444/?view=assets&entity=kuhonnyy-inventar&id=5";
const LONG = "https://alir-01.asuscomm.com:8444/?view=assets&entity=kuhonnyy-inventar&id=12345&x=abcdefghij";
const SCALES = [2, 4, 6, 8, 10, 12];

function raster(matrix, k) {
  const size = matrix.length, dim = size * k;
  const argb = new Int32Array(dim * dim).fill(-1);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    if (!matrix[y][x]) continue;
    for (let dy = 0; dy < k; dy++) for (let dx = 0; dx < k; dx++)
      argb[(y * k + dy) * dim + (x * k + dx)] = -16777216;
  }
  return { argb, dim };
}
const reader = new MultiFormatReader();
reader.setHints(undefined);
function one(payload, mask) {
  const res = encode(payload, { border: 2, ecc: "M", ...(mask !== null ? { maskPattern: mask } : {}) });
  for (const k of SCALES) {
    const { argb, dim } = raster(res.data, k);
    const bmp = new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(argb, dim, dim)));
    try { if (reader.decodeWithState(bmp)?.getText() !== payload) return false; } catch { return false; } finally { reader.reset(); }
  }
  return true;
}

for (const [label, payload] of [["url-v5", URL5], ["long-v8", LONG]]) {
  const t = performance.now();
  const ok = one(payload, null);
  console.log(`${label}: auto check = ${(performance.now() - t).toFixed(1)} ms (${ok ? "PASS" : "FAIL"})`);
  const t2 = performance.now();
  for (let m = 0; m < 8; m++) one(payload, m);
  console.log(`${label}: полный перебор 8 масок = ${(performance.now() - t2).toFixed(1)} ms`);
}

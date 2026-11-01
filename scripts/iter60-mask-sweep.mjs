// Изоляция: тот же payload при всех 8 масках + разные payloads, k=6 и k=10.
import { encode } from "uqr";
import { BinaryBitmap, HybridBinarizer, GlobalHistogramBinarizer, RGBLuminanceSource, QRCodeReader } from "@zxing/library";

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
function dec(matrix, k) {
  const { argb, dim } = raster(matrix, k);
  const bmp = new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(argb, dim, dim)));
  try { return new QRCodeReader().decode(bmp)?.getText(); } catch { return null; }
}

const URL = "https://alir-01.asuscomm.com:8444/?view=assets&entity=kuhonnyy-inventar&id=5";
const cases = [
  ["url v5", URL, {}],
  ...[0,1,2,3,4,5,6,7].map((mask) => [`url mask=${mask}`, URL, { maskPattern: mask }]),
  ["legacy v3", "kladovaya://asset/kuhonnyy-inventar/5", {}],
  ["short", "https://example.com/?id=5", {}],
];
for (const [label, payload, opts] of cases) {
  const r = encode(payload, { border: 2, ecc: "M", ...opts });
  const a = dec(r.data, 4), b = dec(r.data, 6), c = dec(r.data, 10);
  console.log(`${label.padEnd(14)} v${r.version} mask=${r.maskPattern}  k4=${a ? "OK" : "-"}  k6=${b ? "OK" : "-"}  k10=${c ? "OK" : "-"}`);
}

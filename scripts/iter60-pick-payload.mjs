import { encode } from "uqr";
import { BinaryBitmap, HybridBinarizer, RGBLuminanceSource, MultiFormatReader } from "@zxing/library";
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
const ok = (payload) => {
  const res = encode(payload, { border: 2, ecc: "M" });
  for (const k of [2, 4, 6, 8, 10, 12]) {
    const { argb, dim } = raster(res.data, k);
    try { if (reader.decodeWithState(new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(argb, dim, dim))))?.getText() !== payload) return false; }
    catch { return false; } finally { reader.reset(); }
  }
  return true;
};
for (const id of [101, 102, 301]) {
  for (const host of ["http://localhost:3000", "https://alir-01.asuscomm.com:8444"]) {
    const p = `${host}/?view=assets&entity=kuhonnyy-inventar&id=${id}`;
    const m = encode(p, { border: 2, ecc: "M" }).maskPattern;
    console.log(`id=${id} ${host.includes("localhost") ? "loc" : "prod"}: mask=${m} autoOK=${ok(p)}`);
  }
}

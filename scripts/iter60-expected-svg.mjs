import { encode, renderSVG } from "uqr";
import { BinaryBitmap, HybridBinarizer, RGBLuminanceSource, MultiFormatReader } from "@zxing/library";
const payload = "https://alir-01.asuscomm.com:8444/?view=assets&entity=kuhonnyy-inventar&id=101";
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
const okAt = (payload, mask) => {
  const res = encode(payload, { border: 2, ecc: "M", ...(mask !== null ? { maskPattern: mask } : {}) });
  for (const k of [2, 4, 6, 8, 10, 12]) {
    const { argb, dim } = raster(res.data, k);
    try { if (reader.decodeWithState(new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(argb, dim, dim))))?.getText() !== payload) return false; }
    catch { return false; } finally { reader.reset(); }
  }
  return true;
};
const auto = renderSVG(payload, { border: 2, ecc: "M" });
let chosen = null;
for (const m of [5, 6, 0, 3, 1, 4, 2, 7]) {
  if (okAt(payload, m)) { chosen = m; break; }
}
const verified = renderSVG(payload, { border: 2, ecc: "M", ...(chosen !== null ? { maskPattern: chosen } : {}) });
console.log(JSON.stringify({
  autoMask: encode(payload, { border: 2, ecc: "M" }).maskPattern, chosen,
  sameString: auto === verified,
  autoHash: auto.length, verifiedHash: verified.length,
  autoD: auto.slice(150, 260), verifiedD: verified.slice(150, 260),
}));

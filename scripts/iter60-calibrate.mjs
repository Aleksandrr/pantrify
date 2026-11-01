// Калибровка self-check: какие маски проходят на каких масштабах/поворотах + тайминг.
import { encode } from "uqr";
import {
  BinaryBitmap, HybridBinarizer, RGBLuminanceSource, MultiFormatReader,
} from "@zxing/library";

const URL5 = "https://alir-01.asuscomm.com:8444/?view=assets&entity=kuhonnyy-inventar&id=5";
const PAYLOADS = [
  ["user-url-v5", URL5],
  ["short-url", "https://example.com/?view=product&id=5"],
  ["legacy-v3", "kladovaya://asset/kuhonnyy-inventar/5"],
  ["long-url-v8", "https://alir-01.asuscomm.com:8444/?view=assets&entity=kuhonnyy-inventar&id=12345&x=abcdefghij"],
];

const SCALES = [2, 4, 6, 8, 10, 12];
const ROTATIONS = [0, 10, -10, 25];

function raster(matrix, k, rotateDeg = 0) {
  const size = matrix.length;
  const dim = size * k;
  let outDim = dim, lookup = null, cos = 1, sin = 0, c = dim / 2;
  if (rotateDeg !== 0) {
    const rad = (rotateDeg * Math.PI) / 180;
    cos = Math.cos(rad); sin = Math.sin(rad);
    outDim = Math.ceil(dim * (Math.abs(cos) + Math.abs(sin))) + 2;
    c = outDim / 2;
    lookup = (x, y) => {
      const dx = x - c, dy = y - c;
      const sx = Math.round(cos * dx + sin * dy + dim / 2);
      const sy = Math.round(-sin * dx + cos * dy + dim / 2);
      if (sx < 0 || sx >= dim || sy < 0 || sy >= dim) return false;
      return matrix[Math.floor(sy / k)][Math.floor(sx / k)];
    };
  }
  const argb = new Int32Array(outDim * outDim).fill(-1);
  for (let y = 0; y < outDim; y++) for (let x = 0; x < outDim; x++) {
    const black = lookup !== null ? lookup(x, y) : matrix[Math.floor(y / k)][Math.floor(x / k)];
    if (black) argb[y * outDim + x] = -16777216;
  }
  return { argb, dim: outDim };
}

const reader = new MultiFormatReader();
reader.setHints(undefined);
function decodes(argb, dim, payload) {
  const bmp = new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(argb, dim, dim)));
  try { return reader.decodeWithState(bmp)?.getText() === payload; } catch { return false; } finally { reader.reset(); }
}

function maskOk(payload, mask) {
  const res = encode(payload, { border: 2, ecc: "M", ...(mask !== null ? { maskPattern: mask } : {}) });
  for (const k of SCALES) {
    const { argb, dim } = raster(res.data, k);
    if (!decodes(argb, dim, payload)) return false;
  }
  for (const deg of ROTATIONS) {
    for (const k of [6, 10]) {
      const { argb, dim } = raster(res.data, k, deg);
      if (!decodes(argb, dim, payload)) return false;
    }
  }
  return true;
}

for (const [label, payload] of PAYLOADS) {
  const auto = encode(payload, { border: 2, ecc: "M" });
  const rows = [];
  for (const mask of [null, 0, 1, 2, 3, 4, 5, 6, 7]) {
    const res = mask === null ? auto : encode(payload, { border: 2, ecc: "M", maskPattern: mask });
    const ok = maskOk(payload, mask);
    rows.push(`${mask === null ? "auto" : mask}: ${ok ? "PASS" : "FAIL"}(mask=${res.maskPattern})`);
  }
  console.log(`${label}: ${rows.join("  ")}`);
}

// тайминг worst case: авто фейл → перебор всех маск
const t0 = performance.now();
maskOk(URL5, null); for (let m = 0; m < 8; m++) maskOk(URL5, m);
const t1 = performance.now();
console.log(`\nworst-case verify (9 прогонов × 14 конфигов): ${(t1 - t0).toFixed(1)} ms`);
const t2 = performance.now();
maskOk(URL5, 4);
console.log(`один PASS-прогон: ${(performance.now() - t2).toFixed(1)} ms`);

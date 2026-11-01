// Решающий тест: декодирует ли @zxing/library (путь фолбэка сканера, MultiFormatReader
// + HybridBinarizer — как в BrowserCodeReader.scan) QR, сгенерированный uqr
// с параметрами приложения (border:2, ecc M), в «камерных» условиях.
import { encode } from "uqr";
import {
  BinaryBitmap, HybridBinarizer, RGBLuminanceSource, MultiFormatReader, BarcodeFormat,
  NotFoundException,
} from "@zxing/library";

const PAYLOAD = "https://alir-01.asuscomm.com:8444/?view=assets&entity=kuhonnyy-inventar&id=5";

/** Растер: матрица -> ARGB Int32Array (чёрный модуль = 0, белый = 255), K px/модуль. */
function raster(matrix, k, { blur = 0, noise = 0 } = {}) {
  const size = matrix.length;
  const dim = size * k;
  const lum = new Float32Array(dim * dim).fill(255);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!matrix[y][x]) continue;
      for (let dy = 0; dy < k; dy++) {
        for (let dx = 0; dx < k; dx++) {
          lum[(y * k + dy) * dim + (x * k + dx)] = 0;
        }
      }
    }
  }
  // box-blur (анти-алиасинг краёв при дробном масштабировании SVG)
  if (blur > 0) {
    const out = new Float32Array(dim * dim);
    for (let y = 0; y < dim; y++) {
      for (let x = 0; x < dim; x++) {
        let sum = 0, n = 0;
        for (let dy = -blur; dy <= blur; dy++) {
          for (let dx = -blur; dx <= blur; dx++) {
            const yy = y + dy, xx = x + dx;
            if (yy < 0 || yy >= dim || xx < 0 || xx >= dim) continue;
            sum += lum[yy * dim + xx]; n++;
          }
        }
        out[y * dim + x] = sum / n;
      }
    }
    lum.set(out);
  }
  // шум камеры
  if (noise > 0) {
    for (let i = 0; i < lum.length; i++) lum[i] += (Math.random() - 0.5) * noise;
  }
  const argb = new Int32Array(dim * dim);
  for (let i = 0; i < lum.length; i++) {
    const v = Math.max(0, Math.min(255, Math.round(lum[i])));
    argb[i] = (255 << 24) | (v << 16) | (v << 8) | v;
  }
  return { argb, dim };
}

function tryDecode(argb, dim) {
  const reader = new MultiFormatReader();
  reader.setHints(undefined); // ровно как new BrowserMultiFormatReader() без hints
  const src = new RGBLuminanceSource(argb, dim, dim);
  const bmp = new BinaryBitmap(new HybridBinarizer(src));
  try {
    return reader.decodeWithState(bmp)?.getText() ?? null;
  } catch (e) {
    if (e instanceof NotFoundException || /NotFound/i.test(String(e))) return null;
    return `ERR:${e?.constructor?.name ?? e}`;
  } finally {
    reader.reset();
  }
}

const scenarios = [
  { k: 10, blur: 0, noise: 0, label: "чистый, 10px/модуль (печать/экран)" },
  { k: 6,  blur: 1, noise: 20, label: "камера ~6px/модуль" },
  { k: 4,  blur: 1, noise: 30, label: "камера ~4px/модуль" },
  { k: 3,  blur: 1, noise: 30, label: "камера ~3px/модуль" },
  { k: 2,  blur: 1, noise: 40, label: "камера ~2px/модуль (640x480 издалека)" },
];

for (const border of [2, 4]) {
  const res = encode(PAYLOAD, { border, ecc: "M" });
  console.log(`\n### border=${border} (version ${res.version}, ${res.size} модулей)`);
  for (const s of scenarios) {
    const { argb, dim } = raster(res.data, s.k, { blur: s.blur, noise: s.noise });
    const text = tryDecode(argb, dim);
    console.log(`  ${s.label.padEnd(44)} -> ${text === PAYLOAD ? "OK" : text === null ? "НЕ РАСПОЗНАН" : text}`);
  }
}

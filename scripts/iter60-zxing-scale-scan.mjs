// Систематический скан: масштабы 2..14, чистый растр, Hybrid/Global, QRCodeReader.
import { encode } from "uqr";
import {
  BinaryBitmap, HybridBinarizer, GlobalHistogramBinarizer, RGBLuminanceSource,
  QRCodeReader, MultiFormatReader, DecodeHintType,
} from "@zxing/library";

const PAYLOAD = "https://alir-01.asuscomm.com:8444/?view=assets&entity=kuhonnyy-inventar&id=5";

function raster(matrix, k) {
  const size = matrix.length, dim = size * k;
  const argb = new Int32Array(dim * dim).fill((255 << 24) | (255 << 16) | (255 << 8) | 255);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    if (!matrix[y][x]) continue;
    for (let dy = 0; dy < k; dy++) for (let dx = 0; dx < k; dx++) {
      argb[(y * k + dy) * dim + (x * k + dx)] = (255 << 24) | 0; // чёрный
    }
  }
  return { argb, dim };
}

function attempts(matrix, k) {
  const { argb, dim } = raster(matrix, k);
  const out = {};
  const qr = new QRCodeReader();
  for (const [name, binarizer] of [["hybrid", HybridBinarizer], ["global", GlobalHistogramBinarizer]]) {
    for (const [mode, hint] of [["plain", null], ["tryHarder", new Map([[DecodeHintType.TRY_HARDER, true]])]]) {
      const src = new RGBLuminanceSource(argb, dim, dim);
      const bmp = new BinaryBitmap(new binarizer(src));
      try {
        const r = qr.decode(bmp, hint);
        out[`${name}/${mode}`] = r?.getText() === PAYLOAD ? "OK" : `BAD:${r?.getText()}`;
      } catch {
        out[`${name}/${mode}`] = "-";
      }
    }
  }
  return out;
}

for (const border of [2, 4, 6]) {
  const res = encode(PAYLOAD, { border, ecc: "M" });
  console.log(`\n### border=${border}`);
  for (let k = 2; k <= 14; k++) {
    const a = attempts(res.data, k);
    console.log(`  k=${String(k).padStart(2)}  hybrid:plain=${a["hybrid/plain"]}  hybrid:harder=${a["hybrid/tryHarder"]}  global:plain=${a["global/plain"]}  global:harder=${a["global/tryHarder"]}`);
  }
}

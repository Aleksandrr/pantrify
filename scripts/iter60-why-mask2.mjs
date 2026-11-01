// Механизм: что именно происходит с mask=2 при k=6 — детекция или сэмплинг.
import { encode } from "uqr";
import {
  BinaryBitmap, HybridBinarizer, RGBLuminanceSource, QRCodeReader,
  BitMatrix, DefaultGridSampler, PerspectiveTransform, MathUtils,
} from "@zxing/library";

const URL = "https://alir-01.asuscomm.com:8444/?view=assets&entity=kuhonnyy-inventar&id=5";
const res = encode(URL, { border: 2, ecc: "M", maskPattern: 2 });
const m = res.data, size = m.length;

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

// Бинаризуем ИДЕАЛЬНО сами (без histogram): black=1
function perfectBitMatrix(matrix, k) {
  const size = matrix.length, dim = size * k;
  const bm = new BitMatrix(dim);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    if (!matrix[y][x]) continue;
    for (let dy = 0; dy < k; dy++) for (let dx = 0; dx < k; dx++)
      bm.set(x * k + dx, y * k + dy);
  }
  return bm;
}

for (const k of [4, 6, 10]) {
  // 1) QRCodeReader на HybridBinarizer
  const { argb, dim } = raster(m, k);
  let out = "-";
  try { out = new QRCodeReader().decode(new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(argb, dim, dim))))?.getText() ?? "-"; } catch {}
  // 2) Детектор на ИДЕАЛЬНОЙ bit matrix (минует бинаризатор)
  let detOut = "-";
  try {
    const bmp = new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(argb, dim, dim)));
    // проверим: совпадает ли бинаризация с идеальной?
    const bin = bmp.getBlackMatrix();
    let mismatch = 0;
    const perfect = perfectBitMatrix(m, k);
    for (let y = 0; y < dim; y++) for (let x = 0; x < dim; x++) {
      if (bin.get(x, y) !== perfect.get(x, y)) mismatch++;
    }
    detOut = `binMismatch=${mismatch}/${dim * dim}`;
  } catch (e) { detOut = `ERR ${e?.constructor?.name}`; }
  console.log(`k=${k}: decode=${out === URL ? "OK" : out === "-" ? "FAIL" : "BAD"}  ${detOut}`);
}

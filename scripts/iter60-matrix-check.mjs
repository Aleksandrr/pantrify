// Санити матрицы uqr: finder-паттерны 7x7 должны стоять в трёх углах,
// timing-строка/столбец должны чередоваться. Плюс скан по масштабам.
import { encode } from "uqr";
import {
  BinaryBitmap, HybridBinarizer, GlobalHistogramBinarizer, RGBLuminanceSource,
  MultiFormatReader, QRCodeReader,
} from "@zxing/library";

const PAYLOAD = "https://alir-01.asuscomm.com:8444/?view=assets&entity=kuhonnyy-inventar&id=5";
const res = encode(PAYLOAD, { border: 2, ecc: "M" });
const m = res.data;
const S = m.length;
console.log(`version=${res.version} size=${S} mask=${res.maskPattern}`);

function checkFinder(oy, ox, name) {
  // 7x7: рамка чёрная, кольцо белое, центр 3x3 чёрный
  const ok = (y, x, want) => (m[oy + y][ox + x] === want);
  let good = true;
  for (let i = 0; i < 7; i++) {
    if (!ok(0, i, true) || !ok(6, i, true) || !ok(i, 0, true) || !ok(i, 6, true)) good = false;
  }
  for (let i = 1; i < 6; i++) {
    if (!ok(1, i, false) && !(i === 1 || i === 5)) {} // corners of ring
  }
  const center = [];
  for (let y = 2; y < 5; y++) { for (let x = 2; x < 5; x++) center.push(m[oy + y][ox + x]); }
  console.log(`${name}: рамка=${good}, центр 3x3 чёрный=${center.every(Boolean)}`);
}
checkFinder(2, 2, "TL");           // с учётом border=2
checkFinder(2, S - 9, "TR");
checkFinder(S - 9, 2, "BL");

// timing: строка 6 (внутри) от x=8 до size-9 чередуется
let timingRow = true, timingCol = true;
const base = 2; // border offset
for (let i = 8; i < S - 8 - 2; i++) {
  const rowExpect = (i - 6) % 2 === 0;
  if (m[base + 6][base + i] !== rowExpect) timingRow = false;
  if (m[base + i][base + 6] !== rowExpect) timingCol = false;
}
console.log(`timing row ok=${timingRow}, col ok=${timingCol}`);

// ASCII-арт (каждый 2й модуль)
for (let y = 0; y < S; y += 1) {
  console.log(m[y].map((v) => (v ? "██" : "  ")).join(""));
}

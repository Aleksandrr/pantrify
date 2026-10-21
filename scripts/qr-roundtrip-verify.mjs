/**
 * End-to-end QR verification (iteration #22): берём ЖИВОЙ SVG из диалога
 * «QR-этикетка» (сохранён в /tmp/qr-svg.txt через agent-browser), восстанавливаем
 * по геометрии path матрицу модулей и декодируем её ЧИСТЫМ JS-ядром ZXing
 * (тем же семейством, что использует фолбэк сканера приложения). Доказывает
 * всю цепочку: buildAssetQrPayload → uqr.renderSVG → декодер.
 *
 * Использование: node scripts/qr-roundtrip-verify.mjs <svg-file>
 */
import { readFileSync } from "node:fs";
import {
  BinaryBitmap,
  HybridBinarizer,
  MultiFormatReader,
  RGBLuminanceSource,
  BarcodeFormat,
  DecodeHintType,
} from "@zxing/library";

const file = process.argv[2] ?? "/tmp/qr-svg.txt";
const svg = JSON.parse(readFileSync(file, "utf8")); // eval returned a JSON string

const viewBoxMatch = /viewBox="0 0 (\d+) (\d+)"/.exec(svg);
const size = Number(viewBoxMatch[1]);
if (size !== Number(viewBoxMatch[2])) throw new Error("not square");

// Every dark module is one "M{x},{y}h10v10h-10z" run in the single path.
const pathMatch = /<path fill="black" d="([^"]+)"/.exec(svg);
const moduleRegex = /M(\d+),(\d+)h10v10h-10z/g;
const dark = new Set();
let match;
while ((match = moduleRegex.exec(pathMatch[1])) !== null) {
  dark.add(`${match[1]},${match[2]}`);
}

// Module pitch: modules sit on a 10px grid starting at (10,10) (uqr module
// size 10, border 2 modules → first module at 20... verify from data).
const coords = [...dark].map((key) => key.split(",").map(Number));
const xs = new Set(coords.map(([x]) => x));
const ys = new Set(coords.map(([y]) => y));
const minX = Math.min(...xs);
const maxX = Math.max(...xs);
const minY = Math.min(...ys);
const pitch = 10;
const modules = (maxX - minX) / pitch + 1;
console.log(`svg ${size}×${size}, dark modules: ${dark.size}, grid: ${modules}×${modules}`);

// Build a luminance bitmap (1 px per module scaled ×4 for the binarizer).
const scale = 4;
const width = modules * scale;
const luminance = new Uint8ClampedArray(width * width).fill(255);
for (const [x, y] of coords) {
  const gx = (x - minX) / pitch;
  const gy = (y - minY) / pitch;
  for (let dy = 0; dy < scale; dy++) {
    for (let dx = 0; dx < scale; dx++) {
      luminance[(gy * scale + dy) * width + gx * scale + dx] = 0;
    }
  }
}

const source = new RGBLuminanceSource(luminance, width, width);
const bitmap = new BinaryBitmap(new HybridBinarizer(source));
const reader = new MultiFormatReader();
reader.setHints(new Map([[DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.QR_CODE]]]));
const result = reader.decode(bitmap);
console.log("DECODED PAYLOAD:", result.getText());

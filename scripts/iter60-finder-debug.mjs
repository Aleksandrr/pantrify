import { encode } from "uqr";
import { BinaryBitmap, HybridBinarizer, RGBLuminanceSource } from "@zxing/library";
import Detector from "@zxing/library/cjs/core/qrcode/detector/Detector.js";
import FinderPatternFinder from "@zxing/library/cjs/core/qrcode/detector/FinderPatternFinder.js";

const URL = "https://alir-01.asuscomm.com:8444/?view=assets&entity=kuhonnyy-inventar&id=5";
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

for (const k of [4, 6, 10]) {
  const res = encode(URL, { border: 2, ecc: "M", maskPattern: 2 });
  const { argb, dim } = raster(res.data, k);
  const bmp = new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(argb, dim, dim)));
  const black = bmp.getBlackMatrix();
  try {
    const info = new FinderPatternFinder(black).find(null);
    const tl = info.getTopLeft(), tr = info.getTopRight(), bl = info.getBottomLeft();
    // ожидаемые центры (border=2): TL=(5.5k,5.5k) TR=(35.5k,5.5k) BL=(5.5k,35.5k)
    console.log(`k=${k}: TL=(${tl.getX().toFixed(2)},${tl.getY().toFixed(2)}) TR=(${tr.getX().toFixed(2)},${tr.getY().toFixed(2)}) BL=(${bl.getX().toFixed(2)},${bl.getY().toFixed(2)}) | ожид ${5.5 * k}/${35.5 * k}`);
    const det = new Detector(black);
    try {
      const r = det.detect(null);
      console.log(`   detector OK bits=${r.getBits().getWidth()}x${r.getBits().getHeight()}`);
    } catch (e) {
      console.log(`   detector FAIL: ${e?.constructor?.name}: ${String(e?.message ?? e).slice(0, 80)}`);
    }
  } catch (e) {
    console.log(`k=${k}: finder FAIL: ${e?.constructor?.name} ${String(e?.message ?? e).slice(0, 80)}`);
  }
}

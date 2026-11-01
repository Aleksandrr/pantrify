import { describe, expect, it } from "vitest";
import { encode, renderSVG } from "uqr";
import { createScannerFallbackDecoder } from "@/lib/qr/zxing-decoder";
import {
  SELF_CHECK_SCALES,
  pickScannerFriendlyMask,
  rasterizeQrMatrix,
  renderScannableSvg,
  type RasterDecoder,
} from "@/lib/qr/scannable-svg";

/**
 * Self-check QR-масок (итерация #60): живой инцидент — этикетка «Кухонный
 * инвентарь» читалась штатной камерой, но не читалась собственным сканером
 * (ZXing-фолбэк ловил ложный finder-паттерн на авто-маске uqr №2 при
 * ≥6 px/модуль). Проверки ниже обязаны ловить именно это.
 */

/** Тот самый payload инцидента: uqr берёт маску 2, ZXing её не читает. */
const INCIDENT_PAYLOAD = "https://alir-01.asuscomm.com:8444/?view=assets&entity=kuhonnyy-inventar&id=5";

/** Короткий URL: авто-маска читается — заменять не нужно. */
const FRIENDLY_PAYLOAD = "https://example.com/?view=product&id=5";

const decode: RasterDecoder = createScannerFallbackDecoder();

describe("pickScannerFriendlyMask", () => {
  it("rejects uqr's auto-mask for the incident payload and picks a readable one", () => {
    const autoMask = encode(INCIDENT_PAYLOAD, { border: 2, ecc: "M" }).maskPattern;
    expect(autoMask).toBe(2); // предусловие инцидента
    const mask = pickScannerFriendlyMask(INCIDENT_PAYLOAD, { ecc: "M", border: 2 }, decode);
    expect(mask).not.toBeNull();
    expect(mask).not.toBe(2);
  });

  it("keeps the auto-mask when it already decodes at every scale", () => {
    expect(pickScannerFriendlyMask(FRIENDLY_PAYLOAD, { ecc: "M", border: 2 }, decode)).toBeNull();
  });

  it("falls back to the auto-mask when no mask decodes (dead decoder)", () => {
    const dead: RasterDecoder = () => null;
    expect(pickScannerFriendlyMask(INCIDENT_PAYLOAD, { ecc: "M", border: 2 }, dead)).toBeNull();
    expect(pickScannerFriendlyMask(FRIENDLY_PAYLOAD, { ecc: "M", border: 2 }, dead)).toBeNull();
  });

  it("honours the ecc option (different data → different verdict possible)", () => {
    // Тот же payload на Q-коррекции даёт другую матрицу — вердикт вычисляется,
    // а не кэшируется по строке.
    const maskQ = pickScannerFriendlyMask(INCIDENT_PAYLOAD, { ecc: "Q", border: 2 }, decode);
    const matrixQ = encode(INCIDENT_PAYLOAD, { border: 2, ecc: "Q", ...(maskQ !== null ? { maskPattern: maskQ } : {}) });
    for (const scale of SELF_CHECK_SCALES) {
      const { argb, dim } = rasterizeQrMatrix(matrixQ.data, scale);
      expect(decode(argb, dim)).toBe(INCIDENT_PAYLOAD);
    }
  });
});

describe("renderScannableSvg", () => {
  it("round-trips: the printed QR decodes with the scanner's own decoder at every scale", () => {
    const svg = renderScannableSvg(INCIDENT_PAYLOAD, { ecc: "M", border: 2 }, decode);
    // Вытащим матрицу выбранной маски тем же путём, что renderSVG внутри.
    const mask = pickScannerFriendlyMask(INCIDENT_PAYLOAD, { ecc: "M", border: 2 }, decode);
    const matrix = encode(INCIDENT_PAYLOAD, {
      border: 2,
      ecc: "M",
      ...(mask !== null ? { maskPattern: mask } : {}),
    });
    for (const scale of SELF_CHECK_SCALES) {
      const { argb, dim } = rasterizeQrMatrix(matrix.data, scale);
      expect(decode(argb, dim)).toBe(INCIDENT_PAYLOAD);
    }
    expect(svg).toContain("<svg");
    // renderSVG зовёт encode с теми же опциями — SVG соответствует матрице.
    expect(svg).toBe(renderSVG(INCIDENT_PAYLOAD, {
      border: 2,
      ecc: "M",
      ...(mask !== null ? { maskPattern: mask } : {}),
    }));
  });

  it("equals the plain render when the auto-mask is already readable", () => {
    expect(renderScannableSvg(FRIENDLY_PAYLOAD, { ecc: "M", border: 2 }, decode)).toBe(
      renderSVG(FRIENDLY_PAYLOAD, { border: 2, ecc: "M" }),
    );
  });

  it("is deterministic (same payload and options → same string)", () => {
    const first = renderScannableSvg(INCIDENT_PAYLOAD, { ecc: "M", border: 2 }, decode);
    const second = renderScannableSvg(INCIDENT_PAYLOAD, { ecc: "M", border: 2 }, decode);
    expect(first).toBe(second);
  });
});

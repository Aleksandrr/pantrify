import { describe, expect, it } from "vitest";
import {
  SCAN_DETECTED_FORMATS,
  createBarcodeDetector,
  type BarcodeDetectorLike,
  type BarcodeDetectorConstructor,
} from "@/modules/scanner/barcode-detector";

/**
 * Фолбэк конструктора BarcodeDetector (итерация #60): WebKit не знает
 * upc_a и БРОСАЕТ на списке с ним — сканер целиком падал «не
 * поддерживается». Должен пересечься с getSupportedFormats() движка.
 */

/** Обычная function-выражение (конструируемая) с записью вызванных форматов. */
function recordingCtor(
  logic: (formats?: string[]) => BarcodeDetectorLike | never,
): { ctor: BarcodeDetectorConstructor; calls: (string[] | undefined)[] } {
  const calls: (string[] | undefined)[] = [];
  const ctor = function (this: unknown, options?: { formats?: string[] }) {
    calls.push(options?.formats);
    return logic(options?.formats);
  } as unknown as BarcodeDetectorConstructor;
  return { ctor, calls };
}

const OK: BarcodeDetectorLike = { detect: async () => [] };

describe("createBarcodeDetector", () => {
  it("passes the full format list through on a fully-capable engine (Chrome Android)", async () => {
    const { ctor, calls } = recordingCtor(() => OK);
    const detector = await createBarcodeDetector(ctor);
    expect(calls).toEqual([[...SCAN_DETECTED_FORMATS]]);
    expect(detector).toBe(OK);
  });

  it("intersects with getSupportedFormats when the engine rejects upc_a (Safari 17+)", async () => {
    const { ctor, calls } = recordingCtor((formats) => {
      if (formats?.includes("upc_a")) throw new Error("unsupported format");
      return OK;
    });
    ctor.getSupportedFormats = async () => ["qr_code", "ean_13", "code_128"];

    const detector = await createBarcodeDetector(ctor);
    // Первая попытка (полный список) бросила, вторая — пересечение без upc_a.
    expect(calls[0]).toEqual([...SCAN_DETECTED_FORMATS]);
    expect(calls[1]).toEqual(["ean_13", "code_128", "qr_code"]);
    expect(detector).toBe(OK);
    // qr_code остался — QR-этикетки читаются даже на «урезанном» движке.
    expect(calls[1]).toContain("qr_code");
  });

  it("constructs without options when the engine reports nothing usable", async () => {
    const { ctor, calls } = recordingCtor((formats) => {
      if (formats !== undefined) throw new Error("nope");
      return OK;
    });
    ctor.getSupportedFormats = async () => [];

    const detector = await createBarcodeDetector(ctor);
    // Первая попытка бросила, пересечение пусто — конструктор без опций.
    expect(calls[0]).toEqual([...SCAN_DETECTED_FORMATS]);
    expect(calls[1]).toBeUndefined();
    expect(detector).toBe(OK);
  });

  it("propagates a hard failure (engine without getSupportedFormats that always throws)", async () => {
    const { ctor } = recordingCtor(() => {
      throw new Error("broken engine");
    });
    await expect(createBarcodeDetector(ctor)).rejects.toThrow("broken engine");
  });

  it("survives an engine whose getSupportedFormats itself rejects", async () => {
    const { ctor, calls } = recordingCtor((formats) => {
      if (formats !== undefined && formats.includes("upc_a")) throw new Error("unsupported");
      return OK;
    });
    ctor.getSupportedFormats = () => Promise.reject(new Error("enum failed"));

    const detector = await createBarcodeDetector(ctor);
    // Пересечение пусто (.catch → []) → конструктор без опций.
    expect(calls[1]).toBeUndefined();
    expect(detector).toBe(OK);
  });
});

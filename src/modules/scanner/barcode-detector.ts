/**
 * Нативный BarcodeDetector сканера (итерация #60).
 *
 * Конструктор с полным списком форматов бросает на движках, где хоть один
 * формат не поддержан: WebKit BarcodeDetector (Safari 17+) не знает upc_a —
 * раньше это убивало сканер целиком («не поддерживается», камера глохла).
 * Фолбэк: пересекаем список с getSupportedFormats() самого движка; пусто —
 * конструктор без опций (движок берёт свои дефолты). Типы вынесены сюда же:
 * в TS DOM-либе BarcodeDetector ещё нет.
 */

/** Native BarcodeDetector typings (not in TS DOM lib yet). */
export interface BarcodeDetectorLike {
  detect(source: CanvasImageSource): Promise<{ rawValue: string }[]>;
}

export interface BarcodeDetectorConstructor {
  new (options?: { formats?: string[] }): BarcodeDetectorLike;
  /** Supported format names per engine (Safari's list omits upc_a). */
  getSupportedFormats?: () => Promise<string[]>;
}

export const SCAN_DETECTED_FORMATS = [
  "ean_13",
  "ean_8",
  "code_128",
  "code_39",
  "upc_a",
  "upc_e",
  "itf",
  "qr_code",
] as const;

/** Detector for the scanner loop, with the Safari-style format fallback. */
export async function createBarcodeDetector(
  ctor: BarcodeDetectorConstructor,
): Promise<BarcodeDetectorLike> {
  try {
    return new ctor({ formats: [...SCAN_DETECTED_FORMATS] });
  } catch {
    const supported = await ctor.getSupportedFormats?.().catch(() => [] as string[]);
    const usable = SCAN_DETECTED_FORMATS.filter((format) => supported?.includes(format));
    if (usable.length === 0) return new ctor();
    return new ctor({ formats: [...usable] });
  }
}

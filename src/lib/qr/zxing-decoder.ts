/**
 * Клей self-check к декодеру сканера (итерация #60). Загружается ТОЛЬКО
 * динамическим импортом из use-scannable-qr.ts: статический импорт утащил
 * бы @zxing/library (~350 КБ) в каждый чанк вида. Сканер уже несёт ту же
 * библиотеку через свой ленивый @zxing/browser — сборка переиспользует
 * общий модуль, второй раз он не грузится.
 *
 * Декодер зеркалит путь фолбэка сканера: BrowserMultiFormatReader без
 * hints → MultiFormatReader.setHints(undefined) → decodeWithState над
 * BinaryBitmap(HybridBinarizer(...)). RGBLuminanceSource и canvas-версия
 * сканера на чистом 0/255-растре дают идентичную бинаризацию (формулы
 * яркости различаются только на цветных пикселях).
 *
 * Шум библиотеки гасится: порт ZXing пишет console.warn на КАЖДЫЙ
 * «non-ReaderException» мультиформатного прохода (нормальный промах
 * читателя, не ошибка) — без фильтра перебор масок залил бы консоль
 * пользователя десятками жёлтых строк.
 */

import { BinaryBitmap, HybridBinarizer, MultiFormatReader, RGBLuminanceSource } from "@zxing/library";
import type { RasterDecoder } from "./scannable-svg";

/** Префикс журнала порта ZXing («MultiFormatReader: …»). */
const ZXING_LOG_PREFIX = "MultiFormatReader:";

/** Синхронное окно с подавленным шумом ZXing; прочие warn'ы проходят. */
function quietZxingLogs<T>(run: () => T): T {
  const original = console.warn;
  console.warn = (...args: unknown[]) => {
    if (typeof args[0] === "string" && args[0].startsWith(ZXING_LOG_PREFIX)) return;
    original(...args);
  };
  try {
    return run();
  } finally {
    console.warn = original;
  }
}

/** Декодер, эквивалентный фолбэку сканера (Firefox/десктопный Chrome). */
export function createScannerFallbackDecoder(): RasterDecoder {
  const reader = new MultiFormatReader();
  reader.setHints(undefined);
  return (argb, dim) => {
    const bitmap = new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(argb, dim, dim)));
    try {
      return quietZxingLogs(() => reader.decodeWithState(bitmap))?.getText() ?? null;
    } catch {
      // NotFoundException/ChecksumException — нормальный «не прочиталось»;
      // любые прочие исключения декодера тоже гаснут: self-check вернёт null.
      return null;
    } finally {
      reader.reset();
    }
  };
}

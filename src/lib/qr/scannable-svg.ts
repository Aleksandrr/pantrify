/**
 * «Скан-совместимый» рендер QR-этикеток (итерация #60).
 *
 * Живой инцидент: этикетка «Кухонный инвентарь» (URL-форма ~76 символов)
 * читалась штатной камерой телефона, но НЕ читалась собственным сканером
 * приложения. Диагноз (scripts/iter60-*.mjs): uqr подбирает маску по
 * штрафам стандарта и для этого payload выбрал маску 2 — а декодер
 * @zxing/library 0.23 (фолбэк сканера в Firefox / десктопных Chrome, iOS<17)
 * на ней ловит ЛОЖНЫЙ finder-паттерн в области данных при ≥6 px/модуль:
 * top-right «находится» в (186,117) вместо (213,33), размер ломается,
 * NotFoundException — даже на ИДЕАЛЬНОМ растре (замер: 0 расхождений
 * бинаризации). Прочие масштабы и маски декодируются; какая маска «плохая»
 * зависит от payload (маска 7 плоха для 3 из 4 тестовых payload'ов, 0 и 3 —
 * для других) — универсально «безопасной» маски нет.
 *
 * Решение: перед печатью этикетка самопроверяется РОВНО тем декодером,
 * которым читает сканер (MultiFormatReader без hints + HybridBinarizer —
 * путь BrowserMultiFormatReader.decodeBitmap). Перебираем маски и берём
 * первую, чья матрица декодируется на всех контрольных масштабах; если
 * авто-маска uqr уже проходит — сохраняем её (визуально ничего не меняется).
 * Нативный BarcodeDetector (Android Chrome, Safari 17+) все маски читает и
 * раньше — генерация лишь перестаёт наступать на грабли своего же фолбэка.
 *
 * Ядро здесь чистое (uqr + чистый растр); @zxing/library подтягивается
 * ДИНАМИЧЕСКИ отдельным модулем (zxing-decoder.ts) — иначе ~350 КБ декодера
 * уехали бы в каждый чанк вида (все списки импортируют QR-этикетки
 * статически).
 */

import { encode, renderSVG } from "uqr";

/** Уровень коррекции (совпадает с настройкой пакетной печати, #51). */
export type QrEcc = "L" | "M" | "Q" | "H";

export interface QrRenderOptions {
  ecc: QrEcc;
  /** Тихая зона в модулях (как у этикеток приложения — 2). */
  border?: number | undefined;
}

/**
 * Контрольные масштабы self-check, px/модуль: 2 — код далеко/мелко; 4–6 —
 * «домашняя» зона 640×480; 8–12 — близкий план камер 720p/1080p. Именно в
 * зоне ≥6 декодер и ловил ложный finder (инцидент #60).
 */
export const SELF_CHECK_SCALES = [2, 4, 6, 8, 10, 12] as const;

/**
 * Порядок перебора масок, когда авто-маска не прошла: по калибровке
 * (scripts/iter60-calibrate.mjs) маски 5/6 проваливались реже всех, 2 и 7 —
 * чаще всех. Порядок влияет только на то, КАКАЯ читаемая маска будет выбрана
 * (все кандидатки уже прошли проверку).
 */
const MASK_CANDIDATE_ORDER = [5, 6, 0, 3, 1, 4, 2, 7] as const;

/** Декодер растра: ровно сигнатура пути сканера (см. zxing-decoder.ts). */
export type RasterDecoder = (argb: Int32Array, dim: number) => string | null;

/** Растер матрицы в ARGB-массив (чёрный модуль = 0xFF000000, белый = 0xFFFFFFFF). */
export function rasterizeQrMatrix(
  matrix: readonly (readonly boolean[])[],
  scale: number,
): { argb: Int32Array; dim: number } {
  const size = matrix.length;
  const dim = size * scale;
  const argb = new Int32Array(dim * dim).fill(-1); // белый 0xFFFFFFFF
  const black = -16777216; // 0xFF000000
  for (let y = 0; y < size; y++) {
    const row = matrix[y];
    if (row === undefined) continue;
    for (let x = 0; x < size; x++) {
      if (!row[x]) continue;
      for (let dy = 0; dy < scale; dy++) {
        const base = (y * scale + dy) * dim;
        for (let dx = 0; dx < scale; dx++) argb[base + x * scale + dx] = black;
      }
    }
  }
  return { argb, dim };
}

/** Матрица декодируется на ВСЕХ контрольных масштабах (ранний выход). */
function matrixDecodesAtAllScales(
  matrix: readonly (readonly boolean[])[],
  payload: string,
  decode: RasterDecoder,
): boolean {
  for (const scale of SELF_CHECK_SCALES) {
    const { argb, dim } = rasterizeQrMatrix(matrix, scale);
    if (decode(argb, dim) !== payload) return false;
  }
  return true;
}

/**
 * Маска, читаемая собственным сканером: null = оставить авто-выбор uqr
 * (он уже прошёл проверку, или не нашлось лучшего — этикетка всё равно
 * валидна по стандарту, её читают нативные детекторы/штатные камеры).
 */
export function pickScannerFriendlyMask(
  payload: string,
  options: QrRenderOptions,
  decode: RasterDecoder,
): number | null {
  const border = options.border ?? 2;
  const base = { border, ecc: options.ecc };
  if (matrixDecodesAtAllScales(encode(payload, base).data, payload, decode)) return null;
  for (const mask of MASK_CANDIDATE_ORDER) {
    const candidate = encode(payload, { ...base, maskPattern: mask });
    if (matrixDecodesAtAllScales(candidate.data, payload, decode)) return mask;
  }
  return null;
}

/**
 * SVG этикетки с самопроверкой: renderSVG вызывает encode с теми же
 * опциями, что и проверка выше, — выбранная маска попадает в печать ровно
 * в том виде, в котором была верифицирована.
 */
export function renderScannableSvg(
  payload: string,
  options: QrRenderOptions,
  decode: RasterDecoder,
): string {
  const border = options.border ?? 2;
  const mask = pickScannerFriendlyMask(payload, options, decode);
  return renderSVG(
    payload,
    mask === null ? { border, ecc: options.ecc } : { border, ecc: options.ecc, maskPattern: mask },
  );
}

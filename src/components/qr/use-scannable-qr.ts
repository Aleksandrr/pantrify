"use client";

import { useEffect, useMemo, useState } from "react";
import { renderSVG } from "uqr";
import {
  renderScannableSvg,
  type QrEcc,
  type QrRenderOptions,
  type RasterDecoder,
} from "@/lib/qr/scannable-svg";

/**
 * Двухстадийный рендер QR-этикеток (итерация #60).
 *
 * Стадия 1 — производная на рендере: верифицированный SVG из кэшей
 * (модульный или стейт хука), иначе авто-маска uqr. Картинка есть в первом
 * же кадре, как и до фикса; при смене входов (payload/ecc/border) откат к
 * авто-маске происходит сам — ничего не «сбрасывается» эффектом.
 *
 * Стадия 2 — эффект: динамически подтягивается декодер сканера, каждая
 * уникальная этикетка самопроверяется (scannable-svg.ts) и неудачная маска
 * заменяется читаемой. Между payload'ами — yield setTimeout(0): проверка
 * одного кода стоит десятки мс, пакет из 50 не должен замораживать превью
 * печати.
 *
 * Верифицированные SVG кэшируются дважды: стейт хука (быстрые ререндеры) и
 * модульный кэш (повторное открытие диалога и копии этикеток в пакете не
 * платят повторно). Кэш ограничен — при переполнении сбрасывается целиком
 * (этикеток существенно меньше сотен, край все равно холодный).
 */

const CACHE_LIMIT = 256;
const svgCache = new Map<string, string>();

function cacheKey(payload: string, ecc: QrEcc, border: number): string {
  return `${ecc}|${border}|${payload}`;
}

function cachedOrAutoSvg(payload: string, ecc: QrEcc, border: number): string {
  const key = cacheKey(payload, ecc, border);
  const cached = svgCache.get(key);
  if (cached !== undefined) return cached;
  return renderSVG(payload, { border, ecc });
}

function cachePut(payload: string, ecc: QrEcc, border: number, svg: string): void {
  if (svgCache.size >= CACHE_LIMIT) svgCache.clear();
  svgCache.set(cacheKey(payload, ecc, border), svg);
}

/** Только для тестов: очистить модульный кэш между проверками. */
export function __resetScannableQrCache(): void {
  svgCache.clear();
}

/**
 * SVG-строки по payload'ам. Массив payload'ов должен быть стабильным между
 * рендерами потребителя (useMemo на стороне вызова) — эффект перезапускается
 * по смене входов.
 */
export function useScannableQrSvgs(
  payloads: readonly string[],
  options: QrRenderOptions,
): ReadonlyMap<string, string> {
  const ecc = options.ecc;
  const border = options.border ?? 2;

  // Стейт хранит только ВЕРИФИЦИРОВАННЫЕ значения, ключ — полный
  // (ecc|border|payload): смена ecc не подмешивает старые проверки.
  const [verified, setVerified] = useState<ReadonlyMap<string, string>>(() => new Map());

  // Стадия 1 — резолв на рендере: верифицированное или авто.
  const resolved = useMemo(() => {
    const map = new Map<string, string>();
    for (const payload of payloads) {
      const key = cacheKey(payload, ecc, border);
      map.set(payload, verified.get(key) ?? cachedOrAutoSvg(payload, ecc, border));
    }
    return map;
  }, [payloads, verified, ecc, border]);

  // Стадия 2 — верификация тем же декодером, что читает сканер.
  useEffect(() => {
    const unique = [...new Set(payloads)];
    let cancelled = false;
    void (async () => {
      let decode: RasterDecoder;
      try {
        const { createScannerFallbackDecoder } = await import("@/lib/qr/zxing-decoder");
        decode = createScannerFallbackDecoder();
      } catch {
        return; // чанк декодера не загрузился — остаёмся на авто-маске
      }
      for (const payload of unique) {
        if (cancelled) return;
        const key = cacheKey(payload, ecc, border);
        let svg = svgCache.get(key);
        if (svg === undefined) {
          svg = renderScannableSvg(payload, { ecc, border }, decode);
          cachePut(payload, ecc, border, svg);
          const fresh = svg;
          setVerified((prev) => {
            if (prev.get(key) === fresh) return prev;
            const next = new Map(prev);
            next.set(key, fresh);
            return next;
          });
        }
        // yield между payload'ами — пакетная печать не блокирует UI.
        await new Promise((resolve) => {
          setTimeout(resolve, 0);
        });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [payloads, ecc, border]);

  return resolved;
}

/** Одиночная этикетка (диалог карточки записи) — обёртка над массивным хуком. */
export function useScannableQrSvg(payload: string, options: QrRenderOptions): string {
  const payloads = useMemo(() => [payload], [payload]);
  const svgs = useScannableQrSvgs(payloads, options);
  return svgs.get(payload) ?? renderSVG(payload, { border: options.border ?? 2, ecc: options.ecc });
}

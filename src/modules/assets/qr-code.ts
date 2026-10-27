/**
 * QR-этикетки своих разделов (plans/020) — историческая точка входа.
 *
 * Итерация #50: вся схема payload/парсинга обобщена на все разделы и живёт
 * в lib/qr-deeplink.ts (активы, склад, рецепты, хозяйство). Этот модуль
 * остаётся тонкой обёрткой над ней для пары мест, которым нужен именно
 * asset-таргет (сканер: валидация записи перед deep-link'ом).
 */

import { buildQrPayload as buildDeepLinkPayload, parseQrPayload, type QrViewTarget } from "@/lib/qr-deeplink";

/** Backwards-compatible asset target (plans/020 consumers). */
export interface AssetQrTarget {
  entityName: string;
  recordId: number;
}

function toAssetTarget(target: QrViewTarget | null): AssetQrTarget | null {
  if (target === null || target.kind !== "assets" || target.entityName === undefined) return null;
  return { entityName: target.entityName, recordId: target.id };
}

/** Absolute deep link for a record (PUBLIC_APP_URL form, iteration #48). */
export function buildAssetQrUrl(appUrl: string, entityName: string, recordId: number): string {
  return buildDeepLinkPayload({ kind: "assets", id: recordId, entityName }, appUrl);
}

/**
 * The payload stored in a printed QR label. With a configured appUrl the
 * label carries the absolute URL (works outside the app); without one it
 * keeps the legacy kladovaya:// scheme.
 */
export function buildAssetQrPayload(entityName: string, recordId: number, appUrl: string | null = null): string {
  return buildDeepLinkPayload({ kind: "assets", id: recordId, entityName }, appUrl);
}

/**
 * Parse a scanned string into an asset target. Strict: matches our exact
 * legacy scheme (lowercase slug, positive integer id) or an http(s) URL
 * whose query carries the assets deep-link (view=assets + entity + id);
 * barcodes, foreign URLs and garbage all return null and keep flowing
 * through the normal barcode path.
 */
export function parseAssetQrCode(raw: string): AssetQrTarget | null {
  return toAssetTarget(parseQrPayload(raw));
}

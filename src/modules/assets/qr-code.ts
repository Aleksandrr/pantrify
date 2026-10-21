/**
 * QR-этикетки своих разделов (plans/020, iteration #22): чисто клиентская
 * схема поверх неизменённого API Grocy. Содержимое кода — наше собственное
 * соглашение
 *
 *   kladovaya://asset/{entityName}/{rowId}
 *
 * entityName — slug раздела (userentity.name, тот же алфавит, что у ?entity=
 * во view-router), rowId — id записи (/objects/userobjects). Сканер проверяет
 * префикс ДО обращения к barcode-API Grocy; генерация и печать — UI-only.
 */

/** Mirror of view-router's ?entity= slug rule (lowercase ascii). */
const ENTITY_SLUG = /^[a-z0-9-]+$/;

export const QR_ASSET_PREFIX = "kladovaya://asset/";

export interface AssetQrTarget {
  entityName: string;
  recordId: number;
}

/** The payload stored in a printed QR label. */
export function buildAssetQrPayload(entityName: string, recordId: number): string {
  return `${QR_ASSET_PREFIX}${entityName}/${recordId}`;
}

/**
 * Parse a scanned string into an asset target. Strict: only our exact scheme
 * (lowercase slug, positive integer id) matches; barcodes, URLs, other
 * schemes and garbage all return null and keep flowing through the normal
 * barcode path.
 */
export function parseAssetQrCode(raw: string): AssetQrTarget | null {
  if (!raw.startsWith(QR_ASSET_PREFIX)) return null;
  const rest = raw.slice(QR_ASSET_PREFIX.length);
  const slash = rest.lastIndexOf("/");
  if (slash <= 0) return null;
  const entityName = rest.slice(0, slash);
  const idText = rest.slice(slash + 1);
  if (!ENTITY_SLUG.test(entityName) || !/^\d+$/.test(idText)) return null;
  const recordId = Number.parseInt(idText, 10);
  if (!Number.isSafeInteger(recordId) || recordId <= 0) return null;
  return { entityName, recordId };
}

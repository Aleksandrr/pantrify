/**
 * QR-этикетки своих разделов (plans/020, iteration #22): чисто клиентская
 * схема поверх неизменённого API Grocy.
 *
 * Итерация #48 — два формата содержимого:
 *
 *   1) URL (основной, когда задан PUBLIC_APP_URL в .env):
 *        https://<server>/?view=assets&entity=<entityName>&id=<rowId>
 *      Это ровно тот deep-link, который строит внутренний view-router
 *      (/?view=assets&entity=…&id=…), поэтому код, отсканированный ВНЕ
 *      приложения камерой телефона, открывает запись в обычном браузере,
 *      а внутри приложения сканер распознаёт его так же, как родной формат.
 *
 *   2) Легаси-схема (фолбэк, когда адрес сервера не настроен):
 *        kladovaya://asset/{entityName}/{rowId}
 *
 * entityName — slug раздела (userentity.name, тот же алфавит, что у ?entity=
 * во view-router), rowId — id записи (/objects/userobjects). Сканер проверяет
 * оба префикса ДО обращения к barcode-API Grocy; генерация и печать — UI-only.
 */

/** Mirror of view-router's ?entity= slug rule (lowercase ascii). */
const ENTITY_SLUG = /^[a-z0-9-]+$/;

export const QR_ASSET_PREFIX = "kladovaya://asset/";

export interface AssetQrTarget {
  entityName: string;
  recordId: number;
}

/** Validate an entity/id pair into a target (shared by both payload forms). */
function parseTarget(entityName: string, idText: string): AssetQrTarget | null {
  if (!ENTITY_SLUG.test(entityName) || !/^\d+$/.test(idText)) return null;
  const recordId = Number.parseInt(idText, 10);
  if (!Number.isSafeInteger(recordId) || recordId <= 0) return null;
  return { entityName, recordId };
}

/**
 * The deep-link query the app's own router understands — the single source
 * of the URL shape for both the QR generator and the parser.
 */
export const ASSET_QR_QUERY_KEYS = {
  view: "view",
  entity: "entity",
  id: "id",
} as const;

/** Absolute deep link for a record (PUBLIC_APP_URL form, iteration #48). */
export function buildAssetQrUrl(appUrl: string, entityName: string, recordId: number): string {
  const base = appUrl.endsWith("/") ? appUrl.slice(0, -1) : appUrl;
  return `${base}/?view=assets&entity=${encodeURIComponent(entityName)}&id=${recordId}`;
}

/**
 * The payload stored in a printed QR label. With a configured appUrl the
 * label carries the absolute URL (works outside the app); without one it
 * keeps the legacy kladovaya:// scheme.
 */
export function buildAssetQrPayload(entityName: string, recordId: number, appUrl: string | null = null): string {
  return appUrl !== null ? buildAssetQrUrl(appUrl, entityName, recordId) : `${QR_ASSET_PREFIX}${entityName}/${recordId}`;
}

/**
 * Parse a scanned string into an asset target. Strict: matches our exact
 * legacy scheme (lowercase slug, positive integer id) or an http(s) URL
 * whose query carries the assets deep-link (view=assets + entity + id);
 * barcodes, foreign URLs and garbage all return null and keep flowing
 * through the normal barcode path.
 */
export function parseAssetQrCode(raw: string): AssetQrTarget | null {
  // Legacy scheme (labels printed before PUBLIC_APP_URL existed).
  if (raw.startsWith(QR_ASSET_PREFIX)) {
    const rest = raw.slice(QR_ASSET_PREFIX.length);
    const slash = rest.lastIndexOf("/");
    if (slash <= 0) return null;
    return parseTarget(rest.slice(0, slash), rest.slice(slash + 1));
  }
  // Absolute URL form (iteration #48): any http(s) link shaped like our own
  // deep link. The host is deliberately NOT pinned to PUBLIC_APP_URL — the
  // deployment address may change after labels are printed, and a QR scanned
  // by a phone browser lands on the URL itself anyway.
  if (/^https?:\/\//i.test(raw)) {
    try {
      const url = new URL(raw);
      if (url.searchParams.get(ASSET_QR_QUERY_KEYS.view) !== "assets") return null;
      return parseTarget(
        url.searchParams.get(ASSET_QR_QUERY_KEYS.entity) ?? "",
        url.searchParams.get(ASSET_QR_QUERY_KEYS.id) ?? "",
      );
    } catch {
      return null;
    }
  }
  return null;
}

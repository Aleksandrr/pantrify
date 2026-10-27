/**
 * Deep-link QR-этикетки для всех разделов (итерация #50 — обобщение схемы
 * assets из plans/020 / #48 на склад, рецепты и хозяйство).
 *
 * Два формата содержимого — как у активов:
 *
 *   1) URL (основной, когда задан PUBLIC_APP_URL в .env):
 *        https://<server>/?view=product&id=42
 *        https://<server>/?view=recipe&id=7
 *        https://<server>/?view=household&tab=chores&id=3
 *        https://<server>/?view=assets&entity=<slug>&id=5
 *      Это ровно те deep-link'и, которые строит внутренний view-router
 *      (app-shell/view-router.ts): код, отсканированный камерой телефона ВНЕ
 *      приложения, открывает запись в обычном браузере, а внутри приложения
 *      сканер маршрутизирует по тому же правилу.
 *
 *   2) Легаси-схема (фолбэк без настроенного адреса):
 *        kladovaya://asset/{entityName}/{rowId}   — этикетки с 0.25
 *        kladovaya://product/{id} · …/recipe/{id} · …/chore/{id} ·
 *        kladovaya://task/{id} · …/battery/{id} · …/equipment/{id}
 *
 * Сканер проверяет оба семейства ДО обращения к barcode-API Grocy;
 * генерация и печать этикеток — чисто UI.
 */

/** Mirror of view-router's ?entity= slug rule (lowercase ascii). */
const ENTITY_SLUG = /^[a-z0-9-]+$/;

export const QR_SCHEME = "kladovaya://";

/** Разделы, чьи записи можно распечатать как QR-этикетку. */
export type QrViewKind = "assets" | "product" | "recipe" | "chore" | "task" | "battery" | "equipment";

export interface QrViewTarget {
  kind: QrViewKind;
  /** id записи (product/recipe/chore/task/battery/equipment/object id). */
  id: number;
  /** Slug раздела — только для kind === "assets". */
  entityName?: string | undefined;
}

/** Легаси-путь каждого раздела (форма без PUBLIC_APP_URL). */
const LEGACY_PATH: Record<QrViewKind, string> = {
  assets: "asset",
  product: "product",
  recipe: "recipe",
  chore: "chore",
  task: "task",
  battery: "battery",
  equipment: "equipment",
};

/** Query view= каждого раздела (совпадает с константами view-router). */
const VIEW_PARAM: Record<QrViewKind, string> = {
  assets: "assets",
  product: "product",
  recipe: "recipe",
  chore: "household",
  task: "household",
  battery: "household",
  equipment: "household",
};

/** Household-табы с deep-link'ом ?tab=. */
const HOUSEHOLD_TAB: Partial<Record<QrViewKind, string>> = {
  chore: "chores",
  task: "tasks",
  battery: "batteries",
  equipment: "equipment",
};

/** Validate a target: positive integer id, entity slug for assets. */
function validateTarget(kind: QrViewKind, id: number, entityName?: string): QrViewTarget | null {
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  if (kind === "assets" && (entityName === undefined || !ENTITY_SLUG.test(entityName))) return null;
  return kind === "assets" ? { kind, id, entityName } : { kind, id };
}

/**
 * The deep-link query the app's own router understands — the single source
 * of the URL shape for both the QR generator and the parser.
 */
export function buildQrUrl(appUrl: string, target: QrViewTarget): string {
  const base = appUrl.endsWith("/") ? appUrl.slice(0, -1) : appUrl;
  const params = new URLSearchParams();
  params.set("view", VIEW_PARAM[target.kind]);
  const tab = HOUSEHOLD_TAB[target.kind];
  if (tab !== undefined) params.set("tab", tab);
  if (target.kind === "assets") params.set("entity", target.entityName ?? "");
  params.set("id", String(target.id));
  return `${base}/?${params.toString()}`;
}

/**
 * The payload stored in a printed QR label. With a configured appUrl the
 * label carries the absolute URL (works outside the app); without one it
 * keeps the legacy kladovaya:// scheme.
 */
export function buildQrPayload(target: QrViewTarget, appUrl: string | null = null): string {
  if (appUrl !== null) return buildQrUrl(appUrl, target);
  return target.kind === "assets"
    ? `${QR_SCHEME}asset/${target.entityName}/${target.id}`
    : `${QR_SCHEME}${LEGACY_PATH[target.kind]}/${target.id}`;
}

/** Parse an id from a legacy scheme tail: "{prefix}/{id}" (strict). */
function parseLegacyId(rest: string): { id: number } | null {
  if (!/^\d+$/.test(rest)) return null;
  const id = Number.parseInt(rest, 10);
  return Number.isSafeInteger(id) && id > 0 ? { id } : null;
}

/**
 * Parse a scanned string into any section's target. Strict: matches our
 * exact legacy schemes or an http(s) URL whose query carries one of our
 * deep-links; barcodes, foreign URLs and garbage all return null and keep
 * flowing through the normal barcode path.
 */
export function parseQrPayload(raw: string): QrViewTarget | null {
  if (!raw.startsWith(QR_SCHEME)) {
    return parseUrlForm(raw);
  }
  const rest = raw.slice(QR_SCHEME.length);
  // Assets keep the two-segment legacy form: asset/{entity}/{id}.
  if (rest.startsWith("asset/")) {
    const tail = rest.slice("asset/".length);
    const slash = tail.lastIndexOf("/");
    if (slash <= 0) return null;
    const entityName = tail.slice(0, slash);
    const id = parseLegacyId(tail.slice(slash + 1));
    return id !== null ? validateTarget("assets", id.id, entityName) : null;
  }
  // Every other section is a single-segment form: {kind}/{id}.
  for (const kind of ["product", "recipe", "chore", "task", "battery", "equipment"] as const) {
    if (!rest.startsWith(`${kind}/`)) continue;
    const id = parseLegacyId(rest.slice(`${kind}/`.length));
    return id !== null ? validateTarget(kind, id.id) : null;
  }
  return null;
}

/** URL form: any http(s) link shaped like one of our own deep links. */
function parseUrlForm(raw: string): QrViewTarget | null {
  if (!/^https?:\/\//i.test(raw)) return null;
  // The host is deliberately NOT pinned to PUBLIC_APP_URL — the deployment
  // address may change after labels are printed, and a QR scanned by a
  // phone browser lands on the URL itself anyway.
  try {
    const url = new URL(raw);
    const view = url.searchParams.get("view");
    const idText = url.searchParams.get("id") ?? "";
    if (view === "assets") {
      return validateTarget("assets", parseId(idText), url.searchParams.get("entity") ?? "");
    }
    if (view === "product" || view === "recipe") {
      return validateTarget(view, parseId(idText));
    }
    if (view === "household") {
      const tab = url.searchParams.get("tab");
      const kind = tab === "chores" ? "chore" : tab === "tasks" ? "task" : tab === "batteries" ? "battery" : tab === "equipment" ? "equipment" : null;
      return kind !== null ? validateTarget(kind, parseId(idText)) : null;
    }
    return null;
  } catch {
    return null;
  }
}

function parseId(text: string): number {
  // Strict digits-only: parseInt would happily read "1.5" as 1 or "12abc"
  // as 12 — malformed ids must fail closed (test: id=1.5 → null).
  if (!/^\d+$/.test(text)) return Number.NaN;
  return Number.parseInt(text, 10);
}

/** Route tuple the app-shell's navigate() understands (view-router terms). */
export interface QrRoute {
  view: "assets" | "product" | "recipe" | "household";
  id?: number | undefined;
  tab?: "chores" | "tasks" | "batteries" | "equipment" | undefined;
  entity?: string | undefined;
}

/**
 * Map a parsed QR target onto the view-router's navigate() tuple — the
 * single source of «target → route» for the in-app scanner (iteration #50).
 * The same mapping is what a phone browser does with the URL form: the
 * target views own the «record not found» UX for stale labels.
 */
export function navigateQrTarget(target: QrViewTarget): QrRoute {
  switch (target.kind) {
    case "assets":
      return { view: "assets", id: target.id, entity: target.entityName };
    case "product":
      return { view: "product", id: target.id };
    case "recipe":
      return { view: "recipe", id: target.id };
    case "chore":
      return { view: "household", id: target.id, tab: "chores" };
    case "task":
      return { view: "household", id: target.id, tab: "tasks" };
    case "battery":
      return { view: "household", id: target.id, tab: "batteries" };
    case "equipment":
      return { view: "household", id: target.id, tab: "equipment" };
  }
}

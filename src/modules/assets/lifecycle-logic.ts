import {
  isListUserfield,
  userfieldInitialValue,
  type Userfield,
  type UserobjectRow,
} from "@/lib/grocy/schemas/custom";
import { formatUserfieldValue } from "@/modules/master-data/userfield-controls";

/**
 * Asset lifecycle conventions (iteration #14, plans/014) — pure logic, no I/O.
 *
 * Detection is by CONVENTION: a status field is a list-type userfield whose
 * name or caption reads "статус"/"status". Sections created by our "keep a
 * journal" checkbox get exactly these names, and hand-made sections that
 * follow the same convention light up automatically.
 */

const STATUS_NAME_RE = /^(статус|status|состояние|state)(-\d+)?$/;
const STATUS_CAPTIONS = new Set(["статус", "status", "состояние", "state"]);

/** Find the section's status field (list-type + conventional name/caption). */
export function findStatusField(fields: readonly Userfield[]): Userfield | null {
  return (
    fields.find(
      (field) =>
        isListUserfield(field) &&
        (STATUS_NAME_RE.test(field.name.trim().toLowerCase()) ||
          STATUS_CAPTIONS.has(field.caption.trim().toLowerCase())),
    ) ?? null
  );
}

/**
 * "Retired" statuses (Snipe-IT's archived pattern): records in these states
 * are excluded from the default «Активные» list view. Exact (case-insensitive)
 * match — a renamed value simply stops being hidden, which is harmless.
 */
const INACTIVE_STATUSES = new Set([
  "продан",
  "продано",
  "продана",
  "списан",
  "списано",
  "списана",
  "утилизирован",
  "утилизировано",
  "sold",
  "scrapped",
  "retired",
  "disposed",
  "archived",
]);

export function isInactiveStatus(value: string): boolean {
  return INACTIVE_STATUSES.has(value.trim().toLowerCase());
}

/** A field name that does not collide with the taken set ("status" → "status-2"). */
export function uniqueFieldName(desired: string, taken: ReadonlySet<string>): string {
  if (!taken.has(desired)) return desired;
  for (let suffix = 2; ; suffix++) {
    const candidate = `${desired}-${suffix}`;
    if (!taken.has(candidate)) return candidate;
  }
}

/** Status filter values of the list chips («active» / «all» are synthetic). */
export const STATUS_FILTER_ACTIVE = "active";
export const STATUS_FILTER_ALL = "all";

/** Rows surviving the status filter: «Активные» hides retired-like statuses. */
export function applyStatusFilter(
  rows: readonly UserobjectRow[],
  statusField: Userfield | null,
  filter: string,
): UserobjectRow[] {
  if (statusField === null || filter === STATUS_FILTER_ALL) return [...rows];
  if (filter === STATUS_FILTER_ACTIVE) {
    return rows.filter((row) => !isInactiveStatus(row.values[statusField.name] ?? ""));
  }
  return rows.filter((row) => (row.values[statusField.name] ?? "") === filter);
}

/** How many rows have each status value (rows without a value are skipped). */
export function countByStatus(
  rows: readonly UserobjectRow[],
  statusField: Userfield,
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const value = row.values[statusField.name] ?? "";
    if (value.length === 0) continue;
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return counts;
}

/** Journal rows of one asset, newest first (row_created_timestamp is the
 *  transition moment — ISO-ish strings sort lexicographically). */
export function journalEntriesForAsset(
  rows: readonly UserobjectRow[],
  assetId: number,
): UserobjectRow[] {
  return rows
    .filter((row) => Number(row.values["asset_id"]) === assetId)
    .sort((a, b) => b.row_created_timestamp.localeCompare(a.row_created_timestamp));
}

/** One field value change of a record save — the unit the journal stores. */
export interface RecordFieldChange {
  field: Userfield;
  from: string;
  to: string;
}

/**
 * Per-field diff between the stored row and the submitted form (iteration
 * #40 — every CRUD change of a record's fields is journaled). Only fields
 * with a live definition are considered: a deleted field has no caption to
 * attribute, and its value must not resurrect on save.
 *
 * A field ABSENT from `previous` (a fresh record, or a field added to the
 * section after the record was created) journals only when the user actually
 * set something — untouched controls sit at their blank defaults
 * (checkbox "0", default_value), which is not a change worth a history row.
 */
export function diffRecordValues(
  fields: readonly Userfield[],
  previous: Record<string, string>,
  next: Record<string, string>,
): RecordFieldChange[] {
  const changes: RecordFieldChange[] = [];
  for (const field of fields) {
    const from = previous[field.name] ?? "";
    const to = next[field.name] ?? "";
    if (from === to) continue;
    if (!(field.name in previous) && to === userfieldInitialValue(field, undefined)) continue;
    changes.push({ field, from, to });
  }
  return changes;
}

/** The human title of a record row: the first table column's value, falling
 *  back to «#id» — one convention shared by the assets list and the record
 * card (moved here from asset-record, #15). */
export function recordTitle(
  columns: readonly Userfield[],
  row: UserobjectRow,
  fallbackTitle: (id: number) => string,
): string {
  const first = columns[0];
  if (first !== undefined && first.type !== "checkbox") {
    const rendered = formatUserfieldValue(first, row.values[first.name] ?? "");
    if (rendered.length > 0) return rendered;
  }
  return fallbackTitle(row.id);
}

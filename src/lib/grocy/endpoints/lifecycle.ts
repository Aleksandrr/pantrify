import {
  createObject,
  deleteObject,
  setUserfieldValues,
} from "./objects";
import {
  getUserentities,
  getUserfieldDefinitions,
  getUserobjects,
  getUserobjectRows,
} from "./custom";
import {
  journalEntityName,
  userentityFieldKey,
  type Userentity,
} from "../schemas/custom";

/**
 * Asset lifecycle endpoints (iteration #14, plans/014): a status field plus
 * date fields on a section, and one hidden journal entity per section that
 * records status transitions. Everything is built from the generic /objects
 * core — no Grocy changes. All creators are IDEMPOTENT (by name / existence)
 * so a partially failed setup can simply be retried.
 *
 * Verified live (gotchas №39, №40): PUT /userfields/{entity}/{id} merges by
 * key; DELETE /objects/userentities/{id} cascades NOTHING — every delete here
 * removes rows and field definitions explicitly.
 */

/** One userfield definition to ensure on an entity. */
export interface LifecycleFieldSpec {
  name: string;
  caption: string;
  type: string;
  /** Preset-list options (one per line) — ignored for non-list types. */
  config?: string | undefined;
  showAsColumn: boolean;
}

/** Captions for the fields the journal entity needs (localized by the caller). */
export interface JournalFieldLabels {
  assetId: string;
  /** The «which field changed» column (iteration #40 — record-edit entries). */
  field: string;
  from: string;
  to: string;
  comment: string;
  author: string;
}

/** Create the missing specs (matched by field name) on one entity key. */
export async function createLifecycleFields(
  entityKey: string,
  specs: readonly LifecycleFieldSpec[],
): Promise<void> {
  const existing = (await getUserfieldDefinitions())
    .filter((field) => field.entity === entityKey)
    .map((field) => field.name);
  const taken = new Set(existing);
  for (const spec of specs) {
    if (taken.has(spec.name)) continue;
    const body: Record<string, unknown> = {
      entity: entityKey,
      name: spec.name,
      caption: spec.caption,
      type: spec.type,
      show_as_column_in_tables: spec.showAsColumn ? 1 : 0,
      input_required: 0,
    };
    if (spec.config !== undefined && spec.config.length > 0) body.config = spec.config;
    await createObject("userfields", body);
  }
}

/**
 * Find (or create) the hidden journal entity of a section, ensuring its five
 * fields. Idempotent — safe to call on every enable and on every retry.
 */
export async function ensureJournalEntity(
  section: Userentity,
  journalCaption: string,
  fieldLabels: JournalFieldLabels,
): Promise<Userentity> {
  const name = journalEntityName(section.id);
  let entities = await getUserentities();
  let journal = entities.find((entity) => entity.name === name) ?? null;
  if (journal === null) {
    await createObject("userentities", {
      name,
      caption: journalCaption,
      show_in_sidebar_menu: 0,
    });
    entities = await getUserentities();
    journal = entities.find((entity) => entity.name === name) ?? null;
  }
  if (journal === null) {
    throw new Error("Journal entity was not created");
  }
  await createLifecycleFields(userentityFieldKey(journal.name), [
    { name: "asset_id", caption: fieldLabels.assetId, type: "number-integral", showAsColumn: true },
    { name: "field", caption: fieldLabels.field, type: "text-single-line", showAsColumn: true },
    { name: "from_status", caption: fieldLabels.from, type: "text-single-line", showAsColumn: true },
    { name: "to_status", caption: fieldLabels.to, type: "text-single-line", showAsColumn: true },
    { name: "comment", caption: fieldLabels.comment, type: "text-multi-line", showAsColumn: false },
    { name: "author", caption: fieldLabels.author, type: "text-single-line", showAsColumn: true },
  ]);
  return journal;
}

/** The «field» column is younger than the journal schema itself: journals
 *  created by earlier releases lack it, so it is ensured lazily (idempotent,
 *  matched by name) right before the first per-field append. */
export async function ensureJournalFieldColumn(
  journal: Userentity,
  caption: string,
): Promise<void> {
  await createLifecycleFields(userentityFieldKey(journal.name), [
    { name: "field", caption, type: "text-single-line", showAsColumn: true },
  ]);
}

/** One journal row: a field transition of a record. `field` (the caption of
 *  the changed field) is set by record-edit entries; status transitions keep
 *  it unset, matching rows written by earlier releases. */
export interface JournalEntryInput {
  assetId: number;
  field?: string | undefined;
  from: string;
  to: string;
  comment: string;
  author: string;
}

/** Append one journal row; the row's own row_created_timestamp is the moment
 *  of the transition (server-set — no separate date field to drift). */
export async function appendJournalEntry(
  journal: Userentity,
  entry: JournalEntryInput,
): Promise<void> {
  const created = await createObject("userobjects", { userentity_id: journal.id });
  const values: Record<string, string> = {
    asset_id: String(entry.assetId),
    from_status: entry.from,
    to_status: entry.to,
    comment: entry.comment,
    author: entry.author,
  };
  if (entry.field !== undefined) values.field = entry.field;
  await setUserfieldValues(userentityFieldKey(journal.name), created.created_object_id, values);
}

/** Journal rows that reference one asset (needs values to read asset_id). */
export async function getJournalEntriesForAsset(
  journal: Userentity,
  assetId: number,
): Promise<number[]> {
  const objects = (await getUserobjects()).filter((row) => row.userentity_id === journal.id);
  const rows = await getUserobjectRows(journal.name, objects);
  return rows
    .filter((row) => Number(row.values["asset_id"]) === assetId)
    .map((row) => row.id);
}

/** Delete one journal completely: rows → field definitions → the entity. */
export async function deleteJournal(journal: Userentity): Promise<void> {
  const objects = (await getUserobjects()).filter((row) => row.userentity_id === journal.id);
  for (const row of objects) {
    await deleteObject("userobjects", row.id);
  }
  const entityKey = userentityFieldKey(journal.name);
  const defs = (await getUserfieldDefinitions()).filter((field) => field.entity === entityKey);
  for (const field of defs) {
    await deleteObject("userfields", field.id);
  }
  await deleteObject("userentities", journal.id);
}

/**
 * Delete a section with everything the server leaves behind (gotcha №40 —
 * DELETE /objects/userentities/{id} cascades nothing): records → the
 * section's field definitions → its journal → the section itself.
 */
export async function deleteSectionCascade(section: Userentity): Promise<void> {
  const objects = (await getUserobjects()).filter((row) => row.userentity_id === section.id);
  for (const row of objects) {
    await deleteObject("userobjects", row.id);
  }
  const entityKey = userentityFieldKey(section.name);
  const defs = (await getUserfieldDefinitions()).filter((field) => field.entity === entityKey);
  for (const field of defs) {
    await deleteObject("userfields", field.id);
  }
  const journal = (await getUserentities()).find(
    (entity) => entity.name === journalEntityName(section.id),
  );
  if (journal !== undefined) {
    await deleteJournal(journal);
  }
  await deleteObject("userentities", section.id);
}

/** Best-effort hygiene on record deletion: drop the journal rows of that
 *  record (orphan rows are harmless, but they are invisible garbage). */
export async function cleanupJournalEntriesForAsset(
  journal: Userentity,
  assetId: number,
): Promise<void> {
  const rowIds = await getJournalEntriesForAsset(journal, assetId);
  for (const rowId of rowIds) {
    await deleteObject("userobjects", rowId);
  }
}

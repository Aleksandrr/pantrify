import { z } from "zod";
import { grocyRequest } from "../client";
import {
  type Userentity,
  type Userfield,
  type Userobject,
  userentitySchema,
  userfieldSchema,
  userobjectSchema,
  userentityFieldKey,
  userfieldOptions,
} from "../schemas/custom";
import { createObject, deleteObject, getObject, getObjects, updateObject } from "./objects";

/**
 * Grocy customization data (docs/project/design.md §8.7): userfield
 * definitions, custom entities and their rows, plus per-object values.
 * All of it works through the generic /objects core; values use
 * /userfields/{entity}/{objectId}.
 */

/** All custom field definitions across all entities. */
export function getUserfieldDefinitions(): Promise<Userfield[]> {
  return getObjects("userfields", z.array(userfieldSchema));
}

export interface UserfieldInput {
  id: number | null;
  entity: string;
  name: string;
  caption: string;
  type: string;
  config: string;
  showAsColumn: boolean;
  inputRequired: boolean;
  /** Explicit sort position — sent on CREATE (a new field lands last);
   *  omitted on update: PUT merges, the stored position is kept (gotcha №28). */
  sortNumber?: number;
}

export async function saveUserfieldDefinition(input: UserfieldInput): Promise<void> {
  const body: Record<string, unknown> = {
    entity: input.entity,
    name: input.name,
    caption: input.caption,
    type: input.type,
    show_as_column_in_tables: input.showAsColumn ? 1 : 0,
    input_required: input.inputRequired ? 1 : 0,
  };
  if (input.config.trim().length > 0) body.config = input.config;
  if (input.sortNumber !== undefined) body.sort_number = input.sortNumber;
  if (input.id === null) {
    await createObject("userfields", body);
  } else {
    await updateObject("userfields", input.id, body);
  }
}

export function deleteUserfieldDefinition(id: number): Promise<undefined> {
  return deleteObject("userfields", id);
}

/**
 * Persist a manual field order (the section fields editor): renumbers the
 * given ids to 1..N. Only `sort_number` is sent per PUT — merge semantics
 * (gotcha №28) keep every other column intact, so a stale UI snapshot can
 * never corrupt a concurrent caption/type edit.
 */
export async function setUserfieldOrder(orderedIds: readonly number[]): Promise<void> {
  for (const [index, id] of orderedIds.entries()) {
    await updateObject("userfields", id, { sort_number: index + 1 });
  }
}

/**
 * Append a value to a list-type userfield's `config` (design.md §10) — the
 * "add on the fly" affordance. Re-reads the definition from the server first
 * so a stale UI snapshot cannot drop concurrent config edits; PUT merges
 * (unspecified columns keep their values, verified live), so only `config`
 * is sent. Idempotent: an existing option is a no-op.
 * Returns the effective option (trimmed; the existing one on case-insensitive
 * match) so the caller can select it in the form.
 */
export async function addUserfieldListValue(fieldId: number, value: string): Promise<string> {
  const option = value.trim();
  if (option.length === 0) return "";
  const fresh = await getObject("userfields", fieldId, userfieldSchema);
  const options = userfieldOptions(fresh);
  const existing = options.find((item) => item.toLocaleLowerCase() === option.toLocaleLowerCase());
  if (existing === undefined) {
    await updateObject("userfields", fieldId, { config: [...options, option].join("\n") });
    return option;
  }
  return existing;
}

/** All custom entities. */
export function getUserentities(): Promise<Userentity[]> {
  return getObjects("userentities", z.array(userentitySchema));
}

export interface UserentityInput {
  id: number | null;
  name: string;
  caption: string;
  description: string;
  /** Show this entity as its own sidebar item (Grocy mirrors this in its nav). */
  showInSidebar: boolean;
  /** Font Awesome CSS class as stored by Grocy ("fa-solid fa-smile"); mapped to a lucide icon client-side. */
  iconCssClass: string | null;
}

/**
 * Create/update a section. Returns the created id (null on update) so the
 * caller can chain lifecycle setup for new sections.
 */
export async function saveUserentity(input: UserentityInput): Promise<number | null> {
  const body: Record<string, unknown> = {
    name: input.name,
    caption: input.caption,
    show_in_sidebar_menu: input.showInSidebar ? 1 : 0,
    icon_css_class: input.iconCssClass !== null && input.iconCssClass.trim().length > 0 ? input.iconCssClass.trim() : null,
  };
  if (input.description.trim().length > 0) body.description = input.description;
  if (input.id === null) {
    const created = await createObject("userentities", body);
    return created.created_object_id;
  }
  await updateObject("userentities", input.id, body);
  return null;
}

export function deleteUserentity(id: number): Promise<undefined> {
  return deleteObject("userentities", id);
}

/** Rows of ALL custom entities (filter by userentity_id client-side). */
export function getUserobjects(): Promise<Userobject[]> {
  return getObjects("userobjects", z.array(userobjectSchema));
}

/** Values are NOT embedded in /objects/userobjects (verified live) —
 *  one small GET per row; scale is fine for household data. Values are
 *  coerced to strings (checkboxes arrive as "1"/"0", numbers as strings). */
export async function getUserobjectRows(
  userentityName: string,
  objects: Userobject[],
): Promise<(Userobject & { values: Record<string, string> })[]> {
  const entityKey = userentityFieldKey(userentityName);
  const rows = await Promise.all(
    objects.map(async (object) => {
      const raw = await getUserobjectValues(entityKey, object.id);
      const values: Record<string, string> = {};
      for (const [key, value] of Object.entries(raw)) {
        if (value === null || value === undefined) continue;
        values[key] = String(value);
      }
      return { ...object, values };
    }),
  );
  return rows;
}

export function getUserobjectValues(entityKey: string, objectId: number): Promise<Record<string, unknown>> {
  return grocyRequest(["userfields", entityKey, objectId], z.record(z.string(), z.unknown()));
}

export interface UserobjectInput {
  id: number | null;
  userentityId: number;
  userentityName: string;
  values: Record<string, string>;
}

/** Create/update a row of a custom entity plus its field values. Returns the
 *  row's id (created or updated) — the journal layer needs it to attribute
 *  history rows to a freshly created record (iteration #40). */
export async function saveUserobject(input: UserobjectInput): Promise<number> {
  const entityKey = userentityFieldKey(input.userentityName);
  let objectId = input.id;
  if (objectId === null) {
    const created = await createObject("userobjects", { userentity_id: input.userentityId });
    objectId = created.created_object_id;
  } else {
    await updateObject("userobjects", objectId, { userentity_id: input.userentityId });
  }
  await grocyRequest(["userfields", entityKey, objectId], z.undefined(), {
    method: "PUT",
    body: input.values,
  });
  return objectId;
}

export function deleteUserobject(id: number): Promise<undefined> {
  return deleteObject("userobjects", id);
}

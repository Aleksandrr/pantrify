import { z } from "zod";
import { boolIntSchema, dateTimeSchema, idSchema, nullableNumber, nullableString } from "./common";

/**
 * Grocy customization entities (verified live against demo 4.7.1):
 * userfields (custom field definitions), userentities (custom entities)
 * and userobjects (rows of custom entities).
 */

/** Userfield types as stored in /objects/userfields.type. */
export const USERFIELD_TYPES = [
  "text-single-line",
  "text-multi-line",
  "number-integral",
  "number-decimal",
  "date",
  "datetime",
  "checkbox",
  "dropdown-list",
  "preset-list",
] as const;

export type UserfieldType = (typeof USERFIELD_TYPES)[number];

/** One row of /objects/userfields — a custom field definition.
 *  `entity` is either a built-in entity ("products", …) or "userentity-{name}". */
export const userfieldSchema = z.object({
  id: idSchema,
  entity: z.string(),
  name: z.string(),
  caption: z.string(),
  type: z.string(),
  show_as_column_in_tables: boolIntSchema,
  row_created_timestamp: dateTimeSchema,
  config: nullableString,
  sort_number: nullableNumber,
  input_required: boolIntSchema,
  default_value: nullableString,
});

export type Userfield = z.infer<typeof userfieldSchema>;

/** One row of /objects/userentities — a custom entity definition. */
export const userentitySchema = z.object({
  id: idSchema,
  name: z.string(),
  caption: z.string(),
  description: nullableString,
  show_in_sidebar_menu: boolIntSchema,
  icon_css_class: nullableString,
  row_created_timestamp: dateTimeSchema,
});

export type Userentity = z.infer<typeof userentitySchema>;

/** One row of /objects/userobjects — a row of a custom entity.
 *  Values of its userfields live at /userfields/userentity-{name}/{id}. */
export const userobjectSchema = z.object({
  id: idSchema,
  userentity_id: idSchema,
  row_created_timestamp: dateTimeSchema,
});

export type Userobject = z.infer<typeof userobjectSchema>;

/** Entity key used by Grocy for the fields of a custom entity. */
export function userentityFieldKey(userentityName: string): string {
  return `userentity-${userentityName}`;
}

/** Options of dropdown/preset fields: one per line in `config`. */
export function userfieldOptions(field: Userfield): string[] {
  if (field.config === null) return [];
  return field.config
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

/** A userobject with its userfield values merged in. */
export interface UserobjectRow extends Userobject {
  values: Record<string, string>;
}

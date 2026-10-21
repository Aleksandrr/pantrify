import { z } from "zod";
import { boolIntSchema, dateTimeSchema, idSchema, nullableNumber, nullableString } from "./common";

/**
 * Grocy customization entities (verified live against demo 4.7.1):
 * userfields (custom field definitions), userentities (custom entities)
 * and userobjects (rows of custom entities).
 */

/** Userfield types as stored in /objects/userfields.type — the complete
 *  native set of Grocy 4.7.1 (UserfieldsService constants; verified against
 *  demo.grocy.info and grocy source). Order matches the Grocy editor. */
export const USERFIELD_TYPES = [
  "text-single-line",
  "text-multi-line",
  "number-integral",
  "number-decimal",
  "number-currency",
  "date",
  "datetime",
  "checkbox",
  "preset-list",
  "preset-checklist",
  "link",
  "link-with-title",
  "file",
  "image",
] as const;

export type UserfieldType = (typeof USERFIELD_TYPES)[number];

/** Types whose values come from the `config` list (one per line).
 *  "dropdown-list" is not a native Grocy type — it leaked in through the
 *  0.5/0.6 demo seed and the API accepted it (generic /objects does not
 *  validate `type`); it renders exactly like preset-list for compat. */
export const USERFIELD_LIST_TYPES: readonly string[] = [
  "preset-list",
  "preset-checklist",
  "dropdown-list",
];

export function isListUserfield(field: Pick<Userfield, "type">): boolean {
  return USERFIELD_LIST_TYPES.includes(field.type);
}

export function isChecklistUserfield(field: Pick<Userfield, "type">): boolean {
  return field.type === "preset-checklist";
}

/** Types whose value is a file reference in "userfiles" (b64_name + "_" +
 *  b64_displayName, file bytes uploaded via PUT /files/userfiles). */
export function isFileUserfield(field: Pick<Userfield, "type">): boolean {
  return field.type === "file" || field.type === "image";
}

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

/**
 * Display order of userfields, mirroring Grocy's own forms
 * (UserfieldsService::GetFields: ORDER BY sort_number — SQLite ASC puts
 * NULLs first — with a stable id tiebreak). Fields reordered in our editor
 * always carry explicit numbers, so NULLs only occur for definitions never
 * touched by it.
 */
export function sortUserfields<T extends Pick<Userfield, "id" | "sort_number">>(
  fields: readonly T[],
): T[] {
  return [...fields].sort((a, b) => {
    const sa = a.sort_number;
    const sb = b.sort_number;
    if (sa === null && sb === null) return a.id - b.id;
    if (sa === null) return -1;
    if (sb === null) return 1;
    return sa !== sb ? sa - sb : a.id - b.id;
  });
}

/**
 * Lifecycle journal (iteration #14): one hidden entity per section, named
 * deterministically by the SECTION ID (not its name — renames never break the
 * link). `show_in_sidebar_menu: 0` keeps it out of every navigation.
 */
export function journalEntityName(sectionId: number): string {
  return `journal-${sectionId}`;
}

/** True for the auto-managed journal entities (never shown in navigation). */
export function isJournalEntity(entity: Pick<Userentity, "name">): boolean {
  return /^journal-\d+$/.test(entity.name);
}

/** Options of preset-list/preset-checklist fields: one per line in `config`.
 *  Grocy splits on /\r\n|\r|\n/ (userfieldsform.blade.php) — same here. */
export function userfieldOptions(field: Pick<Userfield, "config">): string[] {
  if (field.config === null) return [];
  return field.config
    .split(/\r\n|\r|\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

/** Initial edit-form value for a userfield: the stored value, else the
 *  checkbox default "0", else the field's default_value (grocy semantics). */
export function userfieldInitialValue(field: Pick<Userfield, "type" | "default_value">, current: string | undefined): string {
  if (current !== undefined) return current;
  if (field.type === "checkbox") return "0";
  if (field.default_value !== null && field.default_value.length > 0) return field.default_value;
  return "";
}

/** preset-checklist value: comma-joined selection (grocy userfieldsform.js
 *  saves `.val().join(",")` and loads `value.split(",")`). */
export function splitChecklistValue(value: string): string[] {
  if (value.length === 0) return [];
  return value
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

export function joinChecklistValue(selected: readonly string[]): string {
  return selected.join(",");
}

/** link-with-title value: JSON `{ title, link }` (grocy builds it from two
 *  inputs); tolerate legacy/corrupt values by falling back to the raw link. */
export interface UserfieldLink {
  title: string;
  link: string;
}

export function parseLinkValue(value: string): UserfieldLink {
  if (value.length === 0) return { title: "", link: "" };
  try {
    const parsed: unknown = JSON.parse(value);
    if (typeof parsed === "object" && parsed !== null) {
      const record = parsed as Record<string, unknown>;
      if (typeof record.title === "string" && typeof record.link === "string") {
        return { title: record.title, link: record.link };
      }
    }
  } catch {
    // Not JSON — treat the whole value as a bare link (grocy's own fallback).
  }
  return { title: "", link: value };
}

export function formatLinkValue(link: UserfieldLink): string {
  if (link.title.length === 0 && link.link.length === 0) return "";
  return JSON.stringify({ title: link.title, link: link.link });
}

/** file/image value: b64(storedName) + "_" + b64(displayName). Base64 never
 *  contains "_", so the split is unambiguous. */
export interface UserfieldFileValue {
  storedName: string;
  displayName: string;
}

function fromBase64(value: string): string {
  const binary = atob(value);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function toBase64Name(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export function parseFileValue(value: string): UserfieldFileValue | null {
  const parts = value.split("_");
  const encodedName = parts[0];
  const encodedDisplay = parts[1];
  if (parts.length !== 2 || encodedName === undefined || encodedDisplay === undefined) return null;
  if (encodedName.length === 0 || encodedDisplay.length === 0) return null;
  try {
    return { storedName: fromBase64(encodedName), displayName: fromBase64(encodedDisplay) };
  } catch {
    return null;
  }
}

export function formatFileValue(file: UserfieldFileValue): string {
  return `${toBase64Name(file.storedName)}_${toBase64Name(file.displayName)}`;
}

/** A userobject with its userfield values merged in. */
export interface UserobjectRow extends Userobject {
  values: Record<string, string>;
}

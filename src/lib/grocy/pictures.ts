import { deleteFile, putFile } from "./endpoints/files";

/**
 * Picture uploads for products and recipes (0.8.0) — mirrors Grocy's own flow
 * (public/js/productform.js / recipeform.js, verified 2026-10):
 *
 *  1. the stored name is `RandomString() + CleanFileName(originalName)` —
 *     a random base36 prefix + the original name cleaned to ASCII (umlauts
 *     transliterated, ALL whitespace stripped, non-ASCII removed — so Cyrillic
 *     names collapse to just the extension, exactly like Grocy);
 *  2. the row is saved FIRST (picture_file_name in the body), the file is
 *     uploaded AFTER a successful save — cancelling the form uploads nothing;
 *  3. replacing/deleting a picture deletes the old file afterwards.
 */

export type PictureGroup = "productpictures" | "recipepictures" | "userpictures";

export type PictureChange =
  | { mode: "keep" }
  | { mode: "remove"; oldFileName: string | null }
  | { mode: "replace"; file: File; fileName: string; oldFileName: string | null };

/** Grocy's CleanFileName: lowercase → umlaut transliteration → strip
 *  whitespace → drop non-ASCII. */
export function cleanPictureFileName(fileName: string): string {
  return fileName
    .toLowerCase()
    .replaceAll("ä", "ae")
    .replaceAll("ö", "oe")
    .replaceAll("ü", "ue")
    .replaceAll("ß", "ss")
    .replace(/\s+/g, "")
    .replace(/[^\x00-\x7F]/g, "");
}

/** Grocy's RandomString(): two concatenated random base36 tails. */
export function randomPicturePrefix(): string {
  return Math.random().toString(36).substring(2) + Math.random().toString(36).substring(2);
}

/** Stored file name for a newly picked picture. */
export function buildPictureFileName(originalName: string): string {
  return randomPicturePrefix() + cleanPictureFileName(originalName);
}

/** picture_file_name column value for the row body; undefined = leave as-is. */
export function pictureColumnValue(change: PictureChange): string | null | undefined {
  if (change.mode === "replace") return change.fileName;
  if (change.mode === "remove") return null;
  return undefined;
}

/** Upload the picked file and delete the superseded one. Runs AFTER the row
 *  save succeeded (Grocy's order). Old-file deletion failures are swallowed —
 *  the row no longer references the file, an orphan is harmless. */
export async function syncPictureFile(group: PictureGroup, change: PictureChange): Promise<void> {
  if (change.mode === "replace") {
    await putFile(group, change.fileName, change.file);
  }
  const oldFileName = change.mode === "keep" ? null : change.oldFileName;
  if (oldFileName !== null && oldFileName.length > 0 && (change.mode !== "replace" || oldFileName !== change.fileName)) {
    await deleteFile(group, oldFileName).catch(() => undefined);
  }
}

/** User avatar variant: the group is always "userpictures". Runs AFTER
 *  updateUserPicture succeeded (Grocy's order: row first, file after). */
export async function syncUserPictureFile(change: PictureChange): Promise<void> {
  return syncPictureFile("userpictures", change);
}

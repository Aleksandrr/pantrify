/**
 * Human-friendly slug generation (iteration #11): the technical name of a
 * custom section / field (Grocy's `name` column, latin-dashes-only) is
 * derived from the caption the user actually typed — Cyrillic captions are
 * transliterated. Nobody should have to know what a "slug" is.
 */

const CYRILLIC: Record<string, string> = {
  а: "a",
  б: "b",
  в: "v",
  г: "g",
  д: "d",
  е: "e",
  ё: "e",
  ж: "zh",
  з: "z",
  и: "i",
  й: "y",
  к: "k",
  л: "l",
  м: "m",
  н: "n",
  о: "o",
  п: "p",
  р: "r",
  с: "s",
  т: "t",
  у: "u",
  ф: "f",
  х: "h",
  ц: "ts",
  ч: "ch",
  ш: "sh",
  щ: "sch",
  ъ: "",
  ы: "y",
  ь: "",
  э: "e",
  ю: "yu",
  я: "ya",
};

/** Transliterate + clean: lowercase latin/digits with single dashes. */
export function slugify(text: string): string {
  let out = "";
  for (const ch of text.trim().toLowerCase()) {
    if (CYRILLIC[ch] !== undefined) out += CYRILLIC[ch];
    else if (/[a-z0-9]/.test(ch)) out += ch;
    else if (/[\s._/\\-]+/.test(ch)) out += "-";
  }
  return out.replace(/-+/g, "-").replace(/^-+|-+$/g, "");
}

export function slugValid(value: string): boolean {
  return /^[a-z][a-z0-9-]*$/.test(value);
}

/**
 * A valid technical name for a new entity/field: the transliterated caption
 * when it produces a usable slug, otherwise a short unique fallback.
 */
export function autoSlug(caption: string, fallbackPrefix: string): string {
  const slug = slugify(caption);
  if (slugValid(slug) && slug.length >= 2) return slug;
  return `${fallbackPrefix}-${Date.now().toString(36).slice(-5)}`;
}

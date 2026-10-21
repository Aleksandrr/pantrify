/** Accent palette system (docs/project/design.md §3). */

export const accentCookieName = "kladovaya-accent";

export const accents = [
  "terracotta",
  "emerald",
  "lagoon",
  "indigo",
  "plum",
  "raspberry",
  "graphite",
] as const;

export type Accent = (typeof accents)[number];

export const defaultAccent: Accent = "terracotta";

export function parseAccent(value: string | undefined | null): Accent {
  return accents.includes(value as Accent) ? (value as Accent) : defaultAccent;
}


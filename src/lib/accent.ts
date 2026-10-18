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

/** Swatch preview colors (must mirror the CSS palette values). */
export const accentSwatches: Record<Accent, { light: string; dark: string }> = {
  terracotta: { light: "oklch(0.58 0.135 35)", dark: "oklch(0.74 0.115 45)" },
  emerald: { light: "oklch(0.55 0.115 158)", dark: "oklch(0.72 0.14 160)" },
  lagoon: { light: "oklch(0.55 0.09 210)", dark: "oklch(0.75 0.1 200)" },
  indigo: { light: "oklch(0.5 0.13 275)", dark: "oklch(0.7 0.11 275)" },
  plum: { light: "oklch(0.5 0.12 320)", dark: "oklch(0.72 0.11 320)" },
  raspberry: { light: "oklch(0.58 0.16 12)", dark: "oklch(0.75 0.125 15)" },
  graphite: { light: "oklch(0.4 0.01 250)", dark: "oklch(0.75 0.012 250)" },
};

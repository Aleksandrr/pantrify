export const locales = ["ru", "en"] as const;

export type Locale = (typeof locales)[number];

export const defaultLocale: Locale = "ru";

export const localeCookieName = "pantrify-locale";

export function isLocale(value: string | undefined | null): value is Locale {
  return value === "ru" || value === "en";
}

export const localeLabels: Record<Locale, string> = {
  ru: "Русский",
  en: "English",
};

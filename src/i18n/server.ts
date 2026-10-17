import { cookies } from "next/headers";
import { defaultLocale, isLocale, localeCookieName, type Locale } from "./config";
import ru from "./messages/ru";
import en from "./messages/en";

export const messages: Record<Locale, AppMessages> = { ru, en };

export type AppMessages = typeof ru;

export async function getLocale(): Promise<Locale> {
  const store = await cookies();
  const value = store.get(localeCookieName)?.value;
  return isLocale(value) ? value : defaultLocale;
}

export function getMessages(locale: Locale): AppMessages {
  return messages[locale];
}

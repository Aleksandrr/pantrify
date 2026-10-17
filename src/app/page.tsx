import { AppRoot } from "@/components/app-root";
import { getLocale, getMessages } from "@/i18n/server";

export default async function Home() {
  const locale = await getLocale();
  const messages = getMessages(locale);
  return <AppRoot locale={locale} messages={messages} />;
}

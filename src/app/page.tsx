import { AppRoot } from "@/components/app-root";
import { getLocale, getMessages } from "@/i18n/server";
import { normalizePublicAppUrl } from "@/lib/app-url";

export default async function Home() {
  const locale = await getLocale();
  const messages = getMessages(locale);
  // PUBLIC_APP_URL is read per-request on the server (iteration #48): the
  // route is dynamic anyway (locale cookie via headers), so the value stays
  // runtime-configurable — a compose `environment:` change takes effect on
  // container restart, no rebuild needed.
  const appUrl = normalizePublicAppUrl(process.env.PUBLIC_APP_URL);
  return <AppRoot locale={locale} messages={messages} appUrl={appUrl} />;
}

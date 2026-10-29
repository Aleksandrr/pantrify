import { AppRoot } from "@/components/app-root";
import { LoginRoot } from "@/components/login-root";
import { getLocale, getMessages } from "@/i18n/server";
import { normalizePublicAppUrl } from "@/lib/app-url";
import { loginGateFrom, resolveConnection } from "@/lib/grocy/config";

export default async function Home() {
  const locale = await getLocale();
  const messages = getMessages(locale);
  // PUBLIC_APP_URL is read per-request on the server (iteration #48): the
  // route is dynamic anyway (locale cookie via headers), so the value stays
  // runtime-configurable — a compose `environment:` change takes effect on
  // container restart, no rebuild needed.
  const appUrl = normalizePublicAppUrl(process.env.PUBLIC_APP_URL);

  // Login gate (iteration #53): without a session the page renders the login
  // screen instead of the app — and only the login namespaces are shipped to
  // the browser. Decided server-side from the sealed cookie / env, so the
  // app shell (and its query storm against an unconfigured BFF) never mounts.
  const gate = loginGateFrom(await resolveConnection());
  if (gate.kind === "login") {
    return (
      <LoginRoot
        locale={locale}
        messages={{ app: messages.app, common: messages.common, login: messages.login }}
        mode={gate.mode}
        envUrl={gate.envUrl}
      />
    );
  }

  return <AppRoot locale={locale} messages={messages} appUrl={appUrl} />;
}

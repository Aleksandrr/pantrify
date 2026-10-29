import { headers } from "next/headers";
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

  // CSP nonce of THIS response (iteration #54): src/proxy.ts generates it per
  // request and stores it in the x-nonce request header; next-themes' inline
  // theme-init script (both roots render it through Providers) carries it, so
  // the production `script-src 'nonce-…' 'strict-dynamic'` policy lets the
  // script run instead of blocking it with a console error.
  const nonce = (await headers()).get("x-nonce") ?? undefined;

  // Login gate (iteration #53): without a session the page renders the login
  // screen instead of the app — and only the login namespaces are shipped to
  // the browser. Decided server-side from the sealed cookie / env, so the
  // app shell (and its query storm against an unconfigured BFF) never mounts.
  // DEMO_MODE=true (iteration #54) resolves to the pinned demo connection, so
  // the gate always opens — no login screen in the demo kiosk profile.
  const gate = loginGateFrom(await resolveConnection());
  if (gate.kind === "login") {
    return (
      <LoginRoot
        locale={locale}
        messages={{ app: messages.app, common: messages.common, login: messages.login }}
        mode={gate.mode}
        envUrl={gate.envUrl}
        nonce={nonce}
      />
    );
  }

  return <AppRoot locale={locale} messages={messages} appUrl={appUrl} nonce={nonce} />;
}

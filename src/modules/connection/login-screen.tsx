"use client";

import { LogIn } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { GrocyApiError } from "@/lib/grocy/client";
import { DEMO_GROCY_URL } from "@/lib/grocy/demo";
import { BrandMark } from "@/components/illustrations/illustrations";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { useConnect } from "./use-connection";

export type LoginMode = "url+key" | "key";

/**
 * Login screen (iteration #53): the gate in front of the app when there is
 * no session — no sealed cookie in this browser and no headless env key.
 *
 * - mode "url+key": no GROCY_BASE_URL in the env — the form asks for BOTH
 *   the Grocy address and the API key (self-hosted first run).
 * - mode "key": the deployer pinned GROCY_BASE_URL — the server is NOT
 *   shown (iteration #55: the fixed env line was dropped from the form);
 *   only the per-user API key is entered (multi-user households: every
 *   Grocy user signs in with their own key). The pinned url still travels
 *   with the submit, so the probe hits the right server.
 *
 * The key stays optional at this layer on purpose: the public demo instance
 * answers without one, and POST /api/connection probes the key live before
 * anything is stored.
 */
export function LoginScreen({ mode, envUrl }: { mode: LoginMode; envUrl: string | null }) {
  const t = useTranslations("login");
  const tApp = useTranslations("app");
  const tCommon = useTranslations("common");
  const router = useRouter();
  const connect = useConnect();

  const [url, setUrl] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [urlError, setUrlError] = useState(false);

  // Iteration #56: warn only about URLs THIS user is choosing. The
  // deployer-pinned env target (mode "key") is trusted topology — TLS is
  // typically terminated at the reverse proxy in front of the app (nginx),
  // and the internal hop to Grocy is plain HTTP on purpose. Scolding end
  // users about a URL they cannot change was noise; the same trust level as
  // the SSRF guard, which never checks env targets either.
  const insecure = mode === "url+key" && url.trim().startsWith("http://");

  const submit = (targetUrl: string, key: string | undefined) => {
    connect.mutate(
      { url: targetUrl, apiKey: key },
      {
        // The gate decision lives in the server component (page.tsx reads the
        // sealed cookie): a refresh re-renders it and swaps LoginScreen for
        // the app shell.
        onSuccess: () => router.refresh(),
      },
    );
  };

  const onSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (mode === "url+key" && url.trim().length === 0) {
      setUrlError(true);
      return;
    }
    setUrlError(false);
    const targetUrl = mode === "key" ? (envUrl ?? "") : url.trim();
    if (targetUrl.length === 0) return;
    submit(targetUrl, apiKey.trim().length > 0 ? apiKey.trim() : undefined);
  };

  const applyDemo = () => {
    setUrlError(false);
    submit(DEMO_GROCY_URL, undefined);
  };

  // Iteration #57: branch on the BFF's own error code, not the HTTP status —
  // a 403 forbidden_origin (origin gate: reverse proxy not forwarding Host)
  // used to render as "server unreachable" and mislead the deployer.
  const errorCode =
    connect.isError && connect.error instanceof GrocyApiError ? connect.error.code : null;
  const errorText =
    errorCode === null
      ? connect.isError
        ? tCommon("error")
        : null
      : errorCode === "unauthorized"
        ? t("errorUnauthorized")
        : errorCode === "rate_limited"
          ? t("errorRateLimited")
          : errorCode === "server_not_configured"
            ? t("errorServer")
            : errorCode === "forbidden_origin"
              ? t("errorForbidden")
              : errorCode === "forbidden_target"
                ? t("errorForbiddenTarget")
                : errorCode === "demo_mode"
                  ? t("errorDemoMode")
                  : errorCode === "invalid_url"
                    ? t("errorInvalidUrl")
                    : t("errorNetwork");

  return (
    <div className="grid min-h-screen place-items-center bg-background px-4 py-10">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <BrandMark className="size-14 rounded-2xl text-primary" />
          <div className="space-y-1">
            <h1 className="text-xl font-bold tracking-tight">{tApp("name")}</h1>
            <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
          </div>
        </div>

        <form onSubmit={onSubmit} className="space-y-4 rounded-2xl border bg-card p-6 shadow-sm" noValidate>
          {mode === "url+key" && (
            <div className="space-y-2">
              <Label htmlFor="login-url">{t("urlLabel")}</Label>
              <Input
                id="login-url"
                value={url}
                onChange={(event) => {
                  setUrl(event.target.value);
                  if (urlError) setUrlError(false);
                }}
                placeholder={t("urlPlaceholder")}
                type="url"
                autoComplete="url"
                autoFocus
                aria-invalid={urlError || undefined}
                className={cn(urlError && "border-destructive focus-visible:ring-destructive")}
              />
              {urlError && (
                <p className="text-xs font-medium text-destructive" role="alert">
                  {t("invalidUrl")}
                </p>
              )}
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="login-key">{t("keyLabel")}</Label>
            <Input
              id="login-key"
              value={apiKey}
              onChange={(event) => setApiKey(event.target.value)}
              placeholder={t("keyPlaceholder")}
              type="password"
              autoComplete="off"
              autoFocus={mode === "key"}
            />
            <p className="text-xs text-muted-foreground">{t("keyHint")}</p>
          </div>
          {insecure && (
            <p className="text-xs font-medium text-warning" role="alert">
              {t("insecureWarning")}
            </p>
          )}
          {errorText !== null && (
            <p className="text-sm text-destructive" role="alert">
              {errorText}
            </p>
          )}
          <Button type="submit" className="w-full" disabled={connect.isPending}>
            <LogIn className="size-4" aria-hidden />
            {connect.isPending ? t("connecting") : t("submit")}
          </Button>
          {mode === "url+key" && (
            <Button type="button" variant="ghost" className="w-full text-muted-foreground" disabled={connect.isPending} onClick={applyDemo}>
              {t("demoPreset")}
            </Button>
          )}
        </form>
      </div>
    </div>
  );
}

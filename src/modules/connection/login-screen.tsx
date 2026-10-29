"use client";

import { LockKeyhole, LogIn } from "lucide-react";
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
 * - mode "key": the deployer pinned GROCY_BASE_URL — the server line is
 *   fixed, only the per-user API key is entered (multi-user households:
 *   every Grocy user signs in with their own key).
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

  const effectiveUrl = mode === "key" ? envUrl : url.trim();
  const insecure = typeof effectiveUrl === "string" && effectiveUrl.startsWith("http://");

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

  const errorText =
    connect.isError && connect.error instanceof GrocyApiError
      ? connect.error.status === 401
        ? t("errorUnauthorized")
        : connect.error.status === 429
          ? t("errorRateLimited")
          : connect.error.status === 500
            ? t("errorServer")
            : t("errorNetwork")
      : connect.isError
        ? tCommon("error")
        : null;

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
          {mode === "key" && envUrl !== null && (
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-muted-foreground">{t("serverLabel")}</span>
              <p className="flex items-center gap-2 rounded-lg border bg-muted/40 px-3 py-2 font-mono text-xs">
                <LockKeyhole className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                <span className="truncate">{envUrl}</span>
              </p>
            </div>
          )}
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

"use client";

import { LockKeyhole } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useConnect, useConnectionStatus, useDisconnect } from "@/modules/connection/use-connection";
import { GrocyApiError } from "@/lib/grocy/client";
import { DEMO_GROCY_URL } from "@/lib/grocy/demo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** Grocy connection management, embedded into Settings (design.md §4: no status chip in the shell). */
export function ConnectionSection() {
  const t = useTranslations("connection");
  const tCommon = useTranslations("common");
  const { data: status } = useConnectionStatus();
  const connect = useConnect();
  const disconnect = useDisconnect();

  const [url, setUrl] = useState("");
  const [apiKey, setApiKey] = useState("");

  // Iteration #56: warn only about URLs this user is choosing — the typed
  // value, or the current connection when it is their own cookie session.
  // A deployer-pinned env target is trusted topology (TLS usually ends at
  // the reverse proxy; the internal hop to Grocy is plain HTTP by design),
  // so no warning for it — same trust level as the SSRF guard.
  const chosenUrl = url.length > 0 ? url : (status?.source === "env" ? "" : (status?.baseUrl ?? ""));
  const insecure = chosenUrl.startsWith("http://");

  // Iteration #57: localized failure reasons keyed by the BFF error code —
  // a 403 forbidden_origin (reverse proxy not forwarding Host) used to show
  // the raw English "Cross-site request rejected" as the connect reason.
  const connectCode = connect.error instanceof GrocyApiError ? connect.error.code : null;
  const failureReason =
    connectCode === null
      ? tCommon("error")
      : connectCode === "forbidden_origin"
        ? t("reasonForbidden")
        : connectCode === "forbidden_target"
          ? t("reasonForbiddenTarget")
          : connectCode === "demo_mode"
            ? t("reasonDemoMode")
            : connectCode === "invalid_url"
              ? t("reasonInvalidUrl")
              : connectCode === "unauthorized"
                ? t("reasonUnauthorized")
                : connectCode === "rate_limited"
                  ? t("reasonRateLimited")
                  : connectCode === "server_not_configured"
                    ? t("reasonServerNotConfigured")
                    : connect.error instanceof Error
                      ? connect.error.message
                      : tCommon("error");

  const onSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = url.trim() || (status?.baseUrl ?? "");
    if (trimmed.length === 0) return;
    connect.mutate({
      url: trimmed,
      apiKey: apiKey.trim().length > 0 ? apiKey.trim() : undefined,
    });
  };

  const applyDemo = () => {
    setUrl(DEMO_GROCY_URL);
    setApiKey("");
  };

  return (
    <section className="space-y-3 rounded-xl border bg-card p-4">
      <h2 className="text-sm font-semibold">{t("title")}</h2>
      <p
        className={
          status?.connected
            ? "inline-flex items-center gap-1.5 text-xs font-medium text-success"
            : "inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground"
        }
        role="status"
      >
        <span
          className={
            status?.connected
              ? "size-2 rounded-full bg-success"
              : "size-2 rounded-full bg-muted-foreground/50"
          }
          aria-hidden
        />
        {status?.connected ? t("connected") : t("notConnected")}
        {status?.connected && typeof status.baseUrl === "string" && (
          <span className="truncate font-mono text-[11px] text-muted-foreground">
            {status.baseUrl.replace(/^https?:\/\//, "")}
          </span>
        )}
      </p>

      {/* Demo kiosk (iteration #54): the connection is pinned by the server —
          the form and its controls are pointless and would only 403. */}
      {status?.source === "demo" ? (
        <p className="flex items-center gap-2 rounded-lg border bg-muted/40 px-3 py-2 font-mono text-xs" role="note">
          <LockKeyhole className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          <span>{t("demoMode")}</span>
        </p>
      ) : (
      <form onSubmit={onSubmit} className="space-y-3" noValidate>
        <div className="space-y-1.5">
          <Label htmlFor="grocy-url">{t("urlLabel")}</Label>
          <Input
            id="grocy-url"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder={t("urlPlaceholder")}
            type="url"
            autoComplete="url"
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="grocy-key">{t("keyLabel")}</Label>
          <Input
            id="grocy-key"
            value={apiKey}
            onChange={(event) => setApiKey(event.target.value)}
            placeholder={t("keyPlaceholder")}
            type="password"
            autoComplete="off"
          />
        </div>
        {insecure && (
          <p className="text-xs font-medium text-warning" role="alert">
            {t("insecureWarning")}
          </p>
        )}
        {connect.isError && (
          <p className="text-sm text-destructive" role="alert">
            {t("failed", { reason: failureReason })}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" size="sm" disabled={connect.isPending}>
            {connect.isPending ? t("connecting") : t("connect")}
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={applyDemo}>
            {t("demoPreset")}
          </Button>
          {status?.connected && status.source === "cookie" && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="text-destructive hover:text-destructive"
              disabled={disconnect.isPending}
              onClick={() => disconnect.mutate()}
            >
              {t("disconnect")}
            </Button>
          )}
        </div>
      </form>
      )}
    </section>
  );
}

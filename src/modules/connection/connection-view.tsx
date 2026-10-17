"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { useConnect, useConnectionStatus, useDisconnect } from "./use-connection";
import { UnpluggedIllustration } from "@/components/illustrations/illustrations";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";

const DEMO_URL = "https://demo.grocy.info";

export function ConnectionView() {
  const t = useTranslations("connection");
  const tCommon = useTranslations("common");
  const { data: status, isLoading } = useConnectionStatus();
  const connect = useConnect();
  const disconnect = useDisconnect();

  const [url, setUrl] = useState("");
  const [apiKey, setApiKey] = useState("");

  const effectiveUrl = url.length > 0 ? url : (status?.baseUrl ?? "");
  const insecure = effectiveUrl.startsWith("http://");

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
    setUrl(DEMO_URL);
    setApiKey("");
  };

  return (
    <div className="mx-auto max-w-md space-y-5">
      {!status?.connected && (
        <UnpluggedIllustration className="mx-auto h-32 w-48" title={t("notConnected")} />
      )}
      {isLoading ? (
        <Skeleton className="h-24 w-full rounded-xl" />
      ) : status?.connected ? (
        <Alert>
          <AlertTitle>{t("connected")}</AlertTitle>
          <AlertDescription>
            <p className="font-mono text-xs">{status.baseUrl}</p>
            <p className="mt-1 text-xs">
              {status.source === "cookie" ? t("currentInstance") : t("envNote")}
              {status.hasKey === true ? " · API key" : ""}
            </p>
            {status.source === "cookie" && (
              <Button
                size="sm"
                variant="outline"
                className="mt-2"
                disabled={disconnect.isPending}
                onClick={() => disconnect.mutate()}
              >
                {t("disconnect")}
              </Button>
            )}
          </AlertDescription>
        </Alert>
      ) : (
        <Alert variant="destructive">
          <AlertTitle>{t("notConnected")}</AlertTitle>
          <AlertDescription>{t("envNote")}</AlertDescription>
        </Alert>
      )}

      <form onSubmit={onSubmit} className="space-y-4 rounded-xl border bg-card p-4" noValidate>
        <div className="space-y-2">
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
        <div className="space-y-2">
          <Label htmlFor="grocy-key">{t("keyLabel")}</Label>
          <Input
            id="grocy-key"
            value={apiKey}
            onChange={(event) => setApiKey(event.target.value)}
            placeholder={t("keyPlaceholder")}
            type="password"
            autoComplete="off"
          />
          <p className="text-xs text-muted-foreground">{t("keyHint")}</p>
        </div>
        {insecure && (
          <p className="text-xs font-medium text-warning" role="alert">
            {t("insecureWarning")}
          </p>
        )}
        {connect.isError && (
          <p className="text-sm text-destructive" role="alert">
            {t("failed", { reason: connect.error instanceof Error ? connect.error.message : tCommon("error") })}
          </p>
        )}
        <div className="flex gap-2">
          <Button type="submit" disabled={connect.isPending}>
            {connect.isPending ? t("connecting") : t("connect")}
          </Button>
          <Button type="button" variant="outline" onClick={applyDemo}>
            {t("demoPreset")}
          </Button>
        </div>
      </form>
    </div>
  );
}

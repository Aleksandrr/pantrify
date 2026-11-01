"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { GrocyApiError } from "@/lib/grocy/client";
import { purgeApiCache } from "@/lib/pwa";
import { resetPermissionsLatch } from "@/modules/user/use-permissions";

/** Connection status against our own BFF endpoint (not Grocy itself). */

const connectionStatusSchema = z.object({
  connected: z.boolean(),
  baseUrl: z.string().optional(),
  source: z.enum(["cookie", "env", "demo"]).optional(),
  hasKey: z.boolean().optional(),
});

export type ConnectionStatus = z.infer<typeof connectionStatusSchema>;

async function fetchConnectionStatus(): Promise<ConnectionStatus> {
  const response = await fetch("/api/connection", { cache: "no-store" });
  if (!response.ok) throw new GrocyApiError("server", "Connection status failed", response.status);
  return connectionStatusSchema.parse(await response.json());
}

export function useConnectionStatus() {
  return useQuery({
    queryKey: ["connection"],
    queryFn: fetchConnectionStatus,
    staleTime: 30_000,
  });
}

export const connectSchema = z.object({
  url: z.string().min(1),
  apiKey: z.string().optional(),
});

export type ConnectInput = z.infer<typeof connectSchema>;

/**
 * Map the BFF's own error code (POST /api/connection responds with
 * `{ error: { code, message } }`) onto GrocyApiError.code — iteration #57.
 * Before this, every non-OK connect became code "network", so a 403
 * forbidden_origin (CSRF origin gate — usually a reverse proxy that does
 * not forward the Host header) masqueraded as "Grocy server unreachable"
 * and sent the deployer debugging the wrong layer.
 */
const CONNECT_CODE_MAP: Readonly<Record<string, GrocyApiError["code"]>> = {
  unauthorized: "unauthorized",
  rate_limited: "rate_limited",
  server_not_configured: "server_not_configured",
  forbidden_origin: "forbidden_origin",
  forbidden_target: "forbidden_target",
  demo_mode: "demo_mode",
  invalid_url: "invalid_url",
  network: "network",
  timeout: "timeout",
};

export function useConnect() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: ConnectInput) => {
      const response = await fetch("/api/connection", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(connectSchema.parse(input)),
      });
      const data: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message =
          typeof data === "object" && data !== null && "error" in data
            ? String((data as { error: { message?: string } }).error?.message ?? "Connection failed")
            : "Connection failed";
        const serverCode =
          typeof data === "object" && data !== null && "error" in data
            ? String((data as { error: { code?: string } }).error?.code ?? "")
            : "";
        throw new GrocyApiError(CONNECT_CODE_MAP[serverCode] ?? "network", message, response.status);
      }
      return connectionStatusSchema.parse(data);
    },
    onSuccess: () => {
      // Instance switch (iteration #34): cached payloads of the PREVIOUS
      // instance must not leak into the new session (public/shared machines).
      // Iteration #59: a fresh connection deserves a fresh permissions probe
      // (the 403 latch of the previous key must not suppress it).
      purgeApiCache();
      resetPermissionsLatch();
      void queryClient.invalidateQueries({ queryKey: ["connection"] });
      void queryClient.invalidateQueries({ queryKey: ["grocy"] });
    },
  });
}

export function useDisconnect() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const response = await fetch("/api/connection", { method: "DELETE" });
      if (!response.ok) throw new GrocyApiError("server", "Disconnect failed", response.status);
    },
    onSuccess: () => {
      // Logout (iteration #34): drop the SW API cache — privacy on shared
      // machines; the browser profile may outlive the session. Iteration #59:
      // the permissions latch goes with it (next login re-probes).
      purgeApiCache();
      resetPermissionsLatch();
      void queryClient.invalidateQueries({ queryKey: ["connection"] });
      void queryClient.removeQueries({ queryKey: ["grocy"] });
    },
  });
}

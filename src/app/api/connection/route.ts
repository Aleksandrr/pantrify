import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { CONNECTION_COOKIE, isEnvPinnedTarget, normalizeBaseUrl, resolveConnection, sealConnection } from "@/lib/grocy/config";
import { isDemoModeEnv } from "@/lib/grocy/demo";
import { assertPublicGrocyTarget } from "@/lib/grocy/private-network-guard";
import { isTrustedOrigin } from "@/lib/http-origin-guard";
import { clientKey, connectionLimitPerMinute, hitRateLimit } from "@/lib/rate-limit";

/**
 * Connection management endpoint.
 *
 * GET    -> current connection status (never includes the API key)
 * POST   -> validate { url, apiKey? } against the live Grocy instance
 *           and store it in an encrypted httpOnly cookie on success
 * DELETE -> drop the cookie (falls back to env defaults, if any)
 *
 * POST/DELETE are origin-gated (iteration #33, PAT CSRF): SameSite=Strict
 * protects cookies in transit, but a cross-site "simple request" could
 * still reconfigure the connection — the gate closes that vector.
 *
 * Iteration #34 (public deployment):
 * - rate limiting (A07): the probe is a brute-force oracle for API keys —
 *   sliding-window per client key, 429 + Retry-After;
 * - SSRF guard (A01): private/loopback/link-local targets (incl. cloud
 *   metadata 169.254.169.254) are rejected before ANY outbound fetch —
 *   pre-fix evidence: scripts/probe-public-34.mjs.
 */

const connectSchema = z.object({
  url: z.string().min(1).max(200),
  apiKey: z.string().max(200).optional(),
});

const PROBE_TIMEOUT_MS = 8_000;

function isHttps(req: NextRequest): boolean {
  return req.headers.get("x-forwarded-proto") === "https" || req.nextUrl.protocol === "https:";
}

interface ConnectionStatus {
  connected: boolean;
  baseUrl?: string;
  source?: "cookie" | "env" | "demo";
  hasKey?: boolean;
}

async function getStatus(): Promise<ConnectionStatus> {
  const resolved = await resolveConnection();
  if (!resolved) return { connected: false };
  return {
    connected: true,
    baseUrl: resolved.connection.baseUrl,
    source: resolved.source,
    hasKey: Boolean(resolved.connection.apiKey),
  };
}

export async function GET(): Promise<NextResponse> {
  const status = await getStatus();
  return NextResponse.json(status, { headers: { "Cache-Control": "no-store" } });
}

interface SystemInfo {
  readonly grocy_version?: { readonly Version?: string };
}

async function probe(baseUrl: string, apiKey?: string): Promise<
  { ok: true; version: string | null } | { ok: false; reason: "network" | "unauthorized" }
> {
  const headers: Record<string, string> = { accept: "application/json" };
  if (apiKey) headers["GROCY-API-KEY"] = apiKey;
  try {
    const info = await fetch(`${baseUrl}/api/system/info`, {
      headers,
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
    });
    // A keyless/invalid login against a private instance 401s right here:
    // report it as "key rejected", not as an unreachable server (iteration #53).
    if (info.status === 401 || info.status === 403) return { ok: false, reason: "unauthorized" };
    if (!info.ok) return { ok: false, reason: "network" };
    const parsed: unknown = await info.json().catch(() => null);
    const version =
      typeof parsed === "object" && parsed !== null && "grocy_version" in parsed
        ? (parsed as SystemInfo).grocy_version?.Version ?? null
        : null;
    if (apiKey) {
      // Verify the key against an authenticated lightweight endpoint.
      const check = await fetch(`${baseUrl}/api/user/settings`, {
        headers,
        redirect: "manual",
        cache: "no-store",
        signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
      });
      if (check.status === 401 || check.status === 403) return { ok: false, reason: "unauthorized" };
    }
    return { ok: true, version };
  } catch {
    return { ok: false, reason: "network" };
  }
}

function rateLimited(retryAfterSec: number): NextResponse {
  return NextResponse.json(
    { error: { code: "rate_limited", message: "Too many requests" } },
    {
      status: 429,
      headers: { "Cache-Control": "no-store", "Retry-After": String(retryAfterSec) },
    },
  );
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  // Demo kiosk (iteration #54): logins are refused outright — the kiosk is
  // pinned to the public demo instance and must not be re-pointed at an
  // arbitrary (possibly private) server through this endpoint.
  if (isDemoModeEnv(process.env.DEMO_MODE)) {
    return NextResponse.json(
      { error: { code: "demo_mode", message: "Demo mode is enabled: login is disabled" } },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }
  const decision = hitRateLimit(`conn:${clientKey(req.headers)}`, connectionLimitPerMinute(), 60_000);
  if (!decision.allowed) return rateLimited(decision.retryAfterSec);
  if (!isTrustedOrigin(req)) {
    return NextResponse.json(
      { error: { code: "forbidden_origin", message: "Cross-site request rejected" } },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }
  const contentLength = Number(req.headers.get("content-length") ?? "0");
  if (contentLength > 4096) {
    return NextResponse.json(
      { error: { code: "too_large", message: "Payload too large" } },
      { status: 413, headers: { "Cache-Control": "no-store" } },
    );
  }
  const raw: unknown = await req.json().catch(() => null);
  const parsed = connectSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: "invalid_url", message: "Invalid request body" } },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const baseUrl = normalizeBaseUrl(parsed.data.url);
  if (!baseUrl) {
    return NextResponse.json(
      { error: { code: "invalid_url", message: "Invalid Grocy base URL" } },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const apiKey = parsed.data.apiKey && parsed.data.apiKey.trim().length > 0 ? parsed.data.apiKey.trim() : undefined;

  // SSRF guard (iteration #34): reject private/loopback/link-local targets
  // BEFORE the probe fetches anything. Iteration #58: the deployer-pinned
  // env target is exempt — the BFF would proxy to it unguarded anyway
  // (resolveConnection never checks env), and mode "key" login resubmits
  // that exact URL. Exact match only: user-typed private URLs stay blocked.
  if (!isEnvPinnedTarget(baseUrl)) {
    const verdict = await assertPublicGrocyTarget(baseUrl);
    if (!verdict.ok) {
      return NextResponse.json(
        { error: { code: "forbidden_target", message: "Private network targets are not allowed" } },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }
  }

  const probeResult = await probe(baseUrl, apiKey);
  if (!probeResult.ok) {
    const code = probeResult.reason === "unauthorized" ? "unauthorized" : "network";
    return NextResponse.json(
      { error: { code, message: code === "unauthorized" ? "API key rejected" : "Grocy server unreachable" } },
      { status: code === "unauthorized" ? 401 : 502, headers: { "Cache-Control": "no-store" } },
    );
  }

  const sealed = sealConnection(apiKey !== undefined ? { baseUrl, apiKey } : { baseUrl });
  if (!sealed) {
    // Without SESSION_SECRET the cookie cannot be sealed — a "successful"
    // login would silently skip storing the session and loop back to the
    // login screen (iteration #53). Fail loudly instead.
    console.error("[connection] SESSION_SECRET is not configured: refusing to store the session");
    return NextResponse.json(
      { error: { code: "server_not_configured", message: "SESSION_SECRET is not configured" } },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
  const status: ConnectionStatus & { grocyVersion?: string | null } = {
    connected: true,
    baseUrl,
    source: "cookie",
    hasKey: Boolean(apiKey),
    grocyVersion: probeResult.version,
  };
  const response = NextResponse.json(status, { headers: { "Cache-Control": "no-store" } });
  response.cookies.set(CONNECTION_COOKIE, sealed, {
    httpOnly: true,
    sameSite: "strict",
    secure: isHttps(req),
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  return response;
}

export async function DELETE(req: NextRequest): Promise<NextResponse> {
  const decision = hitRateLimit(`conn:${clientKey(req.headers)}`, connectionLimitPerMinute(), 60_000);
  if (!decision.allowed) return rateLimited(decision.retryAfterSec);
  if (!isTrustedOrigin(req)) {
    return NextResponse.json(
      { error: { code: "forbidden_origin", message: "Cross-site request rejected" } },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }
  // Demo kiosk (iteration #54): there is no cookie session to drop and the
  // connection stays pinned to the demo instance — report the live status
  // instead of lying with `{ connected: false }`.
  if (isDemoModeEnv(process.env.DEMO_MODE)) {
    const status = await getStatus();
    return NextResponse.json(status, { headers: { "Cache-Control": "no-store" } });
  }
  const response = NextResponse.json({ connected: false }, { headers: { "Cache-Control": "no-store" } });
  response.cookies.set(CONNECTION_COOKIE, "", {
    httpOnly: true,
    sameSite: "strict",
    path: "/",
    maxAge: 0,
  });
  return response;
}

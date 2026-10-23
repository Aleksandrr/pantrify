import { NextResponse, type NextRequest } from "next/server";
import { grocyApiUrl, resolveConnection } from "@/lib/grocy/config";
import { isTrustedOrigin } from "@/lib/http-origin-guard";
import { clientKey, hitRateLimit, proxyLimitPer5Minutes } from "@/lib/rate-limit";

/**
 * BFF proxy: forwards /api/grocy/* to the configured Grocy instance.
 *
 * Security properties (docs/project/security.md):
 * - deny by default: no resolved connection -> 503, nothing is proxied
 * - rate limiting (iteration #34, public profile): sliding window per client
 *   key — the proxy must not be an exhaustion/abuse amplifier
 * - origin gate on state-changing methods (iteration #33, PAT CSRF): a
 *   cross-site "simple request" (text/plain) must not mutate anything
 * - the Grocy API key lives only in the encrypted server-side cookie / env,
 *   it is added here and never exposed to the browser
 * - method allowlist, no redirect following, 15s timeout,
 *   5 MiB caps on BOTH the request body and the response (iteration #30 DAST)
 * - upstream CORS headers and cookies are never passed through
 */

const ALLOWED_METHODS = new Set(["GET", "POST", "PUT", "DELETE"]);
const TIMEOUT_MS = 15_000;
const MAX_RESPONSE_BYTES = 5 * 1024 * 1024;
const MAX_REQUEST_BYTES = 5 * 1024 * 1024;

interface ProxyError {
  readonly code: "no_connection" | "method_not_allowed" | "network" | "timeout" | "too_large" | "invalid_target" | "forbidden_origin";
  readonly message: string;
}

function errorResponse(status: number, error: ProxyError): NextResponse {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

async function proxy(req: NextRequest, path: readonly string[]): Promise<NextResponse> {
  if (!ALLOWED_METHODS.has(req.method)) {
    return errorResponse(405, { code: "method_not_allowed", message: "Method not allowed" });
  }

  // Rate limiting (iteration #34, public profile — A07/A09): runs before the
  // origin gate so hostile noise burns its own budget; 429s are never
  // forwarded upstream.
  const decision = hitRateLimit(`proxy:${clientKey(req.headers)}`, proxyLimitPer5Minutes(), 300_000);
  if (!decision.allowed) {
    return NextResponse.json(
      { error: { code: "rate_limited", message: "Too many requests" } },
      {
        status: 429,
        headers: {
          "Cache-Control": "no-store",
          "Retry-After": String(decision.retryAfterSec),
        },
      },
    );
  }

  // Origin gate (iteration #33): state-changing methods must come from the
  // app itself — cross-site "simple requests" are rejected before anything
  // is read or forwarded (PAT: Cross-Site Request Forgery).
  if (req.method !== "GET" && !isTrustedOrigin(req)) {
    return errorResponse(403, { code: "forbidden_origin", message: "Cross-site request rejected" });
  }

  const resolved = await resolveConnection();
  if (!resolved) {
    return errorResponse(503, {
      code: "no_connection",
      message: "Grocy connection is not configured",
    });
  }

  let target: string;
  try {
    target = grocyApiUrl(resolved.connection, path, req.nextUrl.search);
  } catch {
    return errorResponse(502, { code: "invalid_target", message: "Invalid Grocy target URL" });
  }

  const headers = new Headers({ accept: "application/json" });
  if (resolved.connection.apiKey) {
    headers.set("GROCY-API-KEY", resolved.connection.apiKey);
  }
  const init: RequestInit = {
    method: req.method,
    headers,
    redirect: "manual",
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  };
  if (req.method === "POST" || req.method === "PUT") {
    // Cheap guard on the declared size, then a hard guard on the actual body:
    // the request must never be buffered into memory unbounded (DAST #30, DoS).
    const declaredLength = Number(req.headers.get("content-length") ?? "0");
    if (declaredLength > MAX_REQUEST_BYTES) {
      console.info(`[grocy-proxy] ${req.method} /${path.join("/")} -> request too large (${declaredLength})`);
      return errorResponse(413, { code: "too_large", message: "Request body too large" });
    }
    const raw = await req.arrayBuffer();
    if (raw.byteLength > MAX_REQUEST_BYTES) {
      console.info(`[grocy-proxy] ${req.method} /${path.join("/")} -> request too large (${raw.byteLength})`);
      return errorResponse(413, { code: "too_large", message: "Request body too large" });
    }
    if (raw.byteLength > 0) {
      init.body = raw;
      headers.set("content-type", req.headers.get("content-type") ?? "application/json");
    }
  }

  const started = Date.now();
  let upstream: Response;
  try {
    upstream = await fetch(target, init);
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === "TimeoutError";
    console.info(
      `[grocy-proxy] ${req.method} /${path.join("/")} -> ${isTimeout ? "timeout" : "network error"}`,
    );
    return errorResponse(isTimeout ? 504 : 502, {
      code: isTimeout ? "timeout" : "network",
      message: isTimeout ? "Grocy server timed out" : "Grocy server unreachable",
    });
  }

  const contentLength = Number(upstream.headers.get("content-length") ?? "0");
  if (contentLength > MAX_RESPONSE_BYTES) {
    console.info(`[grocy-proxy] ${req.method} /${path.join("/")} -> too large (${contentLength})`);
    return errorResponse(502, { code: "too_large", message: "Grocy response too large" });
  }

  const buffer = await upstream.arrayBuffer();
  if (buffer.byteLength > MAX_RESPONSE_BYTES) {
    return errorResponse(502, { code: "too_large", message: "Grocy response too large" });
  }

  console.info(
    `[grocy-proxy] ${req.method} /${path.join("/")} -> ${upstream.status} (${Date.now() - started}ms, ${resolved.source})`,
  );

  const responseHeaders = new Headers({
    "cache-control": "no-store",
    "content-type": upstream.headers.get("content-type") ?? "application/json",
    "x-grocy-status": String(upstream.status),
  });

  // 204/205 must not carry a body — the Response constructor rejects it.
  if (upstream.status === 204 || upstream.status === 205) {
    return new NextResponse(null, { status: upstream.status, headers: responseHeaders });
  }

  return new NextResponse(buffer, { status: upstream.status, headers: responseHeaders });
}

type Ctx = { params: Promise<{ path: string[] }> };

export async function GET(req: NextRequest, ctx: Ctx): Promise<NextResponse> {
  const { path } = await ctx.params;
  return proxy(req, path);
}

export async function POST(req: NextRequest, ctx: Ctx): Promise<NextResponse> {
  const { path } = await ctx.params;
  return proxy(req, path);
}

export async function PUT(req: NextRequest, ctx: Ctx): Promise<NextResponse> {
  const { path } = await ctx.params;
  return proxy(req, path);
}

export async function DELETE(req: NextRequest, ctx: Ctx): Promise<NextResponse> {
  const { path } = await ctx.params;
  return proxy(req, path);
}

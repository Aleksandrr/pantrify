import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { isPrivateIpLiteral } from "@/lib/grocy/private-network-guard";
import { DEMO_GROCY_URL, isDemoModeEnv } from "@/lib/grocy/demo";

/**
 * Server-side connection config for the Grocy BFF proxy.
 * Priority: DEMO_MODE kiosk (iteration #54) > encrypted cookie (set via UI)
 * > environment defaults.
 * The API key never leaves the server: it is stored encrypted
 * (AES-256-GCM) in an httpOnly cookie and is never sent to the browser.
 */

export const CONNECTION_COOKIE = "pantrify-conn";

export interface GrocyConnection {
  readonly baseUrl: string;
  readonly apiKey?: string | undefined;
}

interface SealedConnection {
  readonly url: string;
  readonly key?: string | undefined;
}

const CIPHER = "aes-256-gcm";
const IV_LENGTH = 12;
const TAG_LENGTH = 16;

function getSecret(): Buffer | null {
  const raw = process.env.SESSION_SECRET;
  if (!raw || raw.length < 32) return null;
  // Accept hex (64 chars) or any passphrase >= 32 chars (hashed to 32 bytes).
  if (/^[0-9a-fA-F]{64}$/.test(raw)) return Buffer.from(raw, "hex");
  return Buffer.from(raw, "utf8").subarray(0, 32);
}

export function sealConnection(connection: GrocyConnection): string | null {
  const secret = getSecret();
  if (!secret) return null;
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(CIPHER, secret, iv);
  const plaintext = Buffer.from(
    JSON.stringify({ url: connection.baseUrl, key: connection.apiKey } satisfies SealedConnection),
    "utf8",
  );
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1.${Buffer.concat([iv, tag, ciphertext]).toString("base64url")}`;
}

export function openConnection(sealed: string): GrocyConnection | null {
  const secret = getSecret();
  if (!secret) return null;
  if (!sealed.startsWith("v1.")) return null;
  let blob: Buffer;
  try {
    blob = Buffer.from(sealed.slice(3), "base64url");
  } catch {
    return null;
  }
  if (blob.length <= IV_LENGTH + TAG_LENGTH) return null;
  const iv = blob.subarray(0, IV_LENGTH);
  const tag = blob.subarray(IV_LENGTH, IV_LENGTH + TAG_LENGTH);
  const ciphertext = blob.subarray(IV_LENGTH + TAG_LENGTH);
  try {
    const decipher = createDecipheriv(CIPHER, secret, iv);
    decipher.setAuthTag(tag);
    const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    const parsed: unknown = JSON.parse(plaintext.toString("utf8"));
    return parseSealed(parsed);
  } catch {
    // Tampered cookie or wrong secret: treat as no connection (fail secure).
    return null;
  }
}

function parseSealed(value: unknown): GrocyConnection | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as Record<string, unknown>;
  const normalized = normalizeBaseUrl(typeof record.url === "string" ? record.url : "");
  if (!normalized) return null;
  // Iteration #34 (public profile): cookies sealed BEFORE the SSRF guard may
  // carry private IP literals — reject them here (pure check, no DNS; a
  // re-connection through the guarded POST is the legitimate path).
  // Iteration #58: the deployer-pinned env target is exempt — same trust
  // level as the env branch of resolveConnection (which never checks);
  // otherwise a LAN "key" login would seal fine and then loop on the login
  // screen forever (the #53 silent-loop bug class).
  const host = new URL(normalized).hostname.replace(/^\[|\]$/g, "");
  if (process.env.ALLOW_PRIVATE_GROCY !== "true" && isPrivateIpLiteral(host) && !isEnvPinnedTarget(normalized)) {
    return null;
  }
  const key = typeof record.key === "string" && record.key.length > 0 ? record.key : undefined;
  return { baseUrl: normalized, apiKey: key };
}

/**
 * Validate and normalize a user-supplied Grocy base URL.
 * Rules (anti-SSRF, see docs/project/security.md):
 * - only http/https schemes
 * - hostname required, no userinfo
 * - no fragments; search is not part of a base URL
 * - trailing slash stripped
 */
export function normalizeBaseUrl(input: string): string | null {
  if (input.length === 0 || input.length > 200) return null;
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (url.username !== "" || url.password !== "") return null;
  if (url.hostname.length === 0) return null;
  if (url.hash !== "") return null;
  const path = url.pathname.replace(/\/+$/, "");
  return `${url.protocol}//${url.host}${path}`;
}

/**
 * Iteration #58: is this URL the deployer-pinned GROCY_BASE_URL?
 *
 * The env target carries deployer trust — resolveConnection proxies to it
 * WITHOUT any SSRF check, and README-DEPLOY has always promised the same
 * for logins. Mode "key" login resubmits the pinned URL verbatim, so an
 * exact (normalized) match is the honest boundary of that trust: one URL,
 * zero widening. Anything else a user types goes through the guard as usual.
 */
export function isEnvPinnedTarget(baseUrl: string): boolean {
  const envUrl = normalizeBaseUrl(process.env.GROCY_BASE_URL ?? "");
  return envUrl !== null && envUrl === baseUrl;
}

export interface ResolvedConnection {
  readonly connection: GrocyConnection;
  readonly source: "cookie" | "env" | "demo";
}

export async function resolveConnection(): Promise<ResolvedConnection | null> {
  // DEMO_MODE (iteration #54) takes ABSOLUTE priority — kiosk semantics:
  // "demo only". A sealed cookie or an env URL/key must not be able to
  // re-point a public demo kiosk at another (possibly private) server, and
  // POST /api/connection refuses new logins with 403 demo_mode, so this
  // branch is the only connection the deployment can ever use.
  if (isDemoModeEnv(process.env.DEMO_MODE)) {
    return { connection: { baseUrl: DEMO_GROCY_URL }, source: "demo" };
  }
  const store = await cookies();
  const sealed = store.get(CONNECTION_COOKIE)?.value;
  if (sealed) {
    const opened = openConnection(sealed);
    if (opened) return { connection: opened, source: "cookie" };
  }
  const envUrl = normalizeBaseUrl(process.env.GROCY_BASE_URL ?? "");
  if (envUrl) {
    const envKey = process.env.GROCY_API_KEY;
    return {
      connection:
        envKey && envKey.length > 0 ? { baseUrl: envUrl, apiKey: envKey } : { baseUrl: envUrl },
      source: "env",
    };
  }
  return null;
}

/**
 * Login gate (iteration #53): decide whether the page renders the app or the
 * login screen. Pure on the resolved connection so it is unit-testable
 * without a request context.
 *
 * - cookie session (any, even a keyless demo one) -> the app: the user has
 *   explicitly connected from this browser before
 * - demo mode (DEMO_MODE=true) -> the app, pinned to the public demo
 *   instance — no login screen ever (iteration #54)
 * - env connection WITH an API key -> the app: headless single-user mode
 *   (deployer pinned GROCY_API_KEY)
 * - env connection WITHOUT a key -> login screen with the key field only
 *   (the URL field is fixed by the deployer; every Grocy user enters their
 *   own key — multi-user households)
 * - no connection at all -> login screen with URL + key fields
 */
export type LoginGate = { kind: "app" } | { kind: "login"; mode: "url+key" | "key"; envUrl: string | null };

export function loginGateFrom(resolved: ResolvedConnection | null): LoginGate {
  if (resolved === null) return { kind: "login", mode: "url+key", envUrl: null };
  if (resolved.source === "demo") return { kind: "app" };
  if (resolved.source === "cookie") return { kind: "app" };
  if (resolved.connection.apiKey) return { kind: "app" };
  return { kind: "login", mode: "key", envUrl: resolved.connection.baseUrl };
}

export function grocyApiUrl(connection: GrocyConnection, pathSegments: readonly (string | number)[], search: string): string {
  const base = new URL(connection.baseUrl);
  // Namespace guard (iteration #34, defense-in-depth): dot-segments must not
  // collapse out of the /api namespace on the upstream. Live behavior: Next.js
  // canonicalizes encoded dot-segments BEFORE routing (DAST evidence), this
  // guard protects against future framework changes and direct callers.
  for (const segment of pathSegments) {
    const s = String(segment);
    if (s === "" || s === "." || s === "..") {
      throw new Error(`Unsafe path segment rejected: ${JSON.stringify(s)}`);
    }
  }
  const apiPath = `${base.pathname === "/" ? "" : base.pathname}/api/${pathSegments.map((segment) => encodeURIComponent(segment)).join("/")}`;
  const url = new URL(apiPath, base);
  const prefix = `${base.pathname === "/" ? "" : base.pathname}/api/`;
  if (!url.pathname.startsWith(prefix)) {
    throw new Error(`Target path escaped the /api namespace: ${url.pathname}`);
  }
  if (search) {
    const params = new URLSearchParams(search);
    params.delete("XTransformPort");
    url.search = params.toString();
  }
  return url.toString();
}

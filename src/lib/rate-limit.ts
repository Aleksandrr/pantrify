import "server-only";

/**
 * In-memory sliding-window rate limiter (iteration #34, public deployment —
 * RULES.md 7.7 A07: "rate limit на логин и восстановление", A09-DoS).
 *
 * Pre-fix evidence (scripts/probe-public-34.mjs): 15 rapid POSTs to
 * /api/connection — all 200, zero 429s. On a public host that makes the
 * connection probe a brute-force oracle for Grocy API keys and the BFF an
 * easy resource-exhaustion target.
 *
 * Keying: the LAST entry of X-Forwarded-For. The deployment model (see
 * README-DEPLOY) puts the app behind exactly one trusted reverse proxy that
 * stamps XFF (Caddy both replaces it and appends the real client IP), so the
 * last entry is the address our proxy vouches for. Direct exposure without a
 * proxy is a documented misconfiguration: a client can then spoof XFF and
 * rotate buckets — the public profile REQUIRES a TLS reverse proxy anyway.
 *
 * Scope limits (documented, deliberate):
 * - in-memory, per-process: single-instance deployments; for a multi-replica
 *   fleet the limiter needs a shared store (Redis) — out of scope, noted in
 *   docs/project/security.md;
 * - a shared bucket "direct" is used when XFF is absent (local/dev/ops).
 */

const buckets = new Map<string, number[]>();
const MAX_TRACKED_KEYS = 4096;

export interface RateDecision {
  readonly allowed: boolean;
  readonly retryAfterSec: number;
}

/** Client key: last XFF entry, or "direct" when the header is absent. */
export function clientKey(headers: Headers): string {
  const xff = headers.get("x-forwarded-for");
  if (!xff) return "direct";
  const parts = xff
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
  return parts.length > 0 ? (parts[parts.length - 1] as string) : "direct";
}

function prune(now: number, windowMs: number, stamps: number[]): number[] {
  return stamps.filter((t) => now - t < windowMs);
}

export function hitRateLimit(bucket: string, limit: number, windowMs: number): RateDecision {
  const now = Date.now();
  const stamps = prune(now, windowMs, buckets.get(bucket) ?? []);
  if (stamps.length >= limit) {
    const oldest = stamps[0] ?? now;
    buckets.set(bucket, stamps);
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000)) };
  }
  stamps.push(now);
  buckets.set(bucket, stamps);
  if (buckets.size > MAX_TRACKED_KEYS) {
    // Memory guard for spoofed-key rotation: drop the oldest-inserted half.
    const excess = buckets.size - MAX_TRACKED_KEYS / 2;
    let dropped = 0;
    for (const key of buckets.keys()) {
      if (dropped >= excess) break;
      buckets.delete(key);
      dropped += 1;
    }
  }
  return { allowed: true, retryAfterSec: 0 };
}

function intEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return Math.min(parsed, 1_000_000);
}

/** Read per call (not at module load) so tests and ops can retune on the fly. */
export function connectionLimitPerMinute(): number {
  return intEnv("RATE_LIMIT_CONNECTION_PER_MINUTE", 10);
}

export function proxyLimitPer5Minutes(): number {
  return intEnv("RATE_LIMIT_PROXY_PER_5MINUTES", 600);
}

export function resetRateLimitsForTests(): void {
  buckets.clear();
}

import "server-only";
import { isIP } from "node:net";
import { lookup } from "node:dns/promises";

/**
 * Anti-SSRF guard for user-supplied Grocy targets (iteration #34, public
 * deployment threat model — RULES.md 7.7 A01: "SSRF — исходящие запросы только
 * по allowlist").
 *
 * Threat: POST /api/connection makes the SERVER fetch a user-chosen URL
 * (probe + later BFF proxying). On a public host this is a straight SSRF:
 * internal port scanning, cloud metadata (169.254.169.254), loopback services.
 * Pre-fix evidence: scripts/probe-public-34.mjs — a loopback listener was
 * reached 19 times, integer IPv4 notation (http://2130706433) included.
 *
 * What is blocked (IANA IPv4 Special-Purpose Address Registry + RFC 4291
 * scoped addresses for IPv6):
 * - loopback, private, link-local (incl. cloud metadata), CGNAT (100.64/10),
 *   reserved/benchmark/documentation ranges — for both IPv4 and IPv6;
 * - IPv4-mapped (::ffff:0:0/96) and IPv4-translated (64:ff9b::/96) IPv6;
 * - hostnames that RESOLVE (dns.lookup, all addresses) into any blocked range —
 *   this also covers exotic notations that reach the resolver (getaddrinfo
 *   parses integer/octal/hex forms). WHATWG URL additionally canonicalizes
 *   most IPv4 notations to dotted form before we see them.
 *
 * Escape hatch: ALLOW_PRIVATE_GROCY=true re-enables private targets for
 * cookie-based connections (self-hosted LAN setups where the frontend server
 * sits on the same network). Env-mode GROCY_BASE_URL stays deployer-trusted
 * and is never checked here.
 *
 * Residual risk (documented in docs/project/security.md): DNS rebinding
 * TOCTOU — validation happens at connection time; redirect: "manual" on both
 * the probe and the proxy closes the redirect-based variant.
 */

export interface TargetVerdict {
  readonly ok: boolean;
  readonly reason?: "private_target";
}

const IPV4_BLOCKED: ReadonlyArray<readonly [number, number]> = [
  [0x00000000, 0x00ffffff], // 0.0.0.0/8 "this network"
  [0x0a000000, 0x0affffff], // 10.0.0.0/8 private
  [0x64400000, 0x647fffff], // 100.64.0.0/10 CGNAT (Tailscale et al.)
  [0x7f000000, 0x7fffffff], // 127.0.0.0/8 loopback
  [0xa9fe0000, 0xa9feffff], // 169.254.0.0/16 link-local + cloud metadata
  [0xac100000, 0xac1fffff], // 172.16.0.0/12 private
  [0xc0000000, 0xc00000ff], // 192.0.0.0/24 special (DSLite marker)
  [0xc0000200, 0xc00002ff], // 192.0.2.0/24 TEST-NET-1
  [0xc0a80000, 0xc0a8ffff], // 192.168.0.0/16 private
  [0xc6120000, 0xc613ffff], // 198.18.0.0/15 benchmark
  [0xc6336400, 0xc63364ff], // 198.51.100.0/24 TEST-NET-2
  [0xcb007100, 0xcb0071ff], // 203.0.113.0/24 TEST-NET-3
  [0xf0000000, 0xffffffff], // 240.0.0.0/4 reserved + broadcast
];

const V4_MAPPED_START = 0xffff00000000n;
const V4_MAPPED_END = 0xffffffffffffn;
const V4_TRANSLATED_START = 0x64ff9b000000000000000000000000n;
const V4_TRANSLATED_END = 0x64ff9bffffffffffffffffffffffffn;
const LOW_112_BITS = (1n << 112n) - 1n;
const IPV6_ULA_START = 0xfc00n << 112n;
const IPV6_ULA_END = (0xfdffn << 112n) | LOW_112_BITS; // fc00::/7
const IPV6_LINK_LOCAL_START = 0xfe80n << 112n;
const IPV6_LINK_LOCAL_END = (0xfebfn << 112n) | LOW_112_BITS; // fe80::/10
const IPV6_DOC_START = 0x20010db8n << 96n;
const IPV6_DOC_END = (0x20010db8n << 96n) | ((1n << 96n) - 1n); // 2001:db8::/32

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const octet = Number(part);
    if (octet > 255) return null;
    value = (value << 8) | octet;
  }
  return value >>> 0;
}

function ipv6ToBigint(ip: string): bigint | null {
  let text = ip;
  // Embedded IPv4 tail (::ffff:127.0.0.1) — expand into two 16-bit groups.
  if (text.includes(".")) {
    const lastColon = text.lastIndexOf(":");
    if (lastColon === -1) return null;
    const v4 = ipv4ToInt(text.slice(lastColon + 1));
    if (v4 === null) return null;
    const hex = v4.toString(16).padStart(8, "0");
    text = `${text.slice(0, lastColon + 1)}${hex.slice(0, 4)}:${hex.slice(4)}`;
  }
  const doubleColon = text.indexOf("::");
  let groups: string[];
  if (doubleColon === -1) {
    groups = text.split(":");
    if (groups.length !== 8) return null;
  } else {
    if (text.indexOf("::", doubleColon + 1) !== -1) return null; // at most one "::"
    const left = text.slice(0, doubleColon).split(":").filter(Boolean);
    const right = text.slice(doubleColon + 2).split(":").filter(Boolean);
    const missing = 8 - left.length - right.length;
    if (missing < 0) return null;
    groups = [...left, ...Array<string>(missing).fill("0"), ...right];
  }
  let value = 0n;
  for (const group of groups) {
    if (!/^[0-9a-fA-F]{1,4}$/.test(group)) return null;
    value = (value << 16n) | BigInt(parseInt(group, 16));
  }
  return value;
}

function isBlockedIpv4(value: number): boolean {
  return IPV4_BLOCKED.some(([start, end]) => value >= start && value <= end);
}

function isBlockedIpv6(value: bigint): boolean {
  if (value === 0n || value === 1n) return true; // :: and ::1
  if (value >= IPV6_ULA_START && value <= IPV6_ULA_END) return true; // fc00::/7 ULA
  if (value >= IPV6_LINK_LOCAL_START && value <= IPV6_LINK_LOCAL_END) return true; // fe80::/10
  if (value >= IPV6_DOC_START && value <= IPV6_DOC_END) return true; // 2001:db8::/32
  // IPv4-mapped (::ffff:0:0/96) and IPv4-translated (64:ff9b::/96):
  // the embedded IPv4 address must be checked against the v4 blocklist.
  if (value >= V4_MAPPED_START && value <= V4_MAPPED_END) {
    return isBlockedIpv4(Number(value & 0xffffffffn));
  }
  if (value >= V4_TRANSLATED_START && value <= V4_TRANSLATED_END) {
    return isBlockedIpv4(Number(value & 0xffffffffn));
  }
  return false;
}

/** Pure check for IP-literal hostnames (no DNS). Non-literals -> false. */
export function isPrivateIpLiteral(host: string): boolean {
  const family = isIP(host);
  if (family === 4) {
    const value = ipv4ToInt(host);
    return value !== null && isBlockedIpv4(value);
  }
  if (family === 6) {
    const value = ipv6ToBigint(host);
    return value !== null && isBlockedIpv6(value);
  }
  return false;
}

function privateGuardDisabled(): boolean {
  return process.env.ALLOW_PRIVATE_GROCY === "true";
}

/**
 * Full async check of a base URL: IP literals are classified directly,
 * hostnames are resolved via dns.lookup (ALL addresses must be public).
 * Unresolvable hostnames are NOT blocked here — the connection probe
 * will fail with a natural "network" error for those.
 */
export async function assertPublicGrocyTarget(baseUrl: string): Promise<TargetVerdict> {
  if (privateGuardDisabled()) return { ok: true };
  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    return { ok: false, reason: "private_target" };
  }
  const host = url.hostname.replace(/^\[|\]$/g, ""); // URL strips v6 brackets already, belt&braces
  if (isPrivateIpLiteral(host)) return { ok: false, reason: "private_target" };
  if (isIP(host) !== 0) return { ok: true }; // public IP literal
  try {
    const addresses = await lookup(host, { all: true });
    const anyPrivate = addresses.some((a) => isPrivateIpLiteral(a.address));
    return anyPrivate ? { ok: false, reason: "private_target" } : { ok: true };
  } catch {
    // DNS failure: let the probe fail naturally (network 502).
    return { ok: true };
  }
}
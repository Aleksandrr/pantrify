import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { assertPublicGrocyTarget, isPrivateIpLiteral } from "@/lib/grocy/private-network-guard";

vi.mock("node:dns/promises", () => ({
  lookup: vi.fn(),
}));

import { lookup } from "node:dns/promises";

// dns.lookup перегружен: ReturnType vi.mocked берёт последнюю перегрузку
// (одиночный LookupAddress) — каст к Mock с пермиссивными сигнатурами.
const mockLookup = vi.mocked(lookup) as unknown as Mock;

beforeEach(() => {
  mockLookup.mockReset();
  delete process.env.ALLOW_PRIVATE_GROCY;
});

describe("isPrivateIpLiteral — IPv4 (IANA special-purpose registry)", () => {
  it.each([
    ["127.0.0.1", true, "loopback"],
    ["127.255.255.254", true, "loopback /8 tail"],
    ["0.0.0.0", true, "this-network"],
    ["0.1.2.3", true, "this-network /8"],
    ["10.1.2.3", true, "private 10/8"],
    ["172.16.0.1", true, "private 172.16/12 start"],
    ["172.31.255.255", true, "private 172.16/12 end"],
    ["192.168.0.1", true, "private 192.168/16"],
    ["169.254.169.254", true, "link-local + cloud metadata"],
    ["169.254.0.0", true, "link-local start"],
    ["100.64.0.1", true, "CGNAT start"],
    ["100.127.255.254", true, "CGNAT end"],
    ["192.0.0.1", true, "DSLite marker 192.0.0/24"],
    ["192.0.2.1", true, "TEST-NET-1"],
    ["198.51.100.7", true, "TEST-NET-2"],
    ["203.0.113.9", true, "TEST-NET-3"],
    ["198.18.0.1", true, "benchmark 198.18/15"],
    ["198.19.255.255", true, "benchmark end"],
    ["240.0.0.1", true, "reserved 240/4"],
    ["255.255.255.255", true, "broadcast"],
  ])("%s -> %s (%s)", (ip, expected) => {
    expect(isPrivateIpLiteral(ip)).toBe(expected);
  });

  it.each([
    ["172.15.255.255", "just below 172.16/12"],
    ["172.32.0.1", "just above 172.16/12"],
    ["100.63.255.255", "just below CGNAT"],
    ["100.128.0.0", "just above CGNAT"],
    ["169.255.0.1", "just above link-local"],
    ["192.169.0.1", "lookalike of 192.168/16"],
    ["8.8.8.8", "public DNS"],
    ["1.1.1.1", "public DNS"],
    ["93.184.216.34", "public example"],
  ])("%s is public (%s)", (ip) => {
    expect(isPrivateIpLiteral(ip)).toBe(false);
  });
});

describe("isPrivateIpLiteral — IPv6 (RFC 4291 scoped + mapped)", () => {
  it.each([
    ["::1", "loopback"],
    ["::", "unspecified"],
    ["fe80::1", "link-local"],
    ["fc00::1", "ULA start"],
    ["fd12:3456:789a::1", "ULA (random local)"],
    ["2001:db8::1", "documentation"],
    ["::ffff:127.0.0.1", "v4-mapped loopback"],
    ["::ffff:169.254.169.254", "v4-mapped cloud metadata"],
    ["::ffff:10.0.0.1", "v4-mapped private"],
    ["64:ff9b::127.0.0.1", "v4-translated loopback"],
  ])("%s -> blocked (%s)", (ip) => {
    expect(isPrivateIpLiteral(ip)).toBe(true);
  });

  it.each([
    ["::ffff:8.8.8.8", "v4-mapped public"],
    ["2606:4700:4700::1111", "public (Cloudflare DNS)"],
    ["2a00:1450:4001:81b::200e", "public (Google)"],
  ])("%s is public (%s)", (ip) => {
    expect(isPrivateIpLiteral(ip)).toBe(false);
  });
});

describe("isPrivateIpLiteral — non-literals need DNS (pure check passes them on)", () => {
  it("hostnames are not classified by the pure check", () => {
    expect(isPrivateIpLiteral("localhost")).toBe(false);
    expect(isPrivateIpLiteral("demo.grocy.info")).toBe(false);
    expect(isPrivateIpLiteral("2130706433")).toBe(false); // integer form — resolver path
    expect(isPrivateIpLiteral("")).toBe(false);
  });
});

describe("assertPublicGrocyTarget", () => {
  it("blocks IP literals without touching DNS", async () => {
    const verdict = await assertPublicGrocyTarget("http://127.0.0.1:9999");
    expect(verdict).toEqual({ ok: false, reason: "private_target" });
    expect(mockLookup).not.toHaveBeenCalled();
  });

  it("blocks cloud metadata and private literals", async () => {
    for (const url of ["http://169.254.169.254/latest/meta-data/", "http://10.0.0.1/", "http://192.168.1.1/", "http://[::1]:3000/"]) {
      await expect(assertPublicGrocyTarget(url)).resolves.toEqual({ ok: false, reason: "private_target" });
    }
  });

  it("resolves hostnames and blocks when ANY address is private", async () => {
    mockLookup.mockResolvedValue([
      { address: "93.184.216.34", family: 4 },
      { address: "10.0.0.7", family: 4 },
    ]);
    await expect(assertPublicGrocyTarget("https://evil.example.com")).resolves.toEqual({
      ok: false,
      reason: "private_target",
    });
    expect(mockLookup).toHaveBeenCalledWith("evil.example.com", { all: true });
  });

  it("allows hostnames resolving to public addresses only", async () => {
    mockLookup.mockResolvedValue([{ address: "93.184.216.34", family: 4 }]);
    await expect(assertPublicGrocyTarget("https://demo.grocy.info")).resolves.toEqual({ ok: true });
  });

  it("resolver failure is not blocked here (probe fails naturally with 502)", async () => {
    mockLookup.mockRejectedValue(new Error("ENOTFOUND"));
    await expect(assertPublicGrocyTarget("https://nonexistent.example.com")).resolves.toEqual({ ok: true });
  });

  it("unparseable input is rejected", async () => {
    await expect(assertPublicGrocyTarget("not a url")).resolves.toEqual({ ok: false, reason: "private_target" });
  });

  it("ALLOW_PRIVATE_GROCY=true bypasses the guard (self-hosted LAN profile)", async () => {
    process.env.ALLOW_PRIVATE_GROCY = "true";
    await expect(assertPublicGrocyTarget("http://127.0.0.1:9999")).resolves.toEqual({ ok: true });
    expect(mockLookup).not.toHaveBeenCalled();
  });
});

// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { purgeApiCache, PURGE_API_CACHE_MESSAGE } from "@/lib/pwa";

describe("purgeApiCache (client helper, iteration #34)", () => {
  it("posts the purge message to the controlling service worker", () => {
    const postMessage = vi.fn();
    vi.stubGlobal("navigator", {
      serviceWorker: { controller: { postMessage } },
    });
    purgeApiCache();
    expect(postMessage).toHaveBeenCalledWith({ type: PURGE_API_CACHE_MESSAGE });
    vi.unstubAllGlobals();
  });

  it("is a no-op without a controller (fresh install)", () => {
    vi.stubGlobal("navigator", { serviceWorker: { controller: null } });
    expect(() => purgeApiCache()).not.toThrow();
    vi.unstubAllGlobals();
  });

  it("is a no-op on the server (no navigator)", () => {
    vi.stubGlobal("navigator", undefined);
    expect(() => purgeApiCache()).not.toThrow();
    vi.unstubAllGlobals();
  });
});

describe("service worker message contract (public/sw.js)", () => {
  it("purge-api-cache drops pantrify-api-* caches and leaves the shell alone", async () => {
    const listeners: Record<string, (event: { data?: unknown }) => void> = {};
    const deleted: string[] = [];
    vi.stubGlobal("self", {
      addEventListener: (type: string, handler: (event: { data?: unknown }) => void) => {
        listeners[type] = handler;
      },
      location: { origin: "http://localhost:3000" },
      skipWaiting: async () => {},
      clients: { claim: async () => {} },
    });
    vi.stubGlobal("caches", {
      keys: async () => ["pantrify-api-0.2.0", "pantrify-shell-0.2.0"],
      delete: async (key: string) => {
        deleted.push(key);
        return true;
      },
      open: async () => ({ add: async () => {}, match: async () => null }),
    });

    // Side-effect import of the plain-JS service worker (allowJs; not type-checked).
    // @ts-expect-error — public/sw.js is a plain browser script without declarations
    await import("../../public/sw.js");

    const messageHandler = listeners.message;
    expect(messageHandler).toBeTypeOf("function");
    messageHandler?.({ data: { type: "purge-api-cache" } });
    // Best-effort async handler: let microtasks flush.
    await new Promise((r) => setTimeout(r, 10));

    expect(deleted).toContain("pantrify-api-0.2.0");
    expect(deleted).not.toContain("pantrify-shell-0.2.0");

    // Unknown messages must not purge anything.
    deleted.length = 0;
    messageHandler?.({ data: { type: "something-else" } });
    await new Promise((r) => setTimeout(r, 10));
    expect(deleted).toEqual([]);

    vi.unstubAllGlobals();
  });
});

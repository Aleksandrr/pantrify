import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Iteration #59 — Providers publishes the request CSP nonce to the
 * get-nonce module so react-remove-scroll's <style> injections (Radix modal
 * scroll lock) carry a valid nonce instead of being blocked by the
 * hash-only `style-src` policy.
 *
 * Published ONCE per PAGE LOAD — module scope, not per component: the roots
 * swap without a document reload (login gate -> router.refresh() -> app
 * root) and the remounted Providers receives the FRESH nonce of that RSC
 * fetch, but the loaded document's CSP still knows only the original one.
 * Each test imports the module fresh (vi.resetModules) to model a new page
 * load.
 */

const { setNonceMock } = vi.hoisted(() => ({ setNonceMock: vi.fn() }));
vi.mock("get-nonce", () => ({ setNonce: setNonceMock }));

async function freshProviders() {
  vi.resetModules();
  return import("@/components/providers");
}

beforeEach(() => {
  setNonceMock.mockClear();
});

describe("Providers — CSP nonce publish (iteration #59)", () => {
  it("publishes the document nonce once; later re-renders with a fresh nonce do not re-publish", async () => {
    const { Providers } = await freshProviders();
    const { rerender } = render(<Providers nonce="alpha">x</Providers>);
    expect(setNonceMock).toHaveBeenCalledTimes(1);
    expect(setNonceMock).toHaveBeenCalledWith("alpha");

    // A client navigation re-executes the server root: the new nonce is NOT
    // valid for the already-loaded document — it must not be published.
    rerender(<Providers nonce="beta">x</Providers>);
    expect(setNonceMock).toHaveBeenCalledTimes(1);
  });

  it("renders without a nonce without touching the module", async () => {
    const { Providers } = await freshProviders();
    const { rerender } = render(<Providers>x</Providers>);
    expect(setNonceMock).not.toHaveBeenCalled();
    rerender(<Providers nonce="late">x</Providers>);
    // The first DEFINED nonce wins (the hydration path always has one).
    expect(setNonceMock).toHaveBeenCalledTimes(1);
    expect(setNonceMock).toHaveBeenCalledWith("late");
  });

  it("a REMOUNTED root (login gate -> router.refresh() -> app root) does not re-publish", async () => {
    const { Providers } = await freshProviders();
    // The login screen mounts first — with the DOCUMENT's nonce.
    const login = render(<Providers nonce="document-nonce">login</Providers>);
    expect(setNonceMock).toHaveBeenCalledWith("document-nonce");

    // Successful login: router.refresh() re-renders the page into AppRoot —
    // a FRESH Providers mount carrying the RSC fetch's fresh nonce. The
    // document CSP is unchanged, so the fresh nonce must NOT be published
    // (the live repro: the scroll-lock <style> came out blocked).
    login.unmount();
    render(<Providers nonce="fresh-rsc-nonce">app</Providers>);
    expect(setNonceMock).toHaveBeenCalledTimes(1);
    expect(setNonceMock).toHaveBeenCalledWith("document-nonce");
  });
});

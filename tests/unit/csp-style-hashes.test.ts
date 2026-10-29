import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { EMPTY_STYLE_HASH, NEXT_THEMES_TRANSITION_HASH, SONNER_STYLE_HASH, STYLE_ELEMENT_HASHES } from "@/lib/csp";

/**
 * CSP style-element hashes (iteration #54) are pinned from the dependency
 * versions locked in bun.lock. This suite recomputes them FROM node_modules:
 * a dependency upgrade that changes the injected <style> content turns the
 * suite red — the developer then updates src/lib/csp.ts instead of shipping
 * console CSP violations to every user.
 */

function sha256(source: string): string {
  return `'sha256-${createHash("sha256").update(source, "utf8").digest("base64")}'`;
}

function readDependency(relPath: string): string {
  return readFileSync(resolve(process.cwd(), "node_modules", relPath), "utf8");
}

describe("CSP style-element hashes match the installed dependencies", () => {
  it("the pinned empty-string hash is the sha256 of '' (sonner inserts the <style> empty first)", () => {
    expect(sha256("")).toBe(EMPTY_STYLE_HASH);
  });

  it("sonner's injected toast stylesheet hashes to the pinned value", () => {
    const dist = readDependency("sonner/dist/index.mjs");
    const match = dist.match(/__insertCSS\(("(?:[^"\\]|\\.)*")\);/);
    expect(match, "sonner dist: __insertCSS call with a string literal not found").toBeTruthy();
    const css = JSON.parse(match![1] as string) as string;
    expect(sha256(css)).toBe(SONNER_STYLE_HASH);
  });

  it("next-themes' disableTransitionOnChange guard rule hashes to the pinned value", () => {
    const dist = readDependency("next-themes/dist/index.mjs");
    const match = dist.match(/createTextNode\("(\*,\*::before,\*::after\{[^"]*transition:none!important\})"\)/);
    expect(match, "next-themes dist: transitions:none text node not found").toBeTruthy();
    expect(sha256(match![1] as string)).toBe(NEXT_THEMES_TRANSITION_HASH);
  });

  it("the pinned set contains exactly the three guarded injections", () => {
    expect(STYLE_ELEMENT_HASHES).toEqual([EMPTY_STYLE_HASH, SONNER_STYLE_HASH, NEXT_THEMES_TRANSITION_HASH]);
  });
});

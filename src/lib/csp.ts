/**
 * CSP style-element hashes (iteration #54).
 *
 * The production `style-src 'self'` policy blocks every runtime <style>
 * ELEMENT injection — and exactly three exist in the client dependency
 * tree (found by matching the sha256 hashes from a live browser console
 * against the libraries' dist sources):
 *
 * 1. sonner (toast) — `__insertCSS` appends an EMPTY <style> to <head>
 *    first and only then appends the text node, so BOTH the empty content
 *    and the full stylesheet are checked by the browser -> two hashes;
 * 2. next-themes — `disableTransitionOnChange` injects a
 *    `*{transition:none!important}` guard <style> on every theme switch.
 *
 * The hashes are pinned from the dependency versions locked in bun.lock.
 * tests/unit/csp-style-hashes.test.ts recomputes them FROM node_modules on
 * every run, so a dependency upgrade that changes the injected CSS turns
 * the suite red instead of silently resurrecting console CSP violations.
 *
 * Style ATTRIBUTES stay covered by the separate `style-src-attr
 * 'unsafe-inline'` (React/Radix inline styles) — hashes here apply to
 * elements only. The nonce'd injections (react-remove-scroll's scroll-lock
 * sheets, iteration #59) are covered by the per-request `'nonce-…'` that
 * src/proxy.ts adds to style-src — never by these static hashes: their
 * content embeds the user's scrollbar width and changes per browser.
 */

/** sha256 of the empty string — sonner's insert-then-fill first step. */
export const EMPTY_STYLE_HASH = "'sha256-47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU='";

/** sha256 of sonner's injected toast stylesheet (dist constant). */
export const SONNER_STYLE_HASH = "'sha256-StEaX+se6YS7pqjzrzMIA0KaX9zF/8zAhvQXZAe5epY='";

/** sha256 of next-themes' disableTransitionOnChange guard rule. */
export const NEXT_THEMES_TRANSITION_HASH = "'sha256-skqujXORqzxt1aE0NNXxujEanPTX6raoqSscTV/Ww/Y='";

export const STYLE_ELEMENT_HASHES: readonly string[] = [
  EMPTY_STYLE_HASH,
  SONNER_STYLE_HASH,
  NEXT_THEMES_TRANSITION_HASH,
];

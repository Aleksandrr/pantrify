"use client";

import { QueryClientProvider } from "@tanstack/react-query";
import { setNonce } from "get-nonce";
import { ThemeProvider } from "next-themes";
import { useEffect, useState } from "react";
import { createQueryClient } from "@/lib/query-client";

/**
 * `nonce` (iteration #54): the CSP nonce of the current response, plumbed
 * from page.tsx (headers() -> x-nonce set by src/proxy.ts). next-themes
 * renders an inline theme-init <script>; without the nonce it is blocked by
 * the production `script-src 'nonce-…' 'strict-dynamic'` policy (console
 * error + theme flash on first paint).
 *
 * Iteration #59: the SAME nonce now also reaches the <style> elements that
 * react-remove-scroll / react-remove-scroll-bar inject when a Radix modal
 * dialog opens (scroll lock + scrollbar-gap compensation). Their injector
 * (react-style-singleton) reads the nonce through the get-nonce module —
 * and its content embeds the user's scrollbar width, so it can never be
 * covered by the static style-src hashes of src/lib/csp.ts. Publishing the
 * nonce here keeps `style-src` hash-only: the injected sheets carry
 * `nonce="…"` and the browser accepts them without a single violation.
 *
 * Published ONCE per PAGE LOAD (module scope, not a ref): the roots swap
 * without a document reload — the login gate renders LoginRoot, and the
 * successful login's router.refresh() re-renders the page into AppRoot —
 * while client-side navigations re-execute the server root (headers()) and
 * deliver a FRESH nonce. Either way the remounted Providers sees a nonce
 * the loaded document's CSP does not know; only the FIRST mount
 * (hydration, be it the login or the app root) holds the nonce the browser
 * will actually accept. Property mutation instead of variable
 * reassignment keeps the React-compiler lint rule calm.
 */
const publishedNonceBox: { value: string | null } = { value: null };

export function Providers({ children, nonce }: { children: React.ReactNode; nonce?: string | undefined }) {
  const [queryClient] = useState(createQueryClient);

  useEffect(() => {
    if (nonce === undefined || publishedNonceBox.value !== null) return;
    publishedNonceBox.value = nonce;
    setNonce(nonce);
  }, [nonce]);

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider
        attribute="class"
        defaultTheme="system"
        enableSystem
        disableTransitionOnChange
        // exactOptionalPropertyTypes: next-themes declares `nonce?: string`,
        // so the prop is spread only when actually defined.
        {...(nonce === undefined ? {} : { nonce })}
      >
        {children}
      </ThemeProvider>
    </QueryClientProvider>
  );
}

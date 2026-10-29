"use client";

import { QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import { useState } from "react";
import { createQueryClient } from "@/lib/query-client";

/**
 * `nonce` (iteration #54): the CSP nonce of the current response, plumbed
 * from page.tsx (headers() -> x-nonce set by src/proxy.ts). next-themes
 * renders an inline theme-init <script>; without the nonce it is blocked by
 * the production `script-src 'nonce-…' 'strict-dynamic'` policy (console
 * error + theme flash on first paint).
 */
export function Providers({ children, nonce }: { children: React.ReactNode; nonce?: string | undefined }) {
  const [queryClient] = useState(createQueryClient);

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

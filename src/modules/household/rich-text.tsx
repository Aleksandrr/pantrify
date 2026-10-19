"use client";

import { cn } from "@/lib/utils";

/**
 * Grocy descriptions may be plain text or user-authored HTML (same trust level
 * as the stock Grocy UI; inline handlers are blocked by the nonce CSP).
 */
export function RichText({ value, className }: { value: string | null; className?: string }) {
  if (value === null || value.trim().length === 0) return null;
  const isHtml = /<[a-z][^>]*>/i.test(value);
  if (isHtml) {
    return (
      <div
        className={cn(
          "prose prose-sm max-w-none text-sm leading-relaxed [&_h1]:mt-3 [&_h1]:text-base [&_h1]:font-bold [&_li]:ml-4 [&_li]:list-disc [&_p]:my-2",
          className,
        )}
        dangerouslySetInnerHTML={{ __html: value }}
      />
    );
  }
  return <p className={cn("whitespace-pre-line text-sm leading-relaxed", className)}>{value}</p>;
}

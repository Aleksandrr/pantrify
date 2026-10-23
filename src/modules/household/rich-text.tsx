"use client";

import { useMemo } from "react";
import { sanitizeGrocyHtml } from "@/lib/sanitize-html";
import { cn } from "@/lib/utils";

/**
 * Grocy descriptions may be plain text or user-authored HTML. HTML is
 * sanitized with DOMPurify (RULES.md 7.1, PAT XSS Injection / Tabnabbing)
 * on top of the nonce CSP: on*-handlers, scripts, javascript: URIs and
 * inline styles are stripped before dangerouslySetInnerHTML.
 */
export function RichText({ value, className }: { value: string | null; className?: string }) {
  const safeHtml = useMemo(
    () => (value !== null && /<[a-z][^>]*>/i.test(value) ? sanitizeGrocyHtml(value) : null),
    [value],
  );
  if (value === null || value.trim().length === 0) return null;
  if (safeHtml !== null) {
    return (
      <div
        className={cn(
          "prose prose-sm max-w-none text-sm leading-relaxed [&_h1]:mt-3 [&_h1]:text-base [&_h1]:font-bold [&_li]:ml-4 [&_li]:list-disc [&_p]:my-2",
          className,
        )}
        dangerouslySetInnerHTML={{ __html: safeHtml }}
      />
    );
  }
  return <p className={cn("whitespace-pre-line text-sm leading-relaxed", className)}>{value}</p>;
}

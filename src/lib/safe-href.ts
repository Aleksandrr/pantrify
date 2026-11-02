/**
 * Href scheme guard for URLs that come from stored data (userfield link
 * values — entered by hand or imported from a sheet, iteration #67).
 *
 * React renders attribute values literally, so an `<a href={value}>` with a
 * `javascript:`/`data:`/`vbscript:` value is a live XSS vector (PAT
 * "XSS filter bypass / javascript URI"). The scheme is the only dangerous
 * part: a URL without a scheme resolves relative to the origin and cannot
 * execute script. Browsers strip tabs/newlines inside URLs before parsing
 * ("jav\tascript:" executes), so the scheme is detected on a copy with ALL
 * ASCII whitespace and control characters removed.
 */

const ALLOWED_HREF_SCHEMES = new Set(["http:", "https:", "mailto:", "tel:"]);

/** The scheme of a data URL (lowercased, "javascript:"), or null when the
 *  URL has none ("example.com/path", "#anchor", "/api/…"). */
export function hrefScheme(url: string): string | null {
  // Strip every char a URL parser would drop or that can smuggle a scheme
  // past a naive /^[a-z]+:/ check (tab/LF/CR are stripped by browsers, the
  // rest makes the URL invalid — either way the check must be paranoid).
  const cleaned = url.replace(/[\u0000-\u0020\u007F]/g, "");
  const match = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(cleaned);
  return match === null ? null : `${match[1]?.toLowerCase()}:`;
}

/** True when the URL is safe to put into an href: no scheme, or a scheme
 *  from the allow-list. `javascript:alert(1)` (in any casing, with any
 *  embedded whitespace) is refused; inert text is rendered instead. */
export function isSafeHref(url: string): boolean {
  const scheme = hrefScheme(url);
  return scheme === null || ALLOWED_HREF_SCHEMES.has(scheme);
}

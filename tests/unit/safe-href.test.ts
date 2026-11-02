import { describe, expect, it } from "vitest";
import { hrefScheme, isSafeHref } from "@/lib/safe-href";

/** Href scheme guard (iteration #67): stored link values are untrusted —
 *  the PAT javascript-URI family (casing, embedded whitespace, control
 *  characters) must never make it into an href; scheme-less values stay. */

describe("isSafeHref", () => {
  it.each([
    "javascript:alert(1)",
    "JAVASCRIPT:alert(1)",
    " \tjavascript:alert(1)",
    "jav\tascript:alert(1)",
    "jav\nascript:alert(1)",
    "jav\rascript:alert(1)",
    "java\x00script:alert(1)",
    "data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==",
    "DATA:text/html,<script>alert(1)</script>",
    "vbscript:msgbox",
    "VBScript:msgbox",
    "file:///etc/passwd",
    "ftp://files.example.com/doc.pdf", // not in the allow-list — inert text
  ])("refuses %j", (url) => {
    expect(isSafeHref(url)).toBe(false);
  });

  it.each([
    "https://example.com/path?q=1",
    "http://example.com",
    "HTTPS://EXAMPLE.COM",
    "mailto:user@example.com",
    "tel:+79990001122",
    "example.com/relative", // no scheme — resolves against the origin
    "/api/grocy/files/userfiles/xyz",
    "#anchor",
  ])("allows %j", (url) => {
    expect(isSafeHref(url)).toBe(true);
  });

  it("extracts the lowercased scheme", () => {
    expect(hrefScheme("HTTPS://x")).toBe("https:");
    expect(hrefScheme("mailto:a@b")).toBe("mailto:");
    expect(hrefScheme("/no/scheme")).toBeNull();
    expect(hrefScheme("")).toBeNull();
  });
});

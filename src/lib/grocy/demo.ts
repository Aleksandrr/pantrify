/**
 * Client-safe demo constants (iteration #54).
 *
 * This module intentionally has NO "server-only" import: the login screen and
 * the settings connection section are client components and share the demo
 * URL with the server-side connection resolver, so the literal lives in one
 * place.
 */

/** The public Grocy demo instance: answers without an API key. */
export const DEMO_GROCY_URL = "https://demo.grocy.info";

/**
 * DEMO_MODE (iteration #54, request: «демо-режим в .env — true/false — без
 * экрана входа — только демо»): kiosk/exhibition profile.
 *
 * true  -> no login screen at all, the app is pinned to the public demo
 *          instance (cookie sessions and env URL/key are ignored, logins
 *          are refused with 403 demo_mode);
 * false -> normal behavior (login screen / env headless / cookie session).
 *
 * Pure on the raw value so it is unit-testable; accepts the usual
 * true/1/on-ish spellings and is case-insensitive like compose boolean envs.
 */
export function isDemoModeEnv(raw: string | undefined): boolean {
  return /^(true|1|on|yes)$/i.test((raw ?? "").trim());
}

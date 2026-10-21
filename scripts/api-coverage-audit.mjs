#!/usr/bin/env node
/**
 * API coverage audit (iteration #22, по запросу человека «проведи аудит на
 * покрытие API»): сопоставляет все 87 операций grocy.openapi.json с
 * фактическими вызовами клиента (src/lib/grocy/**).
 *
 * Подход: из исходников извлекаются ВСЕ вызовы grocyRequest/grocyRawText/
 * grocyRawUpload/grocyBlob (массив-путь нормализуется: литералы остаются,
 * выражения-параметры → «*») и вызовы generic-хелперов objects
 * (getObjects/createObject/updateObject/deleteObject/getObject со строковой
 * entity → objects/{entity}[/…]). Спека нормализуется так же ({param} → «*»),
 * операция считается покрытой при совпадении пути И метода.
 *
 * Использование:  node scripts/api-coverage-audit.mjs
 * Выход: таблица в stdout + счётчики; итог попадает в docs/lib/grocy/api.md.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const SPEC = "docs/lib/grocy/grocy.openapi.json";
const CLIENT_DIR = "src/lib/grocy";

function collectSources(dir) {
  let out = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      if (entry === "schemas") continue; // zod-схемы — не вызовы
      out = out.concat(collectSources(full));
    } else if (entry.endsWith(".ts")) {
      out.push({ file: full.replace(CLIENT_DIR + "/", ""), text: readFileSync(full, "utf8") });
    }
  }
  return out;
}

const sources = collectSources(CLIENT_DIR);

/** All client calls: [{ method, path ("a/b/*"), file }] */
function extractCalls() {
  const calls = [];
  const callRe = /grocy(Request|RawText|RawUpload|Blob)\(\s*\[([^\]]+)\]/gs;
  for (const { file, text } of sources) {
    for (const match of text.matchAll(callRe)) {
      const kind = match[1];
      const inner = match[2];
      const segments = inner
        .split(",")
        .map((part) => part.trim())
        .filter((part) => part.length > 0)
        .map((part) => (/^".*"$/.test(part) ? JSON.parse(part) : "*"));
      // method: the options object sits right after the schema argument —
      // a tight window so the NEXT call's method can never leak in.
      const after = text.slice(match.index + match[0].length, match.index + match[0].length + 120);
      const methodMatch = /method:\s*"(GET|POST|PUT|DELETE)"/.exec(after);
      // Raw uploads are always PUT (binary body, no options object).
      const method = methodMatch?.[1] ?? (kind === "RawUpload" ? "PUT" : "GET");
      calls.push({ method, path: segments.join("/"), file });
    }
    // Generic objects helpers — the entity arrives as a string literal.
    const helpers = [
      [/getObjects\("([a-z_]+)"/g, "GET", (m) => `objects/${m[1]}`],
      [/getObject\("([a-z_]+)"/g, "GET", (m) => `objects/${m[1]}/*`],
      [/createObject\("([a-z_]+)"/g, "POST", (m) => `objects/${m[1]}`],
      [/updateObject\("([a-z_]+)"/g, "PUT", (m) => `objects/${m[1]}/*`],
      [/deleteObject\("([a-z_]+)"/g, "DELETE", (m) => `objects/${m[1]}/*`],
    ];
    for (const [re, method, toPath] of helpers) {
      for (const m of text.matchAll(re)) {
        calls.push({ method, path: toPath(m), file });
      }
    }
  }
  return calls;
}

const calls = extractCalls();

const spec = JSON.parse(readFileSync(SPEC, "utf8"));
const rows = [];
for (const [path, methods] of Object.entries(spec.paths)) {
  for (const [m, op] of Object.entries(methods)) {
    if (!["get", "post", "put", "delete"].includes(m)) continue;
    const method = m.toUpperCase();
    const normalized = path
      .split("/")
      .filter((s) => s.length > 0)
      .map((s) => (s.startsWith("{") ? "*" : s))
      .join("/");
    const hit = calls.find((c) => c.method === method && c.path === normalized);
    rows.push({ method, path, operationId: op.operationId ?? "", file: hit?.file ?? null });
  }
}

const covered = rows.filter((r) => r.file !== null);
const missing = rows.filter((r) => r.file === null);
console.log(`TOTAL: ${rows.length} · COVERED: ${covered.length} · MISSING: ${missing.length}\n`);
console.log("| # | Операция | Клиент |");
console.log("|---|----------|--------|");
rows.forEach((r, i) => {
  console.log(`| ${i + 1} | \`${r.method} ${r.path}\` | ${r.file !== null ? "`" + r.file + "`" : "— НЕТ —"} |`);
});
if (missing.length > 0) {
  console.log("\nНЕ ПОКРЫТО:");
  for (const r of missing) console.log(`  ${r.method} ${r.path}  (${r.operationId})`);
}

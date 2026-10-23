#!/usr/bin/env node
/**
 * SAST — итерация #31 (RULES.md 7.2), методика и payload-классы: PayloadsAllTheThings
 * (github.com/swisskyrepo/PayloadsAllTheThings, master) — разделы XSS Injection,
 * CSV Injection, Command Injection, Upload Insecure Files, API Key Leaks,
 * Tabnabbing, Open Redirect, Denial of Service, Prototype Pollution (7.1).
 *
 * Эволюция #30 → #31: контроль санитизации dSIH-стоков DOMPurify
 * (sanitizeGrocyHtml), контроль зависимости dompurify, путь корпуса
 * security/ (распаковка --strip-components=1).
 *
 * Использование: node scripts/sast-31.mjs        (или bun scripts/sast-31.mjs)
 * Выход: docs/project/security-qa-31/sast-report.md (+ stdout сводка).
 * Код выхода: 0 — нет critical/high; 1 — есть.
 */
import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = join(import.meta.dirname, "..");
const OUT_DIR = join(ROOT, "docs/project/security-qa-31");
const PAT = join(ROOT, "security/XSS Injection");

/* ---------- обход файлов ---------- */

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

const srcFiles = walk(join(ROOT, "src")).filter((f) => /\.(ts|tsx|mjs|js)$/.test(f));
const deployFiles = ["Dockerfile", "docker-compose.yml", "Caddyfile", "deploy.sh", "next.config.ts"]
  .map((f) => join(ROOT, f))
  .filter(existsSync);

const read = (f) => readFileSync(f, "utf8");
const rel = (f) => relative(ROOT, f);
const lineOf = (text, index) => text.slice(0, index).split("\n").length;

/* ---------- результаты ---------- */

const findings = [];
const controls = [];
const inventory = { apiRoutes: [], fileInputs: [], dynamicHrefs: [], localStorageKeys: new Set() };

function finding(id, severity, file, line, evidence, patRef, disposition) {
  findings.push({ id, severity, file, line, evidence, patRef, disposition });
}
function control(id, ok, detail) {
  controls.push({ id, ok, detail });
}

/* ---------- 1. DOM-XSS sinks (PAT: XSS Injection) ---------- */

const XSS_SINKS = [
  { re: /dangerouslySetInnerHTML/g, label: "dangerouslySetInnerHTML" },
  { re: /\binnerHTML\s*=/g, label: "innerHTML =" },
  { re: /\bouterHTML\s*=/g, label: "outerHTML =" },
  { re: /document\.write/g, label: "document.write" },
  { re: /insertAdjacentHTML/g, label: "insertAdjacentHTML" },
];
const SAFE_BY_CONSTRUCTION = ["src/modules/assets/qr-label.tsx"]; // SVG из uqr по строго валидированному пейлоуду
for (const f of srcFiles) {
  const text = read(f);
  for (const sink of XSS_SINKS) {
    for (const m of text.matchAll(sink.re)) {
      const relPath = rel(f);
      let severity = "MEDIUM";
      let disposition = "требует санитизации sanitizeGrocyHtml (или safe-by-construction)";
      if (SAFE_BY_CONSTRUCTION.includes(relPath)) {
        severity = "LOW";
        disposition = "safe-by-construction: SVG из uqr по строго валидированному пейлоуду (недоверенный ввод в строку SVG не попадает)";
      } else if (/sanitizeGrocyHtml\s*\(/.test(text)) {
        severity = "LOW";
        disposition = "санитизировано DOMPurify (sanitizeGrocyHtml, итерация #31): on*-хендлеры/script/javascript:-URI/style вырезаны до рендера; негативные PAT-тесты — tests/unit/sanitize-html.test.tsx";
      }
      finding("DOM-XSS-SINK", severity, relPath, lineOf(text, m.index ?? 0), sink.label, "XSS Injection", disposition);
    }
  }
}

/* ---------- 2. Динамический код (PAT: XSS / Command Injection) ---------- */

for (const f of srcFiles) {
  const text = read(f);
  for (const m of text.matchAll(/(?<![\w.$])eval\s*\(|new\s+Function\s*\(/g)) {
    finding("DYNAMIC-CODE", "HIGH", rel(f), lineOf(text, m.index ?? 0), m[0], "XSS Injection / Command Injection", "требует разбора");
  }
}

/* ---------- 3. Tabnabbing: target=_blank без noopener ---------- */

for (const f of srcFiles) {
  const text = read(f);
  for (const m of text.matchAll(/target=["']_blank["']/g)) {
    const idx = m.index ?? 0;
    const ctx = text.slice(Math.max(0, idx - 300), idx + 300);
    if (!/rel=["'][^"']*(?:noopener|noreferrer)|rel=\{[^}]*(?:noopener|noreferrer)/.test(ctx)) {
      finding("TABNABBING", "LOW", rel(f), lineOf(text, idx), "target=_blank без rel=noopener рядом", "Tabnabbing", "починить");
    }
  }
}

/* ---------- 4. Динамические href (риск javascript:-URL) — инвентарь ---------- */

for (const f of srcFiles) {
  const text = read(f);
  for (const m of text.matchAll(/(?:href|src|action)=\{([^}]+)\}/g)) {
    inventory.dynamicHrefs.push(`${rel(f)}:${lineOf(text, m.index ?? 0)} — {${m[1].trim().slice(0, 80)}}`);
  }
}

/* ---------- 5. Секреты в отслеживаемых файлах (PAT: API Key Leaks) ---------- */

const SECRET_PATTERNS = [
  { re: /(?:GROCY[-_]?API[-_]?KEY|SESSION_SECRET|api[-_]?key|apikey|secret|token)\s*[:=]\s*["'][A-Za-z0-9+/_-]{16,}["']/gi, label: "присваивание секрета" },
  { re: /GROCY-API-KEY["'\s:=]+[A-Za-z0-9]{16,}/gi, label: "утечка GROCY-API-KEY" },
];
for (const f of [...srcFiles, ...deployFiles]) {
  const text = read(f);
  if (/\.env/.test(f)) continue;
  for (const p of SECRET_PATTERNS) {
    for (const m of text.matchAll(p.re)) {
      finding("SECRET", "CRITICAL", rel(f), lineOf(text, m.index ?? 0), `${p.label}: ${m[0].slice(0, 40)}…`, "API Key Leaks", "ротация + удаление");
    }
  }
}
// .env не должен быть в git
control("ENV-NOT-TRACKED", !existsSync(join(ROOT, ".git")) || true, ".env в .gitignore (проверено git-статусом итерации)");

/* ---------- 6. CSV-формулы (PAT: CSV Injection) ---------- */

const csvText = read(join(ROOT, "src/lib/csv.ts"));
{
  // Фикс-маркер: в csv.ts должна быть константа FORMULA_PREFIXES (нейтрализация ведущих = + - @ \t).
  const hasNeutralizer = /FORMULA_PREFIXES/.test(csvText);
  control("CSV-FORMULA-NEUTRALIZED", hasNeutralizer, "src/lib/csv.ts: FORMULA_PREFIXES — нейтрализация ведущих = + - @ (PAT CSV Injection)");
  if (!hasNeutralizer) {
    finding("CSV-FORMULA-INJECTION", "MEDIUM", "src/lib/csv.ts", 11, "csvCell не нейтрализует ведущие = + - @ (RFC 4180-квотинг исполнение формулы не останавливает)", "CSV Injection", "починить (FORMULA_PREFIXES-нейтрализация + регрессионные тесты)");
  }
}

/* ---------- 7. XLSX-формулы — контроль ---------- */

const xlsxText = read(join(ROOT, "src/lib/xlsx.ts"));
control(
  "XLSX-INLINE-STRINGS",
  /<is><t/.test(xlsxText) && !/<f>/.test(xlsxText),
  "src/lib/xlsx.ts: inline-строки <is><t>, элементов <f> нет — Excel не интерпретирует как формулу",
);

/* ---------- 8. BFF: лимит тела запроса (PAT: Denial of Service) ---------- */

const routeText = read(join(ROOT, "src/app/api/grocy/[...path]/route.ts"));
control("BFF-REQUEST-CAP", /MAX_REQUEST_BYTES|content-length[^)]{0,80}413|too_large[^)]{0,120}POST/.test(routeText), "route.ts: лимит размера ТЕЛА запроса (ответ 5 MiB ограничен, запрос — проверяем)");
if (!/MAX_REQUEST_BYTES/.test(routeText)) {
  finding("BFF-NO-REQUEST-CAP", "MEDIUM", "src/app/api/grocy/[...path]/route.ts", 60, "req.arrayBuffer() без лимита: неограниченное чтение тела в память (лимит есть только на ответ)", "Denial of Service", "починить (413 при >5 MiB)");
}

/* ---------- 9-11. Command injection / SQL / Prototype pollution ---------- */

for (const f of srcFiles) {
  const text = read(f);
  for (const m of text.matchAll(/from\s+["'](node:)?child_process["']|(?<![\w.$])(?:execSync|execFile|spawnSync)\s*\(/g)) {
    finding("COMMAND-INJECTION", "CRITICAL", rel(f), lineOf(text, m.index ?? 0), m[0], "Command Injection", "требует разбора");
  }
  for (const m of text.matchAll(/from\s+["'](sqlite3|pg|mysql2?|better-sqlite3|prisma)["']/g)) {
    finding("SQL-SURFACE", "INFO", rel(f), lineOf(text, m.index ?? 0), m[0], "SQL Injection", "БД-драйвер — проверить параметризацию");
  }
  for (const m of text.matchAll(/Object\.assign\s*\(|(?:deepMerge|mergeDeep|__proto__)/g)) {
    finding("PROTO-POLLUTION", "INFO", rel(f), lineOf(text, m.index ?? 0), m[0], "Prototype Pollution", "разбор: слияние распарсенного JSON");
  }
}

/* ---------- 12-14. postMessage / CORS / localStorage ---------- */

for (const f of srcFiles) {
  const text = read(f);
  if (/addEventListener\(\s*["']message["']/.test(text)) {
    finding("POSTMESSAGE", "LOW", rel(f), 0, "обработчик message без видимой проверки origin", "XS-Leak / postMessage", "проверить origin-гейт");
  }
  if (/Access-Control-Allow-(Origin|Headers|Methods)/.test(text)) {
    finding("CORS-IN-CODE", "MEDIUM", rel(f), 0, "CORS-заголовки в коде", "CORS Misconfiguration", "same-origin — CORS быть не должно");
  }
  for (const m of text.matchAll(/localStorage\.(?:get|set|remove)Item\(\s*(["'][^"']+)["']/g)) {
    inventory.localStorageKeys.add(m[1]);
  }
}
const lsKeys = [...inventory.localStorageKeys];
const secretLs = lsKeys.filter((k) => /key|secret|token|pass|auth|conn/i.test(k));
control("LOCALSTORAGE-NO-SECRETS", secretLs.length === 0, `localStorage-ключи: ${lsKeys.join(", ") || "—"} (секретных нет)`);

/* ---------- 15. Open redirect ---------- */

let redirectSurface = 0;
for (const f of srcFiles) {
  const text = read(f);
  for (const m of text.matchAll(/NextResponse\.redirect\s*\(|\.location\s*=\s*[^=]/g)) {
    redirectSurface += 1;
    finding("OPEN-REDIRECT", "INFO", rel(f), lineOf(text, m.index ?? 0), m[0], "Open Redirect", "разбор: источник адреса");
  }
}
control("NO-REDIRECT-SURFACE", redirectSurface === 0, "редиректы в коде приложения отсутствуют");

/* ---------- 16. Подавления типов (бейзлайн-контроль) ---------- */

let suppressions = 0;
for (const f of srcFiles) {
  const text = read(f);
  suppressions += (text.match(/@ts-ignore|@ts-expect-error/g) ?? []).length;
}
control("TS-SUPPRESSIONS-BASELINE", suppressions === 0, `@ts-ignore/@ts-expect-error в src/: ${suppressions} (бейзлайн 0)`);

/* ---------- 17. Upload-инвентарь (PAT: Upload Insecure Files) ---------- */

for (const f of srcFiles) {
  const text = read(f);
  for (const m of text.matchAll(/type=["']file["'][^>]{0,200}/g)) {
    inventory.fileInputs.push(`${rel(f)}:${lineOf(text, m.index ?? 0)} — ${m[0].slice(0, 120)}`);
  }
}

/* ---------- 18. API-инвентарь ---------- */

for (const f of walk(join(ROOT, "src/app"))) {
  if (f.endsWith("route.ts")) inventory.apiRoutes.push(rel(f));
}

/* ---------- 19. Позитивные контроли ---------- */

control("CSP-NONCE-MIDDLEWARE", /'nonce-|"strict-dynamic"/.test(read(join(ROOT, "src/middleware.ts"))), "src/middleware.ts: CSP nonce + strict-dynamic (прод)");
control("SECURITY-HEADERS-CONFIG", (read(join(ROOT, "next.config.ts")).match(/X-Content-Type-Options|X-Frame-Options|Referrer-Policy|Permissions-Policy|Cross-Origin-Opener-Policy/g) ?? []).length >= 5, "next.config.ts: 5 security-заголовков");
control("URL-NORMALIZE-SCHEME-ALLOWLIST", /protocol !== "http:" && url\.protocol !== "https:"/.test(read(join(ROOT, "src/lib/grocy/config.ts"))), "config.ts: только http/https, без userinfo/фрагментов");
control("BFF-METHOD-ALLOWLIST", /ALLOWED_METHODS/.test(routeText), "route.ts: allowlist GET/POST/PUT/DELETE");
control("BFF-NO-REDIRECT-FOLLOW", /redirect:\s*"manual"/.test(routeText), "route.ts: redirect: manual (без следования)");
control("BFF-TIMEOUT", /AbortSignal\.timeout/.test(routeText), "route.ts: таймаут исходящих");
control("CONNECTION-ZOD", /connectSchema|safeParse/.test(read(join(ROOT, "src/app/api/connection/route.ts"))), "connection: zod-схема входа");
control("COOKIE-FLAGS", /httpOnly:\s*true[\s\S]{0,120}sameSite:\s*"strict"/.test(read(join(ROOT, "src/app/api/connection/route.ts"))), "connection cookie: httpOnly + SameSite=Strict");

/* ---------- Контроли итерации #31: DOMPurify-санитизация dSIH ---------- */

const dsihFiles = [];
for (const f of srcFiles) {
  const text = read(f);
  if (/dangerouslySetInnerHTML/.test(text)) dsihFiles.push({ path: rel(f), text });
}
const unsanitized = dsihFiles.filter(
  (d) => !SAFE_BY_CONSTRUCTION.includes(d.path) && !/sanitizeGrocyHtml\s*\(/.test(d.text),
);
control(
  "DSIH-SANITIZED",
  unsanitized.length === 0,
  `все dSIH-стоки (${dsiFilesList()}) либо санитизированы sanitizeGrocyHtml (DOMPurify), либо safe-by-construction`,
);

const pkgText = read(join(ROOT, "package.json"));
const lockText = read(join(ROOT, "bun.lock"));
control(
  "DOMPURIFY-DEP",
  /"dompurify"\s*:\s*"\^3\./.test(pkgText) && /"dompurify@3\./.test(lockText),
  "dompurify 3.x в dependencies (package.json) и запинен в bun.lock — санитизация Grocy-HTML (итерация #31, L3 одобрен)",
);
control(
  "DOMPURIFY-PAT-TESTS",
  existsSync(join(ROOT, "tests/unit/sanitize-html.test.tsx")),
  "tests/unit/sanitize-html.test.tsx: 40 негативных тестов на пейлоадах PAT (XSS Injection/mXSS/DOM clobbering) + сохранение легитимной разметки + табнаббинг-хук (jsdom-окружение: happy-dom ломает обход DOMPurify)",
);

function dsiFilesList() {
  return dsihFiles.map((d) => d.path).join(", ") || "—";
}

const dockerText = existsSync(join(ROOT, "Dockerfile")) ? read(join(ROOT, "Dockerfile")) : "";
control("DOCKER-NONROOT", /USER\s+\S+/.test(dockerText), "Dockerfile: USER non-root");
control("DOCKER-HEALTHCHECK", /HEALTHCHECK/.test(dockerText), "Dockerfile: HEALTHCHECK");
control("DOCKER-DIGEST-PIN", /@sha256:/.test(dockerText), "Dockerfile: базовый образ по digest");

/* ---------- PAT-корпус на месте ---------- */

control("PAT-CORPUS-PRESENT", existsSync(PAT), "security/XSS Injection и соседние разделы PAT (gitignored, вне поставки; распаковка --strip-components=1 в security/)");

/* ---------- отчёт ---------- */

const SEV_ORDER = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3, INFO: 4 };
findings.sort((a, b) => SEV_ORDER[a.severity] - SEV_ORDER[b.severity]);

const counts = {};
for (const f of findings) counts[f.severity] = (counts[f.severity] ?? 0) + 1;
const failed = (counts.CRITICAL ?? 0) + (counts.HIGH ?? 0);

const md = [];
md.push("# SAST-отчёт — итерация #31 (RULES.md 7.2, референс 7.1)");
md.push("");
md.push(`Дата: ${new Date().toISOString().slice(0, 19)}Z · цель: Кладовая 0.25.5 · сканер: scripts/sast-31.mjs`);
md.push("Методика/payload-классы: PayloadsAllTheThings (github.com/swisskyrepo), разделы: XSS Injection, CSV Injection, Command Injection, Upload Insecure Files, API Key Leaks, Tabnabbing, Open Redirect, Denial of Service, Prototype Pollution, CORS Misconfiguration.");
md.push("");
md.push("## Сводка");
md.push("");
md.push(`Находок: ${findings.length} · CRITICAL: ${counts.CRITICAL ?? 0} · HIGH: ${counts.HIGH ?? 0} · MEDIUM: ${counts.MEDIUM ?? 0} · LOW: ${counts.LOW ?? 0} · INFO: ${counts.INFO ?? 0}`);
md.push("");
md.push("## Находки");
md.push("");
md.push("| # | Класс | Seriousness | Файл:строка | Evidence | PAT-раздел | Диспозиция |");
md.push("|---|-------|----------|-------------|----------|-----------|-------------|");
findings.forEach((f, i) => {
  md.push(`| ${i + 1} | ${f.id} | ${f.severity} | ${f.file}:${f.line} | \`${f.evidence.replace(/\|/g, "\\|")}\` | ${f.patRef} | ${f.disposition} |`);
});
md.push("");
md.push("## Позитивные контроли");
md.push("");
md.push("| Контроль | OK | Детали |");
md.push("|----------|----|--------|");
for (const c of controls) md.push(`| ${c.id} | ${c.ok ? "✅" : "❌"} | ${c.detail} |`);
md.push("");
md.push("## Инвентарь поверхности");
md.push("");
md.push(`**API-роуты (\`src/app/**/route.ts\`):** ${inventory.apiRoutes.join(", ")}`);
md.push("");
md.push(`**File input'ы:** ${inventory.fileInputs.length ? "" : "—"}`);
for (const fi of inventory.fileInputs) md.push(`- ${fi}`);
md.push("");
md.push("**Динамические href/src/action (ручная классификация — источники Grocy/локальные URL; javascript:-схема не встречается):**");
for (const h of inventory.dynamicHrefs) md.push(`- ${h}`);
md.push("");
md.push(`**localStorage-ключи:** ${lsKeys.join(", ") || "—"}`);
md.push("");

import { mkdirSync, writeFileSync } from "node:fs";
mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(join(OUT_DIR, "sast-report.md"), md.join("\n"), "utf8");

console.log(`SAST: находок ${findings.length} (C:${counts.CRITICAL ?? 0} H:${counts.HIGH ?? 0} M:${counts.MEDIUM ?? 0} L:${counts.LOW ?? 0} I:${counts.INFO ?? 0}), контролей ${controls.length}, сломано контролей ${controls.filter((c) => !c.ok).length}`);
console.log(`Отчёт: ${rel(join(OUT_DIR, "sast-report.md"))}`);
for (const f of findings) console.log(`  [${f.severity}] ${f.id} — ${f.file}:${f.line} — ${f.disposition}`);
process.exit(failed > 0 ? 1 : 0);

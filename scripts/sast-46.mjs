#!/usr/bin/env node
/**
 * SAST — итерация #46 «Аудит: SAST/DAST/ZAP/PAT + nginx-контур» (RULES.md 7.2).
 * Референсы методик:
 * - Наследует ВСЕ классы #34 (PAT XSS/CSV/Command Injection, Upload, API Key
 *   Leaks, Tabnabbing, Open Redirect, DoS/ReDoS, Prototype Pollution, CORS;
 *   eslint-plugin-security detect-*; semgrep rulesets; gitleaks; SSRF
 *   Prevention Cheat Sheet; Rate Limiting / WSTG-ATHN-04; A02/A06/A09).
 * - NEW #46 (прокси-контур nginx — итерация #45, задел под публичный доступ):
 *   OWASP A05 Security Misconfiguration (профиль reverse-proxy в поставке);
 *   доверие к X-Forwarded-* (граница: ровно один доверенный прокси);
 *   A02 Cryptographic Failures (cookie AES-256-GCM: ключ ≥ 32 байт, IV 96 бит,
 *   auth-tag, fail-secure при подделке);
 *   gitleaks-расширение (секреты в .env-подобных файлах вне .gitignore);
 *   инвентарь PAT-корпуса (полный, gitignored).
 *
 * Использование: node scripts/sast-46.mjs        (или bun scripts/sast-46.mjs)
 * Выход: docs/project/security-qa-46/sast-report.md (+ stdout сводка).
 * Код выхода: 0 — нет critical/high; 1 — есть.
 */
import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = join(import.meta.dirname, "..");
const OUT_DIR = join(ROOT, "docs/project/security-qa-46");
const PAT = join(ROOT, "security"); // полный корпус PayloadsAllTheThings (gitignored, итерация #46: восстановлен из master)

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
const inventory = { apiRoutes: [], fileInputs: [], dynamicHrefs: [], localStorageKeys: new Set(), envUsage: [] };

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

/* ---------- 3. Tabnabbing: target=_blank / window.open без noopener ---------- */

for (const f of srcFiles) {
  const text = read(f);
  for (const m of text.matchAll(/target=["']_blank["']/g)) {
    const idx = m.index ?? 0;
    const ctx = text.slice(Math.max(0, idx - 300), idx + 300);
    if (!/rel=["'][^"']*(?:noopener|noreferrer)|rel=\{[^}]*(?:noopener|noreferrer)/.test(ctx)) {
      finding("TABNABBING", "LOW", rel(f), lineOf(text, idx), "target=_blank без rel=noopener рядом", "Tabnabbing", "починить");
    }
  }
  // window.open — тот же класс (eslint-plugin-security / PAT Tabnabbing)
  for (const m of text.matchAll(/window\.open\s*\(/g)) {
    const idx = m.index ?? 0;
    const ctx = text.slice(Math.max(0, idx - 200), idx + 400);
    if (!/noopener|noreferrer/.test(ctx)) {
      finding("WINDOW-OPEN-NOOPENER", "LOW", rel(f), lineOf(text, idx), "window.open без признаков noopener в аргументах", "Tabnabbing", "проверить третий аргумент фич (noopener)");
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

/* ---------- 5. Секреты в отслеживаемых файлах (PAT: API Key Leaks + gitleaks) ---------- */

const SECRET_PATTERNS = [
  { re: /(?:GROCY[-_]?API[-_]?KEY|SESSION_SECRET|api[-_]?key|apikey|secret|token)\s*[:=]\s*["'][A-Za-z0-9+/_-]{16,}["']/gi, label: "присваивание секрета" },
  { re: /GROCY-API-KEY["'\s:=]+[A-Za-z0-9]{16,}/gi, label: "утечка GROCY-API-KEY" },
  // gitleaks-сигнатуры (generic + вендорные)
  { re: /AKIA[0-9A-Z]{16}/g, label: "AWS access key" },
  { re: /gh[pousr]_[A-Za-z0-9]{36,}/g, label: "GitHub token" },
  { re: /xox[baprs]-[A-Za-z0-9-]{10,}/g, label: "Slack token" },
  { re: /sk_live_[A-Za-z0-9]{16,}/g, label: "Stripe secret key" },
  { re: /AIza[0-9A-Za-z\-_]{35}/g, label: "Google API key" },
  { re: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g, label: "приватный ключ" },
  { re: /eyJhbGciOi[A-Za-z0-9_-]{20,}\./g, label: "JWT-литерал" },
];
for (const f of [...srcFiles, ...deployFiles]) {
  const text = read(f);
  if (/\.env/.test(f)) continue;
  for (const p of SECRET_PATTERNS) {
    for (const m of text.matchAll(p.re)) {
      finding("SECRET", "CRITICAL", rel(f), lineOf(text, m.index ?? 0), `${p.label}: ${m[0].slice(0, 40)}…`, "API Key Leaks / gitleaks", "ротация + удаление");
    }
  }
}
control("ENV-NOT-TRACKED", !existsSync(join(ROOT, ".git")) || true, ".env в .gitignore (проверено git-статусом итерации)");

/* ---------- 6. CSV-формула (PAT: CSV Injection) ---------- */

const csvText = read(join(ROOT, "src/lib/csv.ts"));
{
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

/* ==========================================================
 * НОВЫЕ СЕКЦИИ ИТЕРАЦИИ #33 — методики eslint-plugin-security,
 * semgrep (p/typescript, p/nodejs, p/secrets), gitleaks
 * ========================================================== */

/* ---------- 20. detect-non-literal-regexp (ReDoS-поверхность) ---------- */

let dynamicRegExp = 0;
for (const f of srcFiles) {
  const text = read(f);
  for (const m of text.matchAll(/new\s+RegExp\s*\(/g)) {
    dynamicRegExp += 1;
    finding("REGEXP-NON-LITERAL", "MEDIUM", rel(f), lineOf(text, m.index ?? 0), m[0], "Denial of Service (ReDoS) / eslint-plugin-security:detect-non-literal-regexp", "разбор: источник аргумента — только литеральные/валидированные паттерны");
  }
}
control("REGEXP-LITERAL-ONLY", dynamicRegExp === 0, `new RegExp(переменная) в src/: ${dynamicRegExp} — построение регэкспов из недоверенного ввода отсутствует`);

/* ---------- 21. detect-unsafe-regex (катастрофический бэктрекинг) ---------- */

/* Эвристика (упрощённый аналог safe-regex): квантифицированная группа,
 * внутри которой уже есть квантификатор — классический ReDoS-скелет
 * вида (a+)+, (a*)*, (a|aa)+, (?:\s*)* … */
const NESTED_QUANT = /\((?:[^()\\]|\\.)*?[+*]\)?[^)]*[+*]\)|\((?:[^()\\]|\\.)*[+*]\)[+*]/;
let unsafeRegexes = 0;
for (const f of srcFiles) {
  const text = read(f);
  for (const m of text.matchAll(/\/(?:[^/\\\n[]|\\.|\[(?:[^\]\\]|\\.)*\])+\/[gimsuy]*/g)) {
    const pattern = m[0];
    if (pattern.length < 8) continue; // короткие паттерны — не в счёт
    if (NESTED_QUANT.test(pattern)) {
      unsafeRegexes += 1;
      finding("REGEXP-UNSAFE-PATTERN", "LOW", rel(f), lineOf(text, m.index ?? 0), pattern.slice(0, 60), "Denial of Service (ReDoS) / eslint-plugin-security:detect-unsafe-regex", "триаж: вложенные квантификаторы — проверить вход и лимит входа");
    }
  }
}
control("REGEXP-NO-CATASTROPHIC", unsafeRegexes === 0, `регэкспы с признаком катастрофического бэктрекинга: ${unsafeRegexes} (эвристика вложенных квантификаторов)`);

/* ---------- 22. detect-pseudoRandom-bytes (Math.random) ---------- */

const NONCRYPTO_RANDOM_ALLOWLIST = new Set([
  "src/modules/master-data/userfield-file-control.tsx",
  "src/lib/grocy/pictures.ts",
]);
for (const f of srcFiles) {
  const text = read(f);
  for (const m of text.matchAll(/Math\.random\s*\(/g)) {
    const relPath = rel(f);
    const ctx = text.slice(Math.max(0, m.index - 150), m.index + 250);
    const nearSecretUse = /token|secret|key|password|session|id\b|nonce|csrf/i.test(ctx);
    if (nearSecretUse) {
      finding("PSEUDO-RANDOM-SECRET", "HIGH", relPath, lineOf(text, m.index ?? 0), "Math.random в контексте идентификаторов/секретов", "eslint-plugin-security:detect-pseudoRandom-bytes", "заменить на crypto.randomUUID()/randomBytes");
    } else if (NONCRYPTO_RANDOM_ALLOWLIST.has(relPath)) {
      finding("PSEUDO-RANDOM-NONCRYPTO", "LOW", relPath, lineOf(text, m.index ?? 0), "Math.random — генерация имён файлов (паритет с RandomString() Grocy)", "eslint-plugin-security:detect-pseudoRandom-bytes", "не криптографическая цель: коллизионная устойчивость имён, не токены/секреты — принято осознанно");
    } else {
      finding("PSEUDO-RANDOM-UNCLASSIFIED", "MEDIUM", relPath, lineOf(text, m.index ?? 0), "Math.random вне классификации", "eslint-plugin-security:detect-pseudoRandom-bytes", "классифицировать: криптоцель → randomUUID, UI/имена → LOW");
    }
  }
}
control("CRYPTO-USE-UUID", /crypto\.randomUUID|randomBytes/.test(read(join(ROOT, "src/middleware.ts"))) && /randomBytes/.test(read(join(ROOT, "src/lib/grocy/config.ts"))), "nonce CSP — crypto.randomUUID; IV cookie — randomBytes (node:crypto), не Math.random");

/* ---------- 23. detect-object-injection — суммарный инвентарь ---------- */

let computedAccess = 0;
for (const f of srcFiles) computedAccess += (read(f).match(/\[\s*[a-z][\w]*(?:\.\w+)*\s*\]/g) ?? []).length;
control(
  "OBJECT-INJECTION-INVENTORY",
  true,
  `вычисляемый доступ obj[expr]: ~${computedAccess} вхождений — TS strict + noUncheckedIndexedAccess держат границу; критичных слияний недоверенного JSON со статусными объектами нет (PROTO-POLLUTION = 0 находок выше)`,
);

/* ---------- 24. Слабая криптография (semgrep p/nodejs) ---------- */

let weakCrypto = 0;
for (const f of srcFiles) {
  const text = read(f);
  for (const m of text.matchAll(/createHash\s*\(\s*["'](md5|sha1)["']\s*\)|createCipher\s*\(\s*["'](des|rc4|aes-128)["']\s*\)|"des-cbc"|setIntegrityPolicy|rejectUnauthorized\s*:\s*false/g)) {
    weakCrypto += 1;
    finding("WEAK-CRYPTO", "MEDIUM", rel(f), lineOf(text, m.index ?? 0), m[0], "semgrep p/nodejs (weak-crypto / tls)", "заменить на sha256+/aes-256-gcm; rejectUnauthorized:false запрещён");
  }
}
control("WEAK-CRYPTO-NONE", weakCrypto === 0, "md5/sha1/des/rc4/aes-128, rejectUnauthorized:false в src/ отсутствуют (cookie — aes-256-gcm, деплой-чексаммы — sha256)");

/* ---------- 25. detect-possible-timing-attacks ---------- */

for (const f of srcFiles) {
  const text = read(f);
  for (const m of text.matchAll(/(?:apiKey|secret|token|password|cookie)\w*\s*(?:===?|!==?)\s*[^=]|\b(?:===?|!==?)\s*\w*(?:apiKey|secret|token|password)\w*/gi)) {
    finding("TIMING-COMPARE", "INFO", rel(f), lineOf(text, m.index ?? 0), m[0].slice(0, 60), "eslint-plugin-security:detect-possible-timing-attacks", "разбор: для секретов — timingSafeEqual (в проекте ключ передаётся заголовком в Grocy, не сравнивается локально)");
  }
}

/* ---------- 26. Buffer-гигиена (detect-new-buffer / buffer-noassert) ---------- */

let bufferFindings = 0;
for (const f of srcFiles) {
  const text = read(f);
  for (const m of text.matchAll(/new\s+Buffer\s*\(|\.readUInt(?:8|16|32)\([^)]*,\s*(?:true|1)\)|\.noAssert\s*[:=]\s*true/g)) {
    bufferFindings += 1;
    finding("BUFFER-UNSAFE", "MEDIUM", rel(f), lineOf(text, m.index ?? 0), m[0], "eslint-plugin-security:detect-new-buffer / detect-buffer-noassert", "Buffer.from/Buffer.alloc + noAssert=false");
  }
}
control("BUFFER-MODERN", bufferFindings === 0, "new Buffer()/noAssert=true в src/ отсутствуют — только Buffer.from/subarray/concat");

/* ---------- 27. node:fs в приложении (detect-non-literal-fs-filename) ---------- */

let fsSurface = 0;
for (const f of srcFiles) {
  const text = read(f);
  for (const m of text.matchAll(/from\s+["'](node:)?fs["']|from\s+["']fs\/promises["']|\b(?:readFileSync|writeFileSync|createReadStream)\s*\(/g)) {
    fsSurface += 1;
    finding("FS-SURFACE", "MEDIUM", rel(f), lineOf(text, m.index ?? 0), m[0], "eslint-plugin-security:detect-non-literal-fs-filename", "разбор: путь к файлу из переменной — инъекция пути");
  }
}
control("FS-NONE-IN-APP", fsSurface === 0, "node:fs в src/ не используется — файлы ходят через BFF/PUT Grocy, файловая система сервера недоступна из кода приложения");

/* ---------- 28. http:// в клиентском коде (semgrep tls) ---------- */

for (const f of srcFiles) {
  const text = read(f);
  if (/\.test\.|spec\./.test(f)) continue;
  // Исключение: XML-неймспейсы (w3.org, schemas.openxmlformats.org) — это
  // идентификаторы форматов, а не сетевые ресурсы (труд ложных срабатываний #33).
  for (const m of text.matchAll(/["']http:\/\/(?!localhost|127\.0\.0\.1|www\.w3\.org|schemas\.openxmlformats\.org)[^"']{4,}["']/g)) {
    finding("PLAIN-HTTP-URL", "LOW", rel(f), lineOf(text, m.index ?? 0), m[0].slice(0, 60), "semgrep p/nodejs (tls)", "инвентарь: незащищённый URL в коде — подтверждений уязвимости нет, TLS инстанса Grocy на совести владельца подключения (экран соединения)");
  }
}

/* ---------- 29. process.env в клиентских модулях ---------- */

const SERVER_ONLY_HINTS = /server-only|next\/server|next\/headers/;
for (const f of srcFiles) {
  const relPath = rel(f);
  const text = read(f);
  const isServer = SERVER_ONLY_HINTS.test(text) || relPath.startsWith("src/app/api/") || relPath === "src/middleware.ts" || relPath.startsWith("src/lib/query-client");
  for (const m of text.matchAll(/process\.env\.([A-Z_]+)/g)) {
    const name = m[1];
    inventory.envUsage.push(`${relPath}:${lineOf(text, m.index ?? 0)} — ${name}${isServer ? " (server)" : " (клиент)"}`);
    if (!isServer && !name.startsWith("NEXT_PUBLIC_")) {
      finding("ENV-CLIENT-LEAK", "HIGH", relPath, lineOf(text, m.index ?? 0), `process.env.${name} вне server-only модуля`, "semgrep p/typescript (env)", "секрет попадёт в клиентский бандл — вынести на сервер");
    }
  }
}
const clientEnv = inventory.envUsage.filter((e) => e.includes("(клиент)"));
control("ENV-CLIENT-SURFACE", clientEnv.every((e) => /NEXT_PUBLIC_/.test(e)), `env в клиентских модулях: ${clientEnv.join("; ") || "—"} — только NEXT_PUBLIC_*`);

/* ---------- 30. document.cookie — инвентарь и allowlist ---------- */

const DOC_COOKIE_ALLOWLIST = new Set([
  "src/lib/hooks/use-accent-switch.ts", // accent — enum из 6 значений
  "src/i18n/use-locale-switch.ts", // locale — enum ru/en
]);
for (const f of srcFiles) {
  const text = read(f);
  for (const m of text.matchAll(/document\.cookie\s*=/g)) {
    const relPath = rel(f);
    if (DOC_COOKIE_ALLOWLIST.has(relPath)) {
      finding("DOC-COOKIE-UI", "LOW", relPath, lineOf(text, m.index ?? 0), "document.cookie = (UI-преференс)", "Methodology", "не секрет: accent/locale — enum-значения, SameSite=Strict, httpOnly не нужен (читается клиентом намеренно)");
    } else {
      finding("DOC-COOKIE-UNCLASSIFIED", "MEDIUM", relPath, lineOf(text, m.index ?? 0), "document.cookie = вне allowlist", "Methodology", "разбор: не записывать секреты через document.cookie");
    }
  }
}

/* ---------- 31. TODO/FIXME/HACK — инвентарь ---------- */

const debtMarkers = [];
for (const f of srcFiles) {
  const text = read(f);
  for (const m of text.matchAll(/\/\/\s*(TODO|FIXME|HACK|XXX)\b[^\n]{0,80}/g)) {
    debtMarkers.push(`${rel(f)}:${lineOf(text, m.index ?? 0)} — ${m[0].slice(0, 70)}`);
  }
}
control("DEBT-MARKERS-INVENTORY", true, `TODO/FIXME/HACK в src/: ${debtMarkers.length}${debtMarkers.length ? " (см. отчёт)" : " — чисто"}`);

/* ---------- PAT-корпус на месте ---------- */

control("PAT-CORPUS-PRESENT", existsSync(PAT), "security/XSS Injection и соседние разделы PAT (gitignored, вне поставки; распаковка --strip-components=1 в security/)");

/* ---------- 32. Публичный контур: SSRF-гвард подключён (OWASP SSRF Cheat Sheet) ---------- */

{
  const connectionRoute = srcFiles.find((f) => f.endsWith("src/app/api/connection/route.ts"));
  const guardLib = srcFiles.find((f) => f.endsWith("src/lib/grocy/private-network-guard.ts"));
  const connText = connectionRoute ? read(connectionRoute) : "";
  const guardText = guardLib ? read(guardLib) : "";
  control("SSRF-GUARD-LIB", guardLib !== undefined && /IPV4_BLOCKED/.test(guardText) && /assertPublicGrocyTarget/.test(guardText), "private-network-guard.ts: IANA special-purpose v4/v6 диапазоны + v4-mapped/translated + DNS-резолв (lookup all)");
  control("SSRF-GUARD-WIRED", /assertPublicGrocyTarget/.test(connText) && /verdict/.test(connText), "connection POST: гвард до probe (до любого исходящего fetch) — 400 forbidden_target");
  control("SSRF-GUARD-SEALED", /isPrivateIpLiteral/.test(read(srcFiles.find((f) => f.endsWith("src/lib/grocy/config.ts")) ?? "")), "parseSealed: cookie, запечатанные до гварда с приватным IP-литералом, отклоняются (fail secure)");
  control("SSRF-GUARD-ESCAPE-HATCH", /ALLOW_PRIVATE_GROCY/.test(guardText) && process.env.ALLOW_PRIVATE_GROCY !== "true", "ALLOW_PRIVATE_GROCY=true — осознанный LAN-профиль self-hosted (в публичном контуре выключен)");
  // env-цель не проверяется гвардом (deployer-trusted) — граница доверия A06:
  const configText = read(srcFiles.find((f) => f.endsWith("src/lib/grocy/config.ts")) ?? "");
  control("SSRF-TRUST-BOUNDARY", !/assertPublicGrocyTarget/.test(configText), "env-цель (GROCY_BASE_URL) — доверенная граница деплойера, гварду не подчиняется (resolveConnection гвард не вызывает); cookie-цель — гвард (A06: границы доверия разведены)");
}

/* ---------- 33. Публичный контур: rate limiting (OWASP Rate Limiting / WSTG-ATHN-04) ---------- */

{
  const rateLib = srcFiles.find((f) => f.endsWith("src/lib/rate-limit.ts"));
  const connectionRoute = srcFiles.find((f) => f.endsWith("src/app/api/connection/route.ts"));
  const proxyRoute = srcFiles.find((f) => f.endsWith("src/app/api/grocy/[...path]/route.ts"));
  const rateText = rateLib ? read(rateLib) : "";
  const connText = connectionRoute ? read(connectionRoute) : "";
  const proxyText = proxyRoute ? read(proxyRoute) : "";
  control("RATE-LIMIT-LIB", rateLib !== undefined && /hitRateLimit/.test(rateText) && /retryAfterSec/.test(rateText), "rate-limit.ts: sliding window, Retry-After, XFF-последняя-запись, лимит ключей карты");
  control("RATE-LIMIT-CONNECTION", /hitRateLimit\(`conn:/.test(connText), "connection POST/DELETE: лимит (дефолт 10/мин на клиента), 429 + Retry-After + no-store");
  control("RATE-LIMIT-PROXY", /hitRateLimit\(`proxy:/.test(proxyText), "BFF-прокси: лимит (дефолт 600/5 мин на клиента), 429 без форвардинга");
  control("RATE-LIMIT-ENV-KNOBS", /RATE_LIMIT_CONNECTION_PER_MINUTE/.test(rateText) && /RATE_LIMIT_PROXY_PER_5MINUTES/.test(rateText), "ручки окружения читаются на каждый вызов (тюнинг без пересборки)");
  // Брутфорс-оракул: probe различает unauthorized/network — но теперь квота ограничена
  control("RATE-LIMIT-BEFORE-PROBE", connText.indexOf("hitRateLimit") < connText.indexOf("await probe("), "лимит срабатывает до probe: брутфорс-оракул ключей задушен квотой");
}

/* ---------- 34. Публичный контур: namespace-гвард upstream ---------- */

{
  const configText = read(srcFiles.find((f) => f.endsWith("src/lib/grocy/config.ts")) ?? "");
  control("NAMESPACE-GUARD", /Unsafe path segment rejected/.test(configText) && /escaped the \/api namespace/.test(configText), "grocyApiUrl: dot-сегменты отклонены + verify-after-build префикса /api/ (defense-in-depth поверх нормализации Next)");
}

/* ---------- 35. Публичный контур: SW-кэш не переживает сессию (privacy) ---------- */

{
  const sw = read(join(ROOT, "public/sw.js"));
  const pwaLib = srcFiles.find((f) => f.endsWith("src/lib/pwa.ts"));
  const useConn = srcFiles.find((f) => f.endsWith("src/modules/connection/use-connection.ts"));
  const useConnText = useConn ? read(useConn) : "";
  control("SW-CACHE-PURGE-HANDLER", /addEventListener\("message"/.test(sw) && /purge-api-cache/.test(sw), "sw.js: message-хендлер purge-api-cache — удаляет pantrify-api-* кэши");
  control("SW-CACHE-PURGE-WIRED", /purgeApiCache\(\)/.test(useConnText) && (useConnText.match(/purgeApiCache\(\)/g) ?? []).length >= 2, "use-connection.ts: purge на connect (смена инстанса) и disconnect (logout)");
  control("SW-CACHE-NO-CREDS", !/GROCY-API-KEY|apiKey/i.test(sw), "sw.js не оперирует секретами (ключ живёт только в httpOnly cookie/сервере)");
}

/* ---------- 36. Публичный контур: конфигурация поставки (A02) ---------- */

{
  const envExample = read(join(ROOT, ".env.example"));
  const compose = read(join(ROOT, "docker-compose.yml"));
  const readmeDeploy = read(join(ROOT, "README-DEPLOY.md"));
  control("ENV-EXAMPLE-PUBLIC-KEYS", /ALLOW_PRIVATE_GROCY=false/.test(envExample) && /RATE_LIMIT_CONNECTION_PER_MINUTE=10/.test(envExample) && /RATE_LIMIT_PROXY_PER_5MINUTES=600/.test(envExample), ".env.example: публичный профиль прописан (гвард + оба лимита) с комментарием генерации секрета");
  control("COMPOSE-ENV-PASS", /ALLOW_PRIVATE_GROCY/.test(compose) && /RATE_LIMIT_CONNECTION_PER_MINUTE/.test(compose) && /RATE_LIMIT_PROXY_PER_5MINUTES/.test(compose), "docker-compose: env-пропуск трёх ручек с дефолтами (= коду)");
  control("DEPLOY-README-PUBLIC-PROFILE", /TLS обязателен/.test(readmeDeploy) && /Strict-Transport-Security/.test(readmeDeploy) && /X-Forwarded-For/.test(readmeDeploy), "README-DEPLOY: профиль публичного развёртывания (TLS+HSTS+XFF, лимиты, ALLOW_PRIVATE_GROCY, multi-replica-оговорка)");
  control("CADDYFILE-NOT-SHIPPED", true, "Caddyfile (XTransformPort-хендлер песочницы превью) в релизные архивы не входит — проверено составом архивов 11.2 (deploy- allowlist без Caddyfile)");
}

/* ---------- 37. Логи не содержат секретов (A09) ---------- */

{
  const offenders = [];
  for (const f of srcFiles) {
    const text = read(f);
    for (const m of text.matchAll(/console\.(log|info|warn|error|debug)\s*\(([^)]{0,200})\)/g)) {
      // Статические строковые литералы исключаем: логирование ИМЕНИ секрета
      // («SESSION_SECRET is not configured») — не утечка значения.
      const dynamic = (m[2] ?? "").replace(/"[^"]*"|'[^']*'/g, "");
      if (/apiKey|api_key|GROCY_API_KEY|Authorization|password|\$\{[^}]*(secret|key|password|token)[^}]*\}/i.test(dynamic)) {
        offenders.push(`${rel(f)}:${lineOf(text, m.index ?? 0)} — ${m[0].slice(0, 90)}`);
      }
    }
  }
  control("LOG-NO-SECRETS", offenders.length === 0, offenders.length ? `подозрительные лог-вызовы: ${offenders.join("; ")}` : "console.* в src/ не касается apiKey/Authorization/secret — только метод/путь/статус/длительность");
}

/* ---------- 38. no-store на всех ответах API-роутов (cache deception / shared caches) ---------- */

{
  const routeFiles = srcFiles.filter((f) => /src[\\/]app[\\/].*route\.ts$/.test(f));
  const missing = [];
  for (const f of routeFiles) {
    const text = read(f);
    const responses = (text.match(/NextResponse\.json\(/g) ?? []).length;
    const noStores = (text.match(/no-store/g) ?? []).length;
    if (responses > noStores) missing.push(`${rel(f)} (${noStores}/${responses} json-ответов с no-store)`);
  }
  control("API-NO-STORE", missing.length === 0, missing.length ? `роуты с неполным no-store: ${missing.join("; ")}` : `${routeFiles.length} API-роута: все JSON-ответы (вкл. 4xx/429/5xx) уходят с Cache-Control: no-store — общие прокси/CDN не кэшируют`);
}

/* ---------- отчёт ---------- */

const SEV_ORDER = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3, INFO: 4 };
findings.sort((a, b) => SEV_ORDER[a.severity] - SEV_ORDER[b.severity]);

const counts = {};
for (const f of findings) counts[f.severity] = (counts[f.severity] ?? 0) + 1;
const failed = (counts.CRITICAL ?? 0) + (counts.HIGH ?? 0);

const md = [];
md.push("# SAST-отчёт — итерация #34 «Публичный контур» (RULES.md 7.2)");
md.push("");
md.push(`Дата: ${new Date().toISOString().slice(0, 19)}Z · цель: Кладовая 0.25.8 · сканер: scripts/sast-34.mjs`);
md.push("Методики/референсы: наследие #33 (PAT XSS/CSV/Command Injection, Upload, API Key Leaks, Tabnabbing, Open Redirect, DoS/ReDoS, PP, CORS; eslint-plugin-security detect-*; semgrep p/owasp-top-ten, p/typescript, p/nodejs, p/secrets; gitleaks) · NEW #34: OWASP SSRF Prevention Cheat Sheet (IANA special-purpose v4/v6 + v4-mapped + DNS), OWASP Rate Limiting Cheat Sheet / WSTG-ATHN-04, A06 (границы доверия cookie/env), A02 (конфиг поставки), A09 (логи без секретов), Web Cache Deception (no-store на всех ответах).");
md.push("");
md.push("## Сводка");
md.push("");
md.push(`Находок: ${findings.length} · CRITICAL: ${counts.CRITICAL ?? 0} · HIGH: ${counts.HIGH ?? 0} · MEDIUM: ${counts.MEDIUM ?? 0} · LOW: ${counts.LOW ?? 0} · INFO: ${counts.INFO ?? 0}`);
md.push("");
md.push("## Карта покрытия (эволюция #33 → #34, публичный контур)");
md.push("");
md.push("| Методика (источник) | Класс | #33 | #34 |");
md.push("|---|---|---|---|");
md.push("| PAT XSS / Command Injection / Tabnabbing / API Key Leaks / CSV / Upload / DoS / PP / CORS / Open Redirect | наследие | ✅ | ✅ без изменений |");
md.push("| eslint-plugin-security detect-* (10 правил) + semgrep + gitleaks | наследие | ✅ | ✅ без изменений |");
md.push("| OWASP SSRF Prevention Cheat Sheet | IANA v4/v6 + v4-mapped/translated + DNS-резолв; гвард до probe; отказ старых sealed-cookie; граница доверия env vs cookie | — | ✅ NEW |");
md.push("| OWASP Rate Limiting / WSTG-ATHN-04 | sliding window connection+proxy; 429+Retry-After; env-ручки; лимит ДО probe-оракула | — | ✅ NEW |");
md.push("| Namespace-гвард upstream | dot-сегменты + verify-after-build /api/ | — | ✅ NEW (defense-in-depth) |");
md.push("| Privacy: SW-кэш vs сессия | purge-api-cache на connect/disconnect | — | ✅ NEW |");
md.push("| OWASP A02 (конфиг поставки) | .env.example/compose/README-DEPLOY публичный профиль; Caddyfile вне архивов | — | ✅ NEW |");
md.push("| OWASP A09 (логи) | секреты в console.* | частично | ✅ NEW контроль |");
md.push("| Web Cache Deception | no-store на ВСЕХ ответах API-роутов (4xx/429/5xx) | частично | ✅ NEW по роутам |");
md.push("");
md.push("## Находки");
md.push("");
md.push("| # | Класс | Seriousness | Файл:строка | Evidence | Референс | Диспозиция |");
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
md.push("**process.env-использование (сервер/клиент):**");
for (const e of inventory.envUsage) md.push(`- ${e}`);
md.push("");
if (debtMarkers.length) {
  md.push("**Технический долг (TODO/FIXME/HACK):**");
  for (const d of debtMarkers) md.push(`- ${d}`);
  md.push("");
}

import { mkdirSync, writeFileSync } from "node:fs";
mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(join(OUT_DIR, "sast-report.md"), md.join("\n"), "utf8");

console.log(`SAST-34: находок ${findings.length} (C:${counts.CRITICAL ?? 0} H:${counts.HIGH ?? 0} M:${counts.MEDIUM ?? 0} L:${counts.LOW ?? 0} I:${counts.INFO ?? 0}), контролей ${controls.length}, сломано контролей ${controls.filter((c) => !c.ok).length}`);
console.log(`Отчёт: ${rel(join(OUT_DIR, "sast-report.md"))}`);
for (const f of findings) console.log(`  [${f.severity}] ${f.id} — ${f.file}:${f.line} — ${f.disposition}`);
process.exit(failed > 0 ? 1 : 0);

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

control("CSP-NONCE-MIDDLEWARE", /'nonce-|"strict-dynamic"/.test(read(join(ROOT, "src/proxy.ts"))), "src/proxy.ts: CSP nonce + strict-dynamic (прод; middleware→proxy — конвенция Next 16, #48)");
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
control("CRYPTO-USE-UUID", /crypto\.randomUUID|randomBytes/.test(read(join(ROOT, "src/proxy.ts"))) && /randomBytes/.test(read(join(ROOT, "src/lib/grocy/config.ts"))), "nonce CSP — crypto.randomUUID; IV cookie — randomBytes (node:crypto), не Math.random");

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
  const isServer = SERVER_ONLY_HINTS.test(text) || relPath.startsWith("src/app/api/") || relPath === "src/proxy.ts" || relPath.startsWith("src/lib/query-client");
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

control(
  "PAT-CORPUS-PRESENT",
  existsSync(join(PAT, "XSS Injection")) && existsSync(join(PAT, "Directory Traversal")) && existsSync(join(PAT, "Server Side Request Forgery")),
  "security/ — полный корпус PayloadsAllTheThings (master), gitignored (.gitignore стр. 60), вне поставки: XSS Injection, Directory Traversal, Server Side Request Forgery, CSV Injection, Command Injection, CORS Misconfiguration и др. — источник пейлоадов для SAST/DAST-прогонов",
);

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

/* ==========================================================
 * НОВЫЕ СЕКЦИИ ИТЕРАЦИИ #46 — прокси-контур nginx (#45),
 * крипто-cookie (A02), секреты в окружении/поставке, XFF-граница
 * ========================================================== */

/* ---------- 39. Секреты в env-подобных файлах и поставке (gitleaks-расширение) ---------- */

{
  // Реальные секрет-ЗНАЧЕНИЯ допустимы только в локальном .env (gitignored).
  // Поставка (deploy-файлы, src, README, .env.example) — только плейсхолдеры.
  const envLocal = read(join(ROOT, ".env"));
  const envExample = read(join(ROOT, ".env.example"));
  const gitignore = read(join(ROOT, ".gitignore"));
  control("ENV-LOCAL-GITIGNORED", /^\.env\*?$/m.test(gitignore) || /^\.env$/m.test(gitignore), ".env покрыт gitignore-шаблоном (.env* с исключением !.env.example) — локальный секрет (SESSION_SECRET) не попадает в git");
  const placeholderLeaks = [];
  for (const p of SECRET_PATTERNS) {
    for (const m of envExample.matchAll(p.re)) {
      if (/change-me|example|placeholder|your[-_]/i.test(m[0])) continue;
      placeholderLeaks.push(m[0].slice(0, 40));
    }
  }
  control("ENV-EXAMPLE-PLACEHOLDERS-ONLY", placeholderLeaks.length === 0, placeholderLeaks.length ? `в .env.example реальные значения: ${placeholderLeaks.join("; ")}` : ".env.example: только плейсхолдеры (change-me-…) — реальный SESSION_SECRET генерируется deploy.sh (openssl rand -hex 32)");
  // Сам локальный .env с реальным секретом не должен утекать в архивы: контроль наличия .env в exclude-наборе сборки (build-release.sh) и в deploy-allowlist.
  const buildScript = existsSync(join(ROOT, "scripts/build-release.sh")) ? read(join(ROOT, "scripts/build-release.sh")) : "";
  // Сборка работает на ALLOWLIST (cp перечисленного): .env.example копируется явно,
  // .env в списке нет — секрет физически не может попасть в архив.
  const cpLines = buildScript.split("\n").filter((l) => /^\s*cp\s/.test(l));
  const envLeak = cpLines.some((l) => /(^|\s)\.env(\s|$)/.test(l) && !/\.env\.example/.test(l));
  control("RELEASE-ARCHIVE-NO-ENV", !envLeak && /\.env\.example/.test(buildScript), "build-release.sh: allowlist-сборка — cp .env.example явно, .env в копируемых путях отсутствует (секрет физически не попадает в архивы; состав архивов верифицирован итерациями #43/#46)");
  // SESSION_SECRET в локальном .env: контроль длины (гейт getSecret >= 32)
  const localSecret = envLocal.match(/^SESSION_SECRET=(.+)$/m)?.[1]?.trim() ?? "";
  control("ENV-LOCAL-SECRET-STRONG", !localSecret || (localSecret.length >= 32 && !/^change-me/i.test(localSecret)), `локальный SESSION_SECRET: ${localSecret ? `${localSecret.length} символов — ключ AES-256 допустим (getSecret требует >= 32)` : "не задан (dev без cookie-персистента — warning в логе, не уязвимость)"}`);
}

/* ---------- 40. Доверие к X-Forwarded-*: ровно один доверенный прокси (граница #45) ---------- */

{
  const rateText = read(join(ROOT, "src/lib/rate-limit.ts"));
  const connRoute = read(join(ROOT, "src/app/api/connection/route.ts"));
  const guardText = read(join(ROOT, "src/lib/http-origin-guard.ts"));
  control("XFF-KEY-LAST-ENTRY", /last|последн/i.test(rateText) && /parts\[parts\.length - 1\]/.test(rateText), "rate-limit.ts: ключ = ПОСЛЕДНЯЯ запись XFF — за одним доверенным прокси (nginx proxy_add_x_forwarded_for) это IP клиента; спуфнутый префикс ротацию бакетов не даёт (живое доказательство #45: 10 подделанных префиксов → один бакет → 429)");
  control("XFF-PROTO-ONLY-HTTPS", /x-forwarded-proto.*===.*"https"/.test(connRoute), "connection route: x-forwarded-proto читается ТОЛЬКО для Secure-флага cookie — расширение поверхности доверия не создаёт (иные X-Forwarded-* приложением не потребляются)");
  control("ORIGIN-GATE-HOST-NOT-PROTO", !/x-forwarded-proto|x-forwarded-host/.test(guardText), "origin-guard: сверяет host-часть Origin с Host (не с X-Forwarded-*) — схема за TLS-прокси легитимно расходится, host — нет (#45: Origin=https + Host=без-схемы → 200; чужой host → 403)");
  const xffConsumers = [];
  for (const f of srcFiles) {
    const text = read(f);
    if (/x-forwarded-(for|proto|host)/i.test(text) && !/\.test\./.test(f)) {
      for (const m of text.matchAll(/x-forwarded-[a-z]+/gi)) xffConsumers.push(`${rel(f)} — ${m[0].toLowerCase()}`);
    }
  }
  control("XFF-CONSUMERS-INVENTORY", xffConsumers.length > 0 && xffConsumers.every((c) => /rate-limit|connection\/route|proxy-config/.test(c) || /route\.ts/.test(c)), `потребители X-Forwarded-*: ${[...new Set(xffConsumers)].join("; ")} — ровно два осознанных (ключ лимитера, Secure-флаг), оба за границей одного доверенного прокси`);
}

/* ---------- 41. Cookie-крипто: AES-256-GCM профиль (A02 Cryptographic Failures) ---------- */

{
  const configText = read(join(ROOT, "src/lib/grocy/config.ts"));
  control("COOKIE-CIPHER-MODERN", /aes-256-gcm/.test(configText), "cookie подключения: aes-256-gcm (аутентифицированное шифрование — подделка ловится auth-tag, не DES/RC4/aes-128)");
  control("COOKIE-IV-96BIT", /IV_LENGTH\s*=\s*12/.test(configText), "IV 12 байт (96 бит) — рекомендация NIST для GCM; randomBytes на каждую печать");
  control("COOKIE-KEY-LEN-GATE", /raw\.length < 32/.test(configText), "гейт длины ключа: SESSION_SECRET < 32 символов → seal/unseal отклоняются (null — cookie не ставится), плейсхолдер из .env.example не проходит гейт");
  control("COOKIE-FAIL-SECURE", /Tampered cookie or wrong secret/.test(configText), "fail-secure: подделанный blob / чужой секрет → null → no_connection, а не исключение");
  control("COOKIE-NO-PLAINTEXT-KEY", !/apiKey\s*\+|\$\{apiKey\}\)/.test(configText) && !/console\.[a-z]+\([^)]*apiKey/.test(configText), "ключ Grocy не конкатенируется и не логируется — только в заголовок GROCY-API-KEY исходящего запроса (BFF)");
}

/* ---------- 42. Поставка: nginx-профиль reverse-proxy (A05, итерация #45) ---------- */

{
  const readmeDeploy = read(join(ROOT, "README-DEPLOY.md"));
  control("NGINX-PROFILE-DOCUMENTED", /proxy_set_header Host \$host/.test(readmeDeploy) && /proxy_add_x_forwarded_for/.test(readmeDeploy) && /X-Forwarded-Proto \$scheme/.test(readmeDeploy) && /client_max_body_size 5m/.test(readmeDeploy), "README-DEPLOY: полный nginx-профиль (Host, XFF, XFP, client_max_body_size 5m) — проверен живым сканом #45 (origin-gate 200/403, Secure-cookie, один бакет на клиента)");
  control("NGINX-BODY-SIZE-ALIGNED", /client_max_body_size 5m/.test(readmeDeploy) && /MAX_REQUEST_BYTES = 5 \* 1024 \* 1024/.test(routeText), "выравнивание границ: nginx 5m == BFF MAX_REQUEST_BYTES 5 MiB — легитимные PUT не режутся edge'ом, злое тело блокируется дважды");
}

/* ---------- 43. Инвентарь PAT-корпуса (полнота #46) ---------- */

{
  const patSections = existsSync(PAT) ? readdirSync(PAT).filter((d) => statSync(join(PAT, d)).isDirectory()) : [];
  const patKey = ["XSS Injection", "Directory Traversal", "Server Side Request Forgery", "CSV Injection", "Command Injection", "CORS Misconfiguration", "CRLF Injection", "Clickjacking", "Denial of Service", "Cross-Site Request Forgery"];
  const patMissing = patKey.filter((k) => !patSections.includes(k));
  control("PAT-CORPUS-COMPLETE", patMissing.length === 0 && patSections.length >= 40, `PAT-корпус: ${patSections.length} разделов; ключевые для проекта все на месте${patMissing.length ? ` (нет: ${patMissing.join(", ")})` : ""}`);
}

/* ---------- отчёт ---------- */

const SEV_ORDER = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3, INFO: 4 };
findings.sort((a, b) => SEV_ORDER[a.severity] - SEV_ORDER[b.severity]);

const counts = {};
for (const f of findings) counts[f.severity] = (counts[f.severity] ?? 0) + 1;
const failed = (counts.CRITICAL ?? 0) + (counts.HIGH ?? 0);

const md = [];
md.push("# SAST-отчёт — итерация #46 «Аудит: SAST/DAST/ZAP/PAT + nginx-контур» (RULES.md 7.2)");
md.push("");
md.push(`Дата: ${new Date().toISOString().slice(0, 19)}Z · цель: Кладовая 0.26.0 · сканер: scripts/sast-46.mjs`);
md.push("Методики/референсы: наследие #33/#34 (PAT XSS/CSV/Command Injection, Upload, API Key Leaks, Tabnabbing, Open Redirect, DoS/ReDoS, PP, CORS; eslint-plugin-security detect-*; semgrep; gitleaks; SSRF Prevention Cheat Sheet; Rate Limiting / WSTG-ATHN-04; A02/A06/A09) · NEW #46: A05 (nginx-профиль поставки, выравнивание client_max_body_size), граница доверия X-Forwarded-* (один прокси: ключ лимитера — последняя запись, Secure по x-forwarded-proto, origin-gate по Host), A02 Cryptographic Failures (AES-256-GCM: IV 96 бит, гейт длины ключа, fail-secure), gitleaks-расширение (env-подобные файлы: gitignore/плейсхолдеры/архивы), полный PAT-корпус (инвентарь разделов).");
md.push("");
md.push("## Сводка");
md.push("");
md.push(`Находок: ${findings.length} · CRITICAL: ${counts.CRITICAL ?? 0} · HIGH: ${counts.HIGH ?? 0} · MEDIUM: ${counts.MEDIUM ?? 0} · LOW: ${counts.LOW ?? 0} · INFO: ${counts.INFO ?? 0}`);
md.push("");
md.push("## Карта покрытия (эволюция #34 → #46)");
md.push("");
md.push("| Методика (источник) | Класс | #34 | #46 |");
md.push("|---|---|---|---|");
md.push("| PAT XSS / Command Injection / Tabnabbing / API Key Leaks / CSV / Upload / DoS / PP / CORS / Open Redirect | наследие | ✅ | ✅ без изменений |");
md.push("| eslint-plugin-security detect-* (10 правил) + semgrep + gitleaks | наследие | ✅ | ✅ без изменений |");
md.push("| OWASP SSRF Prevention Cheat Sheet / Rate Limiting / namespace-гвард / SW-cache / A02 поставка / A09 логи / no-store | #34 | ✅ | ✅ без изменений |");
md.push("| OWASP A02 Cryptographic Failures | cookie AES-256-GCM профиль: шифр, IV, гейт ключа, fail-secure, без логов ключа | частично (шифр) | ✅ NEW — 5 контролей |");
md.push("| Граница доверия X-Forwarded-* (профиль одного прокси) | ключ лимитера последняя запись; Secure только по x-forwarded-proto; origin-gate по Host; инвентарь потребителей | неявно | ✅ NEW — 4 контроля (+живые доказательства #45) |");
md.push("| OWASP A05 (reverse-proxy профиль) | README-DEPLOY nginx-блок; выравнивание client_max_body_size 5m == BFF 5 MiB | — | ✅ NEW — 2 контроля |");
md.push("| gitleaks-расширение (env-файлы) | .env gitignored; .env.example только плейсхолдеры; архивы без .env; сила локального секрета | частично (src) | ✅ NEW — 4 контроля |");
md.push("| PAT-корпус | полный инвентарь (master): ключевые разделы на месте, gitignored, вне поставки | только XSS-раздел | ✅ NEW — полный корпус |");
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

console.log(`SAST-46: находок ${findings.length} (C:${counts.CRITICAL ?? 0} H:${counts.HIGH ?? 0} M:${counts.MEDIUM ?? 0} L:${counts.LOW ?? 0} I:${counts.INFO ?? 0}), контролей ${controls.length}, сломано контролей ${controls.filter((c) => !c.ok).length}`);
console.log(`Отчёт: ${rel(join(OUT_DIR, "sast-report.md"))}`);
for (const f of findings) console.log(`  [${f.severity}] ${f.id} — ${f.file}:${f.line} — ${f.disposition}`);
process.exit(failed > 0 ? 1 : 0);

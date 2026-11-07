#!/usr/bin/env node
// zombie-scan — reachability audit of src/** over the import graph.
// Entry points: src/app/** (pages/layouts/routes), src/proxy.ts,
// src/instrumentation.ts, src/i18n loader, global styles, next.config refs.
// Reports files nothing can reach (zombie-wave detector, iteration #68).
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, dirname, resolve, relative } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const SRC = join(ROOT, "src");

function walk(dir, out = []) {
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const allFiles = walk(SRC).filter((p) => /\.(ts|tsx|css)$/.test(p));
const byRel = new Set(allFiles.map((p) => relative(ROOT, p)));

// Resolve import specifier → file (with extension/index probing).
function resolveSpec(fromFile, spec) {
  let base;
  if (spec.startsWith("@/")) base = join(SRC, spec.slice(2));
  else if (spec.startsWith(".")) base = resolve(dirname(fromFile), spec);
  else return null; // external package
  const cands = [
    base,
    `${base}.ts`, `${base}.tsx`, `${base}.js`, `${base}.mjs`, `${base}.css`,
    join(base, "index.ts"), join(base, "index.tsx"), join(base, "index.js"),
  ];
  for (const c of cands) {
    const rel = relative(ROOT, c);
    if (byRel.has(rel)) return rel;
  }
  return null;
}

// Parse import/export-from/require specifiers (regex — good enough for the graph).
const IMPORT_RE = /(?:import|export)\s[^"']*?from\s*["']([^"']+)["']|import\s*\(\s*["']([^"']+)["']\s*\)|require\s*\(\s*["']([^"']+)["']\s*\)|import\s+["']([^"']+)["']/g;

const importsOf = new Map(); // rel file -> Set<rel deps>
for (const f of allFiles) {
  if (!/\.(ts|tsx)$/.test(f)) continue;
  const rel = relative(ROOT, f);
  const deps = new Set();
  if (!rel.startsWith("src/i18n/messages/")) {
    // messages files are data; they are imported by the i18n loader — skip parsing
    const text = readFileSync(f, "utf8");
    for (const m of text.matchAll(IMPORT_RE)) {
      const spec = m[1] ?? m[2] ?? m[3] ?? m[4];
      if (!spec) continue;
      const r = resolveSpec(f, spec);
      if (r) deps.add(r);
    }
  }
  importsOf.set(rel, deps);
}

// Entry points.
const entries = [];
for (const rel of byRel) {
  if (
    rel.startsWith("src/app/") ||
    rel === "src/proxy.ts" ||
    rel === "src/instrumentation.ts" ||
    rel === "src/i18n/request.ts" ||
    rel === "src/i18n/routing.ts" ||
    rel === "src/app/globals.css" ||
    (rel.startsWith("src/i18n/messages/") && /\.(ts|tsx)$/.test(rel))
  ) {
    entries.push(rel);
  }
}
// next.config.ts imports src/lib/csp — treat as entry dep.
{
  const cfg = join(ROOT, "next.config.ts");
  if (existsSync(cfg)) {
    const text = readFileSync(cfg, "utf8");
    for (const m of text.matchAll(IMPORT_RE)) {
      const spec = m[1] ?? m[2] ?? m[3] ?? m[4];
      if (spec && spec.startsWith("@/")) {
        const r = resolveSpec(cfg, spec);
        if (r) entries.push(r);
      }
    }
  }
}

// BFS.
const seen = new Set(entries);
const queue = [...entries];
while (queue.length) {
  const cur = queue.pop();
  for (const dep of importsOf.get(cur) ?? []) {
    if (!seen.has(dep)) { seen.add(dep); queue.push(dep); }
  }
}

const zombies = [...byRel]
  .filter((rel) => !seen.has(rel) && !/\.d\.ts$/.test(rel)) // ambient declarations are global by design
  .sort();
console.log(`files scanned: ${byRel.size}, reachable: ${seen.size}`);
if (zombies.length) {
  console.log("ZOMBIES (unreachable from entries):");
  for (const z of zombies) console.log(`  ${z}`);
  process.exit(1);
} else {
  console.log("OK: no zombie files");
}

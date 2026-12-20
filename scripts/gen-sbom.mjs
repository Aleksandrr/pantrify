#!/usr/bin/env node
/**
 * gen-sbom.mjs — CycloneDX SBOM from the resolved dependency tree.
 * Usage: node scripts/gen-sbom.mjs [out=download/kladovaya-sbom.json]
 * Source of truth: package.json (direct deps) + package-lock.json (resolved tree).
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { relative } from "node:path";

const root = relative(process.cwd(), import.meta.dirname || ".");
const pkg = JSON.parse(readFileSync("package.json", "utf8"));
let lock = null;
try {
  lock = JSON.parse(readFileSync("package-lock.json", "utf8"));
} catch {
  console.error("[sbom] package-lock.json not found — run `npm i --package-lock-only` first");
  process.exit(1);
}

const out = process.argv[2] ?? "download/kladovaya-sbom.json";

/** Collect the resolved dependency set from the lock file. */
const components = new Map();
for (const [key, info] of Object.entries(lock.packages ?? {})) {
  if (key === "" || !info.version) continue;
  const name = key.startsWith("node_modules/") ? key.slice("node_modules/".length) : key.replace(/^.*node_modules\//, "");
  if (components.has(name)) continue;
  components.set(name, {
    type: "library",
    "bom-ref": `pkg:npm/${name}@${info.version}`,
    name,
    version: info.version,
    purl: `pkg:npm/${encodeURIComponent(name).replace("%40", "@")}@${info.version}`,
    scope: (pkg.dependencies && name in pkg.dependencies) || (pkg.devDependencies && name in pkg.devDependencies) ? "required" : "transitive",
  });
}

const sbom = {
  bomFormat: "CycloneDX",
  specVersion: "1.5",
  serialNumber: `urn:uuid:${crypto.randomUUID()}`,
  version: 1,
  metadata: {
    timestamp: new Date().toISOString(),
    component: {
      type: "application",
      name: "Pantrify",
      version: pkg.version ?? "0.1.0",
      purl: "pkg:npm/pantrify@0.1.0",
    },
  },
  components: [...components.values()].sort((a, b) => a.name.localeCompare(b.name)),
};

mkdirSync(out.split("/").slice(0, -1).join("/") || ".", { recursive: true });
writeFileSync(out, JSON.stringify(sbom, null, 2));
console.log(`[sbom] ${components.size} components -> ${out}`);

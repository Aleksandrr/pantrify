#!/usr/bin/env node
// ZAP-54 — конфигурация ПОЛИТИКИ (наследие #52; МАКСИМАЛЬНОГО ПРОФИЛЯ (RULES.md 7.3).
// Сигнатуры выверены по живому API UI ZAP 2.16 (/UI/ascan/…):
//  - autoupdate/action/installAddon?id=… (beta/alpha активные правила)
//  - ascan/action/addScanPolicy?scanPolicyName=…
//  - ascan/action/enableAllScanners?scanPolicyName=…
//  - ascan/action/setScannerAlertThreshold?id=…&alertThreshold=…&scanPolicyName=…
//  - ascan/action/setScannerAttackStrength?id=…&attackStrength=…&scanPolicyName=…
// Завершается верификацией фактического состояния политики.
import { setTimeout as sleep } from "node:timers/promises";

const API = process.env.ZAP_API ?? "http://127.0.0.1:9095";
const POLICY = "max-profile";

async function zap(path, timeoutMs = 180_000) {
  const res = await fetch(`${API}/JSON/${path}`, { signal: AbortSignal.timeout(timeoutMs) });
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Non-JSON от ZAP (${path.slice(0, 80)}): ${text.slice(0, 200)}`);
  }
}

async function listScanners() {
  const r = await zap(`ascan/view/scanners/?scanPolicyName=${POLICY}`);
  return r.scanners ?? [];
}

// --- 1. Максимизация набора правил ---
console.log("[1] Установка аддонов активных правил beta/alpha (маркетплейс ZAP)…");
for (const id of ["ascanrulesBeta", "ascanrulesAlpha"]) {
  try {
    const r = await zap(`autoupdate/action/installAddon/?id=${id}`, 300_000);
    console.log(`  ${id}: ${JSON.stringify(r)}`);
  } catch (e) {
    console.log(`  ${id}: НЕ установлен — ${String(e).slice(0, 140)}`);
  }
}
await sleep(4000);

// --- 2. Политика ---
console.log("[2] Политика max-profile…");
const policies = (await zap("ascan/view/scanPolicies/")).scanPolicies ?? [];
console.log(`  существующие политики: ${policies.map((p) => `${p.name}(${p.id})`).join(", ") || "—"}`);
if (!policies.some((p) => p.name === POLICY)) {
  const r = await zap(`ascan/action/addScanPolicy/?scanPolicyName=${POLICY}&alertThreshold=LOW&attackStrength=INSANE`);
  console.log(`  addScanPolicy → ${JSON.stringify(r)}`);
} else {
  console.log("  уже существует");
}

// Все сканеры ВКЛ.
console.log("[3] enableAllScanners…");
console.log(`  → ${JSON.stringify(await zap(`ascan/action/enableAllScanners/?scanPolicyName=${POLICY}`))}`);

// --- 3. Low/Insane каждому сканеру ---
let scanners = await listScanners();
console.log(`[4] Сканеров: ${scanners.length}; выставляю Low/Insane каждому…`);
let changedT = 0;
let changedS = 0;
for (const s of scanners) {
  if (s.alertThreshold !== "LOW") {
    await zap(`ascan/action/setScannerAlertThreshold/?scanPolicyName=${POLICY}&id=${s.id}&alertThreshold=LOW`);
    changedT++;
  }
  if (s.attackStrength !== "INSANE") {
    await zap(`ascan/action/setScannerAttackStrength/?scanPolicyName=${POLICY}&id=${s.id}&attackStrength=INSANE`);
    changedS++;
  }
}
console.log(`  порог изменён: ${changedT} · сила изменена: ${changedS}`);

// --- 4. Верификация ---
console.log("[5] Верификация…");
scanners = await listScanners();
const enabled = scanners.filter((s) => String(s.enabled) === "true" || s.cenabled === true);
const low = scanners.filter((s) => s.alertThreshold === "LOW");
const insane = scanners.filter((s) => s.attackStrength === "INSANE");
console.log(`  всего ${scanners.length} · enabled ${enabled.length} · LOW ${low.length} · INSANE ${insane.length}`);
const bad = scanners.filter(
  (s) => String(s.enabled) !== "true" || s.alertThreshold !== "LOW" || s.attackStrength !== "INSANE",
);
if (bad.length > 0) {
  console.log(`  НЕ В МАКСИМУМЕ (${bad.length}):`);
  for (const b of bad.slice(0, 20)) {
    console.log(`    id=${b.id} ${b.name}: enabled=${b.enabled} t=${b.alertThreshold} s=${b.attackStrength}`);
  }
  process.exitCode = 1;
} else {
  console.log("  ПОЛИТИКА ГОТОВА: все правила включены, порог Low, сила Insane.");
}

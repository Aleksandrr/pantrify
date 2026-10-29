#!/usr/bin/env node
// ZAP-52 — монитор активного скана: общий прогресс + прогресс по правилам.
const API = process.env.ZAP_API ?? "http://127.0.0.1:9095";
const SCAN_ID = process.env.SCAN_ID ?? "0";

async function zap(path) {
  const res = await fetch(`${API}/JSON/${path}`, { signal: AbortSignal.timeout(15_000) });
  return res.json();
}

const scans = (await zap("ascan/view/scans/")).scans ?? [];
const scan = scans.find((s) => String(s.id) === String(SCAN_ID)) ?? scans[0];
if (!scan) {
  console.log("сканов нет");
  process.exit(0);
}
const pct = await zap(`ascan/view/status/?scanId=${scan.id}`);
console.log(
  `scan=${scan.id} state=${scan.state} progress=${pct.status}% reqs=${scan.reqCount} alerts=${scan.alertCount} (+new ${scan.newAlertCount})`,
);
if (scan.state !== "RUNNING" || String(pct.status) === "100") {
  const per = (await zap(`ascan/view/scanners/?scanId=${scan.id}`)).scanners ?? [];
  const done = per.filter((s) => String(s.status) === "100").length;
  console.log(`правил завершено: ${done}/${per.length}`);
  const running = per.filter((s) => String(s.status) !== "100" && String(s.status) !== "-1");
  for (const r of running.slice(0, 8)) {
    console.log(`  в работе: ${r.name} (${r.status}%)`);
  }
}

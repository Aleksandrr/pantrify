#!/usr/bin/env bash
# ZAP-46 — настоящий OWASP ZAP 2.16.0 против живых стендов (RULES.md 7.3).
# Двуцелевой прогон: dev :3000 (преемственность zap-rules.tsv) и прод standalone :3001.
# Быстрый скан = traditional spider + passive rules + active rules (attack mode).
# Выход: /tmp/zap-<label>.json + сводка в stdout; отчёт оформляется в
# docs/project/security-qa-46/zap-report.md вручную агентом.
set -uo pipefail

ZAP_JAR="${ZAP_JAR:-/tmp/ZAP_2.16.0/zap-2.16.0.jar}"
OUT_DIR="/home/z/my-project/docs/project/security-qa-46"
mkdir -p "$OUT_DIR"

scan() {
  local url="$1" label="$2"
  echo "=== ZAP quick-scan: $url ($label) ==="
  java -jar "$ZAP_JAR" -cmd \
    -quickurl "$url" \
    -quickout "/tmp/zap-${label}.json" \
    -quickprogress 2>&1 | tail -2
  echo "Результат: /tmp/zap-${label}.json"
}

scan "http://localhost:3000" "dev" || echo "WARN: dev-цель не отсканирована"
scan "http://127.0.0.1:3001" "prod" || echo "WARN: prod-цель не отсканирована"

# Сводка алертов по правилам zap-rules.tsv
for label in dev prod; do
  f="/tmp/zap-${label}.json"
  [ -f "$f" ] || continue
  echo ""
  echo "=== Алерты ($label) ==="
  node -e '
    const fs = require("fs");
    const d = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
    const sites = Array.isArray(d.site) ? d.site : [d.site];
    for (const s of sites) {
      const alerts = s.alerts ?? [];
      if (!alerts.length) { console.log("  (алертов нет)"); continue; }
      for (const a of alerts) {
        console.log(`  [${a.pluginid}] ${a.name} — ${a.riskdesc} (conf ${a.confidence}) — инстансов: ${a.instances?.length ?? 0}`);
        for (const i of (a.instances ?? []).slice(0, 2)) {
          console.log(`      uri: ${String(i.uri ?? "").slice(0, 70)} | param: ${i.param ?? "—"} | evidence: ${String(i.evidence ?? "").slice(0, 90)}`);
        }
      }
    }
  ' "$f" || echo "  (не удалось распарсить $f — см. сырой файл)"
done

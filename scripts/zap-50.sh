#!/usr/bin/env bash
# ZAP-50 — повторный скан после фиксов итерации #50 (RULES.md 7.3).
# Цель: прод standalone :3001 с новой CSP (img-src без https:, style-src-attr
# сплит) и poweredByHeader: false. Проверяем, что находки #46 закрыты:
#   10055 Medium ×2 (img-src wildcard + style-src unsafe-inline) → не срабатывают
#   10037 Low (X-Powered-By) → не срабатывает
# Быстрый скан = traditional spider + passive rules + active rules.
set -uo pipefail

ZAP_JAR="${ZAP_JAR:-/tmp/ZAP_2.16.0/zap-2.16.0.jar}"
OUT_DIR="/home/z/my-project/docs/project/security-qa-50"
mkdir -p "$OUT_DIR"

echo "=== ZAP quick-scan: http://127.0.0.1:3001 (prod) ==="
java -jar "$ZAP_JAR" -cmd \
  -quickurl "http://127.0.0.1:3001" \
  -quickout "/tmp/zap-50-prod.json" \
  -quickprogress 2>&1 | tail -2

cp /tmp/zap-50-prod.json "$OUT_DIR/zap-prod.json"
echo "Результат: $OUT_DIR/zap-prod.json"

node -e '
  const fs = require("fs");
  const d = JSON.parse(fs.readFileSync("/tmp/zap-50-prod.json", "utf8"));
  const sites = Array.isArray(d.site) ? d.site : [d.site];
  for (const s of sites) {
    const alerts = s.alerts ?? [];
    if (!alerts.length) { console.log("  (алертов нет)"); continue; }
    for (const a of alerts) {
      console.log(`  [${a.riskcode}] ${a.pluginid} ${a.name} — ${a.riskdesc} (conf ${a.confidence}) — инстансов: ${a.instances?.length ?? 0}`);
    }
  }
'

#!/usr/bin/env bash
# ZAP-54 — демон максимального ZAP-скана (RULES.md 7.3), наследие #52.
# Поднимает ZAP 2.16.0 в daemon-режиме на 127.0.0.1:9095 (API без ключа —
# изолированный localhost), double-fork — переживает между вызовами инструментов.
set -uo pipefail

ZAP_HOME="${ZAP_HOME:-/tmp/ZAP_2.16.0}"
ZAP_JAR="${ZAP_HOME}/zap-2.16.0.jar"
[[ -f "$ZAP_JAR" ]] || ZAP_JAR="${ZAP_HOME}/ZAP_2.16.0/zap-2.16.0.jar"
ZAP_PORT="${ZAP_PORT:-9095}"
ZAP_LOG=/tmp/zap-52-daemon.log

if curl -s --max-time 2 "http://127.0.0.1:${ZAP_PORT}/JSON/core/view/version/" >/dev/null 2>&1; then
  echo "ZAP уже запущен на :${ZAP_PORT}"
  exit 0
fi

(setsid java -Xmx2g -jar "${ZAP_JAR}" \
  -daemon -port "${ZAP_PORT}" -host 127.0.0.1 \
  -config api.disablekey=true \
  -config api.incerrors=true \
  -config proxy.ip=127.0.0.1 \
  </dev/null >>"${ZAP_LOG}" 2>&1 &)

# Ждём готовности API (до 90 сек).
for i in $(seq 1 90); do
  v=$(curl -s --max-time 2 "http://127.0.0.1:${ZAP_PORT}/JSON/core/view/version/" 2>/dev/null)
  if [ -n "$v" ]; then
    echo "ZAP API готов: $v"
    exit 0
  fi
  sleep 1
done
echo "FAIL: ZAP API не поднялся за 90 сек — см. ${ZAP_LOG}"
exit 1

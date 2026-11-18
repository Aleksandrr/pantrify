#!/usr/bin/env bash
# ZAP-70 — демон 2.17.0 (обновление сканера по обещанию #69) со щадящим heap (1g).
set -uo pipefail
ZAP_PORT=9095
LOG=/tmp/zap-70-daemon.log

if curl -s --max-time 2 "http://127.0.0.1:${ZAP_PORT}/JSON/core/view/version/" >/dev/null 2>&1; then
  echo "ZAP уже поднят"
  exit 0
fi

setsid nohup java -Xmx1024m -jar /tmp/ZAP_2.17.0_dir/ZAP_2.17.0/zap-2.17.0.jar \
  -daemon -port "${ZAP_PORT}" -host 127.0.0.1 \
  -config api.disablekey=true \
  -config api.incerrors=true \
  -config proxy.ip=127.0.0.1 \
  </dev/null >>"${LOG}" 2>&1 &
disown

for i in $(seq 1 90); do
  v=$(curl -s --max-time 2 "http://127.0.0.1:${ZAP_PORT}/JSON/core/view/version/" 2>/dev/null)
  if [ -n "$v" ]; then
    echo "ZAP API готов: $v"
    exit 0
  fi
  sleep 2
done
echo "FAIL: ZAP не поднялся — см. ${LOG}"
exit 1

#!/usr/bin/env bash
# dast-72-stand.sh — стенд итерации #72: мок Grocy :9201 + прод standalone :3001
# (env-пиннинг) + dev :3000 (SESSION_SECRET), затем DAST-72 на обеих целях.
# Серверы поднимаются и гасятся в рамках одного вызова (песочница прибивает
# процессы по завершении bash-вызова — прецедент #71).
set -uo pipefail
cd /home/z/my-project

SECRET=$(openssl rand -hex 32)

# 1. Мок Grocy (никакой рефлексии запросных данных — RULES 7.3)
MOCK_PORT=9201 node scripts/zap-52-mock-grocy.mjs >/tmp/mock72.log 2>&1 &
MOCK_PID=$!

# 2. Прод standalone :3001 — env headless на мок (как #70/#71)
PORT=3001 HOSTNAME=127.0.0.1 SESSION_SECRET=$SECRET \
  GROCY_BASE_URL=http://127.0.0.1:9201 GROCY_API_KEY=dast72mockkey0000000000000000000 \
  node .next/standalone/server.js >/tmp/prod72.log 2>&1 &
PROD_PID=$!

# 3. Dev :3000 — env-пиннинг на мок (профиль зелёных прогонов #70/#71:
# key-only-форма, CKE-1 устанавливает cookie-сессию) + SESSION_SECRET
SESSION_SECRET=$SECRET GROCY_BASE_URL=http://127.0.0.1:9201 \
  GROCY_API_KEY=dast72mockkey0000000000000000000 \
  bun run dev >/tmp/dev72.log 2>&1 &
DEV_PID=$!

# Готовность
for i in $(seq 1 60); do
  P1=$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3001/api/connection || true)
  D1=$(curl -s -o /dev/null -w '%{http_code}' http://localhost:3000/ || true)
  M1=$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:9201/api/system/info || true)
  if [ "$P1" = "200" ] && [ "$D1" = "200" ] && [ "$M1" = "200" ]; then break; fi
  sleep 2
done
echo "readiness: prod=$P1 dev=$D1 mock=$M1 (iter $i)"

# 4. DAST-72: прод, затем дев
node scripts/dast-72.mjs http://127.0.0.1:3001 prod
PROD_RC=$?
node scripts/dast-72.mjs http://localhost:3000 dev
DEV_RC=$?

echo "DAST-72 prod rc=$PROD_RC · dev rc=$DEV_RC"
kill $MOCK_PID $PROD_PID $DEV_PID 2>/dev/null
# next-server переименовывает процесс: добить слушателей портов точечно
for PORT_ in 3000 3001 9201; do
  PID=$(ss -ltnp 2>/dev/null | rg ":$PORT_ " | rg -o 'pid=[0-9]+' | head -1 | rg -o '[0-9]+')
  [ -n "$PID" ] && kill "$PID" 2>/dev/null
done
exit $((PROD_RC + DEV_RC))

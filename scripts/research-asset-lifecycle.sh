#!/usr/bin/env bash
# Live research probe (iteration #13+): lifecycle mechanics for custom assets.
# Answers, against demo.grocy.info (Grocy 4.7.1):
#  A) Does a PARTIAL PUT /userfields/{entityKey}/{objectId} merge (missing
#     keys keep values) or replace (missing keys wiped)?  -> transition safety
#  B) Does the server validate preset-list values against field config?
#  C) What does PUT null do (clear a value)?
#  D) Does a field PUT touch row_created_timestamp / exist any "changed" ts?
#  E) Date userfield round-trip (YYYY-MM-DD).
# Cleanup: removes every object it created (idempotent-ish, re-runnable).
set -u
BASE="https://demo.grocy.info/api"
TS=$(date +%s)
ENT="lifecycleprobe${TS}"

req() { # method path body -> "status_code|body"
  local method="$1" path="$2" body="${3:-}"
  if [ -n "$body" ]; then
    curl -s -X "$method" --max-time 20 "$BASE$path" \
      -H "Content-Type: application/json" --data-binary "$body" \
      -o /tmp/lc-resp.json -w "%{http_code}"
  else
    curl -s -X "$method" --max-time 20 "$BASE$path" \
      -o /tmp/lc-resp.json -w "%{http_code}"
  fi
}

echo "== 1) create userentity '$ENT' (not in sidebar)"
CODE=$(req POST /objects/userentities \
  "{\"name\":\"$ENT\",\"caption\":\"LC probe\",\"show_in_sidebar_menu\":0}")
echo "  POST userentities -> $CODE $(cat /tmp/lc-resp.json)"
ENT_ID=$(cat /tmp/lc-resp.json | jq -r '.created_object_id')

echo "== 2) create userfields: status(preset-list), retired_at(date), note(text)"
CODE=$(req POST /objects/userfields \
  "{\"entity\":\"userentity-$ENT\",\"name\":\"status\",\"caption\":\"Status\",\"type\":\"preset-list\",\"config\":\"active\\nmaintenance\\nretired\"}")
echo "  POST status -> $CODE $(cat /tmp/lc-resp.json)"; STATUS_FID=$(cat /tmp/lc-resp.json | jq -r '.created_object_id')
CODE=$(req POST /objects/userfields \
  "{\"entity\":\"userentity-$ENT\",\"name\":\"retired_at\",\"caption\":\"Retired\",\"type\":\"date\"}")
echo "  POST retired_at -> $CODE $(cat /tmp/lc-resp.json)"; DATE_FID=$(cat /tmp/lc-resp.json | jq -r '.created_object_id')
CODE=$(req POST /objects/userfields \
  "{\"entity\":\"userentity-$ENT\",\"name\":\"note\",\"caption\":\"Note\",\"type\":\"text-single-line\"}")
echo "  POST note -> $CODE $(cat /tmp/lc-resp.json)"; NOTE_FID=$(cat /tmp/lc-resp.json | jq -r '.created_object_id')

echo "== 3) create userobject"
CODE=$(req POST /objects/userobjects "{\"userentity_id\":$ENT_ID}")
echo "  POST userobjects -> $CODE $(cat /tmp/lc-resp.json)"; OBJ_ID=$(cat /tmp/lc-resp.json | jq -r '.created_object_id')
CODE=$(req GET "/objects/userobjects/$OBJ_ID")
ROW_TS1=$(cat /tmp/lc-resp.json | jq -r '.row_created_timestamp')
echo "  row: $(cat /tmp/lc-resp.json)"

echo "== 4) PUT ALL values {status:active, retired_at:2027-01-01, note:hello}"
CODE=$(req PUT "/userfields/userentity-$ENT/$OBJ_ID" \
  "{\"status\":\"active\",\"retired_at\":\"2027-01-01\",\"note\":\"hello\"}")
echo "  PUT all -> $CODE $(cat /tmp/lc-resp.json)"
req GET "/userfields/userentity-$ENT/$OBJ_ID" >/dev/null
echo "  GET  -> $(cat /tmp/lc-resp.json)"

echo "== 5) A) PARTIAL PUT: only {status: maintenance}"
CODE=$(req PUT "/userfields/userentity-$ENT/$OBJ_ID" "{\"status\":\"maintenance\"}")
echo "  PUT partial -> $CODE $(cat /tmp/lc-resp.json)"
req GET "/userfields/userentity-$ENT/$OBJ_ID" >/dev/null
echo "  GET -> $(cat /tmp/lc-resp.json)"
echo "  >>> retired_at/note survived? $(cat /tmp/lc-resp.json | jq -r 'if (.retired_at == "2027-01-01" and .note == "hello") then "MERGE (survived)" else "REPLACED (wiped)" end')"

echo "== 6) B) invalid status value (not in config)"
CODE=$(req PUT "/userfields/userentity-$ENT/$OBJ_ID" "{\"status\":\"no-such-status\"}")
echo "  PUT invalid -> $CODE $(cat /tmp/lc-resp.json)"
req GET "/userfields/userentity-$ENT/$OBJ_ID" >/dev/null
echo "  GET status -> $(cat /tmp/lc-resp.json | jq -r '.status') (server-side validation? $(cat /tmp/lc-resp.json | jq -r 'if .status == "no-such-status" then "NONE - accepted" else "REJECTED/reset" end'))"

echo "== 7) C) PUT null to clear a date"
CODE=$(req PUT "/userfields/userentity-$ENT/$OBJ_ID" "{\"retired_at\":null}")
echo "  PUT null -> $CODE $(cat /tmp/lc-resp.json)"
req GET "/userfields/userentity-$ENT/$OBJ_ID" >/dev/null
echo "  GET retired_at -> $(cat /tmp/lc-resp.json | jq -r '.retired_at')"

echo "== 8) D) timestamps after field PUTs"
CODE=$(req GET "/objects/userobjects/$OBJ_ID")
ROW_TS2=$(cat /tmp/lc-resp.json | jq -r '.row_created_timestamp')
echo "  row_created_timestamp: before=$ROW_TS1 after=$ROW_TS2 same=$([ "$ROW_TS1" = "$ROW_TS2" ] && echo yes || echo no)"
echo "  row object keys: $(cat /tmp/lc-resp.json | jq -r 'keys | join(",")')"

echo "== 9) cleanup"
CODE=$(req DELETE "/objects/userobjects/$OBJ_ID"); echo "  DELETE userobject -> $CODE"
CODE=$(req DELETE "/objects/userfields/$STATUS_FID"); echo "  DELETE status field -> $CODE"
CODE=$(req DELETE "/objects/userfields/$DATE_FID"); echo "  DELETE date field -> $CODE"
CODE=$(req DELETE "/objects/userfields/$NOTE_FID"); echo "  DELETE note field -> $CODE"
CODE=$(req DELETE "/objects/userentities/$ENT_ID"); echo "  DELETE userentity -> $CODE"
CODE=$(req GET "/objects/userentities?query%5B%5D=name%3D$ENT")
echo "  leftovers: $(cat /tmp/lc-resp.json | jq -r 'length')"

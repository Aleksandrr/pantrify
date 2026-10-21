#!/usr/bin/env bash
# Live probe (iteration #14 prep): what does DELETE /objects/userentities/{id}
# actually cascade when the entity has userfields definitions and userobjects?
# Decides the delete-cascade design for section deletion + journal deletion.
set -u
BASE="https://demo.grocy.info/api"
TS=$(date +%s)
ENT="cascadeprobe${TS}"

req() {
  local method="$1" path="$2" body="${3:-}"
  if [ -n "$body" ]; then
    curl -s -X "$method" --max-time 20 "$BASE$path" -H "Content-Type: application/json" \
      --data-binary "$body" -o /tmp/cc-resp.json -w "%{http_code}"
  else
    curl -s -X "$method" --max-time 20 "$BASE$path" -o /tmp/cc-resp.json -w "%{http_code}"
  fi
}

echo "== 1) create entity '$ENT'"
CODE=$(req POST /objects/userentities "{\"name\":\"$ENT\",\"caption\":\"CC probe\",\"show_in_sidebar_menu\":0}")
ENT_ID=$(cat /tmp/cc-resp.json | jq -r '.created_object_id'); echo "  -> $CODE id=$ENT_ID"

echo "== 2) create 2 fields on userentity-$ENT"
CODE=$(req POST /objects/userfields "{\"entity\":\"userentity-$ENT\",\"name\":\"aa\",\"caption\":\"AA\",\"type\":\"text-single-line\"}")
F1=$(cat /tmp/cc-resp.json | jq -r '.created_object_id'); echo "  -> $CODE f1=$F1"
CODE=$(req POST /objects/userfields "{\"entity\":\"userentity-$ENT\",\"name\":\"bb\",\"caption\":\"BB\",\"type\":\"text-single-line\"}")
F2=$(cat /tmp/cc-resp.json | jq -r '.created_object_id'); echo "  -> $CODE f2=$F2"

echo "== 3) create 2 objects"
CODE=$(req POST /objects/userobjects "{\"userentity_id\":$ENT_ID}"); O1=$(cat /tmp/cc-resp.json | jq -r '.created_object_id'); echo "  -> $CODE o1=$O1"
CODE=$(req POST /objects/userobjects "{\"userentity_id\":$ENT_ID}"); O2=$(cat /tmp/cc-resp.json | jq -r '.created_object_id'); echo "  -> $CODE o2=$O2"
CODE=$(req PUT "/userfields/userentity-$ENT/$O1" "{\"aa\":\"x\"}"); echo "  values o1 -> $CODE"

echo "== 4) DELETE the entity WITH objects+fields present"
CODE=$(req DELETE "/objects/userentities/$ENT_ID"); echo "  DELETE entity -> $CODE $(cat /tmp/cc-resp.json)"

echo "== 5) leftovers?"
CODE=$(req GET "/objects/userobjects?query%5B%5D=userentity_id%3D$ENT_ID")
echo "  objects of entity -> $CODE count=$(cat /tmp/cc-resp.json | jq -r 'length')"
CODE=$(req GET "/objects/userfields?query%5B%5D=entity%3Duserentity-$ENT")
echo "  fields of entity  -> $CODE count=$(cat /tmp/cc-resp.json | jq -r 'length')"

echo "== 6) can the userfield values endpoint still see the orphan?"
CODE=$(req GET "/userfields/userentity-$ENT/$O1"); echo "  GET values -> $CODE $(cat /tmp/cc-resp.json | head -c 120)"

echo "== 7) cleanup leftovers (whatever remains)"
for OID in $O1 $O2; do
  CODE=$(req DELETE "/objects/userobjects/$OID"); echo "  DELETE obj $OID -> $CODE"
done
for FID in $F1 $F2; do
  CODE=$(req DELETE "/objects/userfields/$FID"); echo "  DELETE field $FID -> $CODE"
done
CODE=$(req GET "/objects/userobjects?query%5B%5D=userentity_id%3D$ENT_ID"); echo "  objects left: $(cat /tmp/cc-resp.json | jq -r 'length')"
CODE=$(req GET "/objects/userfields?query%5B%5D=entity%3Duserentity-$ENT"); echo "  fields left: $(cat /tmp/cc-resp.json | jq -r 'length')"

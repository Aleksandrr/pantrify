#!/usr/bin/env bash
# Live contract check (iteration #10): user avatar support in Grocy.
# 1) PUT /files/userpictures/{b64} with raw PNG bytes
# 2) PUT /users/1 {username, first_name, last_name, picture_file_name}
# 3) GET /files/userpictures/{b64}?force_serve_as=picture -> image content type
# 4) cleanup: PUT picture_file_name back to null + DELETE file
set -u
BASE="https://demo.grocy.info/api"

# tiny 1x1 red PNG
PNG_B64="iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
echo "$PNG_B64" | base64 -d > /tmp/avatar-test.png

NAME="it10avatar$(date +%s)test.png"
B64=$(printf '%s' "$NAME" | base64 -w0)

echo "── 0) current user"
curl -s --max-time 15 "$BASE/user" | head -c 400; echo

echo "── 1) PUT /files/userpictures (raw bytes)"
CODE=$(curl -s -X PUT --max-time 15 "$BASE/files/userpictures/$B64" \
  -H "Content-Type: application/octet-stream" \
  --data-binary @/tmp/avatar-test.png -o /tmp/put-file-resp.json -w "%{http_code}")
echo "status=$CODE body=$(head -c 200 /tmp/put-file-resp.json)"

echo "── 2) GET user 1 (current fields to re-send)"
curl -s --max-time 15 "$BASE/users/1" | head -c 400; echo

echo "── 3) PUT /users/1 with picture_file_name (full field set like stock UI)"
CODE=$(curl -s -X PUT --max-time 15 "$BASE/users/1" -H "Content-Type: application/json" \
  --data-binary "{\"username\":\"Demo User\",\"first_name\":null,\"last_name\":null,\"picture_file_name\":\"$NAME\"}" \
  -o /tmp/put-user-resp.json -w "%{http_code}")
echo "status=$CODE body=$(head -c 200 /tmp/put-user-resp.json)"

echo "── 4) GET /user — picture_file_name set?"
curl -s --max-time 15 "$BASE/user" | head -c 400; echo

echo "── 5) GET /files/userpictures/{b64}?force_serve_as=picture"
curl -s --max-time 15 "$BASE/files/userpictures/$B64?force_serve_as=picture" \
  -o /tmp/avatar-served.png -w "status=%{http_code} type=%{content_type} size=%{size_download}\n"
cmp /tmp/avatar-test.png /tmp/avatar-served.png && echo "bytes identical" || echo "bytes differ"

echo "── 6) best_fit_width downscale"
curl -s --max-time 15 "$BASE/files/userpictures/$B64?force_serve_as=picture&best_fit_width=64" \
  -o /tmp/avatar-fit.png -w "status=%{http_code} type=%{content_type} size=%{size_download}\n"

echo "── cleanup) PUT picture_file_name null + DELETE file"
CODE=$(curl -s -X PUT --max-time 15 "$BASE/users/1" -H "Content-Type: application/json" \
  --data-binary '{"username":"Demo User","first_name":null,"last_name":null,"picture_file_name":null}' \
  -o /dev/null -w "%{http_code}")
echo "reset user status=$CODE"
CODE=$(curl -s -X DELETE --max-time 15 "$BASE/files/userpictures/$B64" -o /dev/null -w "%{http_code}")
echo "delete file status=$CODE"
curl -s --max-time 15 "$BASE/user" | head -c 300; echo

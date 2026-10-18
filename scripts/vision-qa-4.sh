#!/usr/bin/env bash
# Vision QA capture (iteration #4): dev-server → warm → screenshots → kill, all
# in one invocation (the platform reaps background processes between commands).
set -u
cd /home/z/my-project

OUT=docs/project/vision-qa-4
mkdir -p "$OUT"

# 1) dev server
bun run dev > /tmp/kladovaya-dev.log 2>&1 &
SERVER_PID=$!

ready=""
for i in $(seq 1 60); do
  code=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/ --max-time 5 || true)
  if [ "$code" = "200" ]; then ready=yes; break; fi
  sleep 2
done
if [ -z "$ready" ]; then
  echo "SERVER FAILED TO START"; tail -40 /tmp/kladovaya-dev.log; kill $SERVER_PID 2>/dev/null; exit 1
fi
echo "server up, warming…"
sleep 12
# First paint compiles the route — hit each view once to warm.
for v in "stock" "shopping" "history" "master" "settings"; do
  curl -s -o /dev/null "http://localhost:3000/?view=$v" --max-time 60 || true
done
sleep 3

AB="agent-browser"
$AB set viewport 1920 1080

# 01 stock desktop
$AB open "http://localhost:3000/?view=stock" >/dev/null
$AB wait --load networkidle >/dev/null 2>&1 || true
sleep 4
$AB screenshot "$OUT/01-stock-desktop.png"

# 02 shopping desktop (chips + groups + summary)
$AB open "http://localhost:3000/?view=shopping" >/dev/null
$AB wait --load networkidle >/dev/null 2>&1 || true
sleep 4
$AB screenshot "$OUT/02-shopping-desktop.png"

# 03 shopping checkout dialog (has 2 done items in seed)
$AB find role button click --name "Оформить покупку" >/dev/null 2>&1 || true
sleep 2
$AB screenshot "$OUT/03-checkout-dialog.png"
$AB press Escape >/dev/null 2>&1 || true
sleep 1

# 04 master data → tab «Своё»
$AB open "http://localhost:3000/?view=master" >/dev/null
$AB wait --load networkidle >/dev/null 2>&1 || true
sleep 4
$AB find role tab click --name "Своё" >/dev/null 2>&1 || true
sleep 3
$AB screenshot "$OUT/04-custom-tab.png"

# 05 product form with «Свои поля» (edit first product)
$AB find role tab click --name "Товары" >/dev/null 2>&1 || true
sleep 2
$AB find role button click --name "Изменить" >/dev/null 2>&1 || true
sleep 2
$AB screenshot "$OUT/05-product-form-userfields.png"
$AB press Escape >/dev/null 2>&1 || true
sleep 1

# 06 product detail with userfields + picture-less card
$AB open "http://localhost:3000/?view=shopping" >/dev/null
$AB wait --load networkidle >/dev/null 2>&1 || true
sleep 3
# Open stock and click Молоко row to open detail
$AB open "http://localhost:3000/?view=stock" >/dev/null
$AB wait --load networkidle >/dev/null 2>&1 || true
sleep 3
$AB find text "Молоко 2,5% 1 л" click >/dev/null 2>&1 || true
sleep 3
$AB screenshot "$OUT/06-product-detail.png"

# 07 sidebar rail (collapsed)
$AB open "http://localhost:3000/?view=stock" >/dev/null
sleep 3
$AB find role button click --name "Свернуть панель" >/dev/null 2>&1 || true
sleep 2
$AB screenshot "$OUT/07-sidebar-rail.png"

# 08 settings + accent picker
$AB open "http://localhost:3000/?view=settings" >/dev/null
$AB wait --load networkidle >/dev/null 2>&1 || true
sleep 4
$AB screenshot "$OUT/08-settings.png"

# 09 accent switch → индиго (shopping view, logo should follow)
$AB find role radio click --name "Индиго" >/dev/null 2>&1 || true
sleep 2
$AB open "http://localhost:3000/?view=shopping" >/dev/null
sleep 4
$AB screenshot "$OUT/09-shopping-indigo.png"

# 10 dark theme shopping
$AB set media dark >/dev/null 2>&1 || true
sleep 2
$AB screenshot "$OUT/10-shopping-dark.png"
$AB set media light >/dev/null 2>&1 || true

# 11 mobile 390×844 shopping
$AB set viewport 390 844 >/dev/null 2>&1 || true
sleep 2
$AB screenshot "$OUT/11-shopping-mobile.png"
$AB set viewport 1920 1080 >/dev/null 2>&1 || true

$AB close >/dev/null 2>&1 || true
kill $SERVER_PID 2>/dev/null
echo "CAPTURE DONE: $OUT"
ls -la "$OUT"

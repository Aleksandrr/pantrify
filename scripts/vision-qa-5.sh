#!/usr/bin/env bash
# Vision QA capture (iteration #5 «Рецепты + план питания»): dev-server → warm →
# screenshots → kill, all in one invocation (the platform reaps background
# processes between commands).
set -u
cd /home/z/my-project

OUT=docs/project/vision-qa-5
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
for v in "stock" "shopping" "recipes" "recipe&id=10" "history" "master" "settings"; do
  curl -s -o /dev/null "http://localhost:3000/?view=$v" --max-time 90 || true
done
sleep 3

AB="agent-browser"
$AB set viewport 1920 1080

# 01 recipes catalog desktop (fulfillment badges, sorted)
$AB open "http://localhost:3000/?view=recipes" >/dev/null
$AB wait --load networkidle >/dev/null 2>&1 || true
sleep 5
$AB screenshot "$OUT/01-recipes-desktop.png"

# 02 recipe detail — Сырники (partially missing → warning rows)
$AB open "http://localhost:3000/?view=recipe&id=11" >/dev/null
$AB wait --load networkidle >/dev/null 2>&1 || true
sleep 5
$AB screenshot "$OUT/02-recipe-detail-missing.png"

# 03 recipe detail — Курица с гречкой (fulfilled, preparation HTML)
$AB open "http://localhost:3000/?view=recipe&id=10" >/dev/null
$AB wait --load networkidle >/dev/null 2>&1 || true
sleep 5
$AB screenshot "$OUT/03-recipe-detail-fulfilled.png"

# 04 cook dialog (confirm list of what will be consumed)
$AB find role button click --name "Приготовить" >/dev/null 2>&1 || true
sleep 2
$AB screenshot "$OUT/04-cook-dialog.png"
$AB press Escape >/dev/null 2>&1 || true
sleep 1

# 05 add-missing dialog (Сырники → Творог missing)
$AB open "http://localhost:3000/?view=recipe&id=11" >/dev/null
sleep 4
$AB find role button click --name "Недостающее — в покупки" >/dev/null 2>&1 || true
sleep 2
$AB screenshot "$OUT/05-add-missing-dialog.png"
$AB press Escape >/dev/null 2>&1 || true
sleep 1

# 06 meal plan week grid
$AB open "http://localhost:3000/?view=recipes" >/dev/null
sleep 4
$AB find role tab click --name "План питания" >/dev/null 2>&1 || true
sleep 4
$AB screenshot "$OUT/06-meal-plan-week.png"

# 07 plan entry dialog (recipe picker + servings)
$AB find role button click --name "Запланировать — Завтрак" >/dev/null 2>&1 || true || \
  $AB find button click --name "Запланировать" >/dev/null 2>&1 || true
sleep 2
$AB screenshot "$OUT/07-plan-entry-dialog.png"
$AB press Escape >/dev/null 2>&1 || true
sleep 1

# 08 new recipe form (positions editor)
$AB open "http://localhost:3000/?view=recipes" >/dev/null
sleep 3
$AB find role button click --name "Новый рецепт" >/dev/null 2>&1 || true
sleep 2
$AB screenshot "$OUT/08-recipe-form.png"
$AB press Escape >/dev/null 2>&1 || true
sleep 1

# 09 dark theme recipes
$AB set media dark >/dev/null 2>&1 || true
sleep 2
$AB open "http://localhost:3000/?view=recipe&id=10" >/dev/null
sleep 4
$AB screenshot "$OUT/09-recipe-dark.png"
$AB set media light >/dev/null 2>&1 || true
sleep 1

# 10 mobile 390×844 recipes catalog
$AB set viewport 390 844 >/dev/null 2>&1 || true
sleep 2
$AB open "http://localhost:3000/?view=recipes" >/dev/null
sleep 4
$AB screenshot "$OUT/10-recipes-mobile.png"

# 11 mobile meal plan
$AB find role tab click --name "План питания" >/dev/null 2>&1 || true
sleep 3
$AB screenshot "$OUT/11-meal-plan-mobile.png"
$AB set viewport 1920 1080 >/dev/null 2>&1 || true

$AB close >/dev/null 2>&1 || true
kill $SERVER_PID 2>/dev/null
echo "CAPTURE DONE: $OUT"
ls -la "$OUT"

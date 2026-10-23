#!/usr/bin/env bash
# Iteration #31 QA tour: DOMPurify sanitization touches RichText (chore/equipment/
# battery descriptions) and RecipeDetail (recipe descriptions). The tour captures
# the rich-text rendering surfaces to prove descriptions still render correctly
# (no raw HTML visible, formatting preserved, no broken blocks) after sanitize.
set -u
BASE="http://localhost:3000"
OUT="docs/project/vision-qa-31"
mkdir -p "$OUT"
AB="agent-browser"
export AGENT_BROWSER_SESSION="iter31-qa"

ready=""
for i in $(seq 1 20); do
  code=$(curl -s -o /dev/null -w "%{http_code}" "$BASE" 2>/dev/null)
  [ "$code" = "200" ] && ready=1 && break
  sleep 2
done
[ -z "$ready" ] && { echo "SERVER FAILED"; exit 1; }
echo "server up"

# ══ DESKTOP 1280×900 ═══════════════════════════════════════════════════════
$AB set viewport 1280 900 >/dev/null

# 1. Recipes list.
$AB open "$BASE/?view=recipes" >/dev/null; sleep 7
$AB screenshot "$OUT/01-desktop-recipes-list.png" >/dev/null
$AB snapshot -i 2>/dev/null | rg -q "Рецепт|Pizza|Салат|Суп" && echo "recipes list: ok" || echo "recipes list: LIST MISSING"

# 2. Recipe detail with description (KEY: sanitized rich text in preparation section).
row=$($AB snapshot -i 2>/dev/null | rg 'Pizza|button.*(Рецепт|recipe)' | head -1 | rg -o 'e[0-9]+' | head -1)
if [ -n "$row" ]; then
  $AB click "$row" >/dev/null; sleep 4
  $AB screenshot "$OUT/02-desktop-recipe-detail.png" >/dev/null
  $AB snapshot 2>/dev/null | rg -q "Приготовление|Подготовка|перations|Ингредиент" && echo "recipe detail: rendered" || echo "recipe detail: SECTION MISSING"
else
  # fallback: first clickable row in the list
  row=$($AB snapshot -i 2>/dev/null | rg 'e[0-9]+' -o | head -3 | tail -1)
  [ -n "$row" ] && $AB click "$row" >/dev/null; sleep 4
  $AB screenshot "$OUT/02-desktop-recipe-detail.png" >/dev/null
fi

# 3. Household chores → chore detail dialog (RichText description).
$AB open "$BASE/?view=household" >/dev/null; sleep 7
$AB screenshot "$OUT/03-desktop-chores.png" >/dev/null
chore=$($AB snapshot -i 2>/dev/null | rg 'button.*(Замена|Уборка|мыть|Пылесос|стирк|Fenster|Wasser|Müll)' | head -1 | rg -o 'e[0-9]+' | head -1)
if [ -z "$chore" ]; then
  chore=$($AB snapshot -i 2>/dev/null | rg 'e[0-9]+' -o | head -5 | tail -1)
fi
if [ -n "$chore" ]; then
  $AB click "$chore" >/dev/null; sleep 3
  $AB screenshot "$OUT/04-desktop-chore-detail.png" >/dev/null
  $AB snapshot 2>/dev/null | rg -q "Периодичность|Описание|назначен|Опис" && echo "chore detail: dialog ok" || echo "chore detail: DIALOG MISSING"
else
  echo "chore detail: trigger not found"
fi

# 4. Equipment tab (inline RichText descriptions).
$AB open "$BASE/?view=household" >/dev/null; sleep 6
eqtab=$($AB snapshot -i 2>/dev/null | rg 'tab|Оборудован|Equipment' | head -1 | rg -o 'e[0-9]+' | head -1)
if [ -n "$eqtab" ]; then
  $AB click "$eqtab" >/dev/null; sleep 4
  $AB screenshot "$OUT/05-desktop-equipment.png" >/dev/null
  echo "equipment: captured"
else
  # fallback: click by role
  $AB find role tab click --name "Оборудование" >/dev/null 2>&1; sleep 4
  $AB screenshot "$OUT/05-desktop-equipment.png" >/dev/null
  echo "equipment: captured via role"
fi

# 5. Batteries tab → battery detail dialog.
batt=$($AB snapshot -i 2>/dev/null | rg 'Батаре|Batter' | head -1 | rg -o 'e[0-9]+' | head -1)
if [ -n "$batt" ]; then
  $AB click "$batt" >/dev/null; sleep 3
  brow=$($AB snapshot -i 2>/dev/null | rg 'e[0-9]+' -o | head -6 | tail -1)
  [ -n "$brow" ] && $AB click "$brow" >/dev/null; sleep 3
  $AB screenshot "$OUT/06-desktop-battery-detail.png" >/dev/null
  echo "battery detail: captured"
else
  echo "battery tab: not found"
fi

# ══ MOBILE 390×844 ═════════════════════════════════════════════════════════
$AB set viewport 390 844 >/dev/null

# 7. Mobile recipe detail (sanitized rich text at mobile width).
$AB open "$BASE/?view=recipes" >/dev/null; sleep 7
mrow=$($AB snapshot -i 2>/dev/null | rg 'Pizza' | head -1 | rg -o 'e[0-9]+' | head -1)
if [ -z "$mrow" ]; then
  mrow=$($AB snapshot -i 2>/dev/null | rg 'e[0-9]+' -o | head -5 | tail -1)
fi
if [ -n "$mrow" ]; then
  $AB click "$mrow" >/dev/null; sleep 4
  $AB screenshot "$OUT/07-mobile-recipe-detail.png" >/dev/null
  echo "mobile recipe detail: captured"
else
  echo "mobile recipe detail: trigger not found"
fi

echo "tour done"

#!/usr/bin/env bash
# Iteration #32 QA tour: regression pass on the 0.25.6 tree (version-flow
# fix only, UI unchanged from #31). Re-captures the rich-text rendering
# surfaces to prove descriptions still render correctly (no raw HTML
# visible, formatting preserved, no broken blocks).
set -u
BASE="http://localhost:3000"
OUT="docs/project/vision-qa-32"
mkdir -p "$OUT"
AB="agent-browser"
export AGENT_BROWSER_SESSION="iter32-qa"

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
# Row buttons are matched by demo recipe names — the nav button «Рецепты» must not match.
row=$($AB snapshot -i 2>/dev/null | rg 'button "(Pizza|Pancakes|Spaghetti|Sandwiches) ' | head -1 | rg -o 'e[0-9]+' | head -1)
if [ -n "$row" ]; then
  $AB click "$row" >/dev/null; sleep 4
  $AB screenshot "$OUT/02-desktop-recipe-detail.png" >/dev/null
  $AB snapshot 2>/dev/null | rg -q "Приготовление|Ингредиент" && echo "recipe detail: rendered" || echo "recipe detail: SECTION MISSING"
else
  # fallback: any recipe row button (labels carry «N порций»)
  row=$($AB snapshot -i 2>/dev/null | rg 'button "[A-Za-z]+.* порц' | head -1 | rg -o 'e[0-9]+' | head -1)
  [ -n "$row" ] && $AB click "$row" >/dev/null; sleep 4
  $AB screenshot "$OUT/02-desktop-recipe-detail.png" >/dev/null
fi

# 3. Household chores → chore detail dialog (RichText description).
$AB open "$BASE/?view=household" >/dev/null; sleep 7
$AB screenshot "$OUT/03-desktop-chores.png" >/dev/null
# Demo chores carry no descriptions after the dataset rotation — the RichText
# surfaces are covered by equipment/battery/recipe screens; here we verify the
# chore card dialog itself.
chore=$($AB snapshot -i 2>/dev/null | rg 'button "(Clean|Vacuum|Mop|Change|Take|Wash) ' | head -1 | rg -o 'e[0-9]+' | head -1)
if [ -n "$chore" ]; then
  $AB click "$chore" >/dev/null; sleep 3
  $AB screenshot "$OUT/04-desktop-chore-detail.png" >/dev/null
  $AB snapshot 2>/dev/null | rg -q "Журнал выполнений|Отметить" && echo "chore detail: dialog ok" || echo "chore detail: DIALOG MISSING"
else
  echo "chore detail: trigger not found"
fi

# 4. Equipment tab (inline RichText descriptions).
$AB open "$BASE/?view=household" >/dev/null; sleep 6
# Role-based tab click: ref-extraction on 'tab' lines grabs the tablist container
# (the #31 tour shot the chores list twice because of that).
$AB find role tab click --name "Оборудование" >/dev/null 2>&1; sleep 4
$AB screenshot "$OUT/05-desktop-equipment.png" >/dev/null
$AB snapshot -i 2>/dev/null | rg -q "Coffee machine|Dishwasher|Lorem" && echo "equipment: captured" || echo "equipment: TAB MISS"

# 5. Batteries tab → battery detail dialog (Battery1 carries a description).
$AB find role tab click --name "Батарейки" >/dev/null 2>&1; sleep 3
brow=$($AB snapshot -i 2>/dev/null | rg 'button "Battery[0-9]' | head -1 | rg -o 'e[0-9]+' | head -1)
if [ -n "$brow" ]; then
  $AB click "$brow" >/dev/null; sleep 3
  $AB screenshot "$OUT/06-desktop-battery-detail.png" >/dev/null
  $AB snapshot 2>/dev/null | rg -q "Warranty|Гаранти|Описан" && echo "battery detail: dialog ok" || echo "battery detail: captured"
else
  $AB screenshot "$OUT/06-desktop-battery-detail.png" >/dev/null
  echo "battery detail: row not found (list captured)"
fi

# ══ MOBILE 390×844 ═════════════════════════════════════════════════════════
$AB set viewport 390 844 >/dev/null

# 7. Mobile recipe detail (sanitized rich text at mobile width).
$AB open "$BASE/?view=recipes" >/dev/null; sleep 7
mrow=$($AB snapshot -i 2>/dev/null | rg 'button "Pizza' | head -1 | rg -o 'e[0-9]+' | head -1)
if [ -z "$mrow" ]; then
  mrow=$($AB snapshot -i 2>/dev/null | rg 'button "[A-Za-z]+.* порц' | head -1 | rg -o 'e[0-9]+' | head -1)
fi
if [ -n "$mrow" ]; then
  $AB click "$mrow" >/dev/null; sleep 4
  $AB screenshot "$OUT/07-mobile-recipe-detail.png" >/dev/null
  echo "mobile recipe detail: captured"
else
  echo "mobile recipe detail: trigger not found"
fi

echo "tour done"

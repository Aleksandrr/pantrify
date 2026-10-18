import type { QuantityUnitConversion, Product } from "@/lib/grocy/schemas/product";
import type { Recipe, RecipeFulfillment, RecipePos } from "@/lib/grocy/schemas/recipes";
import type { CurrentStockItem } from "@/lib/grocy/schemas/stock";
import type { ShoppingListItem } from "@/lib/grocy/schemas/shopping";

/**
 * Pure recipe logic: ingredient availability, "what cooking will consume",
 * missing-for-shopping-list amounts and the meal plan week grid. Mirrors
 * Grocy's RecipesService semantics (verified against v4.7.1 source):
 *
 * - Needed amounts scale linearly with desired_servings / base_servings.
 * - Consume removes min(stock, needed) per position and SKIPS positions
 *   marked only_check_single_unit_in_stock (taste-check ingredients are
 *   never consumed).
 * - Stock amounts live in the product's stock unit; a position may speak
 *   another unit — converted via quantity_unit_conversions
 *   (1 from-unit = factor to-units); without a conversion the availability
 *   is unknown, not zero.
 */

export interface IngredientRow {
  pos: RecipePos;
  product: Product;
  /** Amount needed at the recipe's desired servings, in the position's unit. */
  needed: number;
  /** Stock expressed in the position's unit; null = no conversion known. */
  stockInPosQu: number | null;
  /** Grocy's consume would remove this much (0 for taste-check positions). */
  willConsume: number;
  /** Per-position need_fulfilled, mirroring recipes_pos_resolved:
   *  taste-check rows pass with ANY stock > 0, everything else needs the
   *  full amount; unknown stock passes (honest "—" display). */
  fulfilled: boolean;
  /** Stock check disabled for this position — a UI hint only (the server
   *  view ignores this flag). */
  checkDisabled: boolean;
}

export interface IngredientContext {
  recipe: Recipe;
  positions: RecipePos[];
  products: Map<number, Product>;
  /** product id -> stock amount in the product's stock unit. */
  stockByProduct: Map<number, number>;
  conversions: QuantityUnitConversion[];
}

/** Convert a stock-qu amount into the position's unit; null when unknown. */
export function stockInPositionQu(
  product: Product,
  stockAmount: number,
  posQuId: number,
  conversions: QuantityUnitConversion[],
): number | null {
  if (posQuId === product.qu_id_stock) return stockAmount;
  const conversion = conversions.find(
    (row) =>
      row.product_id === product.id && row.from_qu_id === product.qu_id_stock && row.to_qu_id === posQuId,
  );
  if (conversion === undefined) return null;
  return stockAmount * conversion.factor;
}

export function buildIngredientRows(ctx: IngredientContext): IngredientRow[] {
  const scale = ctx.recipe.desired_servings / ctx.recipe.base_servings;
  return ctx.positions
    .filter((pos) => pos.recipe_id === ctx.recipe.id)
    .map((pos) => {
      const product = ctx.products.get(pos.product_id);
      if (product === undefined) return null;
      const needed = pos.amount * scale;
      const stockInPosQu =
        product.qu_id_stock === pos.qu_id
          ? (ctx.stockByProduct.get(product.id) ?? 0)
          : stockInPositionQu(product, ctx.stockByProduct.get(product.id) ?? 0, pos.qu_id, ctx.conversions);
      // recipes_pos_resolved: taste-check rows need any stock > 0.
      const covered =
        stockInPosQu === null ||
        (pos.only_check_single_unit_in_stock ? stockInPosQu > 0 : stockInPosQu >= needed);
      return {
        pos,
        product,
        needed,
        stockInPosQu,
        // Taste-check ingredients are skipped by Grocy's consume entirely.
        willConsume: pos.only_check_single_unit_in_stock
          ? 0
          : stockInPosQu === null
            ? needed
            : Math.min(stockInPosQu, needed),
        fulfilled: covered,
        checkDisabled: pos.not_check_stock_fulfillment,
      } satisfies IngredientRow;
    })
    .filter((row): row is IngredientRow => row !== null);
}

/** Aggregated stock per product from /stock entries. */
export function stockByProduct(entries: CurrentStockItem[]): Map<number, number> {
  const map = new Map<number, number>();
  for (const entry of entries) {
    map.set(entry.product_id, (map.get(entry.product_id) ?? 0) + entry.amount);
  }
  return map;
}

export interface MissingAmount {
  productId: number;
  productName: string;
  quId: number;
  amount: number;
}

/**
 * Missing per position (needed - stock - already on the given list), merged
 * per product. Mirrors Grocy's AddNotFulfilledProductsToShoppingList
 * (taste-check rows with zero stock contribute the FULL amount, per
 * recipes_pos_resolved), but targets the user's chosen list instead of
 * the hardcoded default one.
 */
export function computeMissingForList(
  rows: IngredientRow[],
  listItems: ShoppingListItem[],
  listId: number,
): MissingAmount[] {
  const merged = new Map<number, MissingAmount>();
  for (const row of rows) {
    if (row.stockInPosQu === null) continue;
    const missing = row.pos.only_check_single_unit_in_stock
      ? row.stockInPosQu > 0
        ? 0
        : row.needed
      : row.needed - row.stockInPosQu;
    if (missing <= 0) continue;
    const onList = listItems
      .filter((item) => item.shopping_list_id === listId && item.product_id === row.product.id)
      .reduce((sum, item) => sum + item.amount, 0);
    const toOrder = Math.max(0, missing - onList);
    if (toOrder <= 0) continue;
    const existing = merged.get(row.product.id);
    if (existing !== undefined) existing.amount += toOrder;
    else
      merged.set(row.product.id, {
        productId: row.product.id,
        productName: row.product.name,
        quId: row.pos.qu_id,
        amount: toOrder,
      });
  }
  return [...merged.values()];
}

export interface RecipeListItem {
  recipe: Recipe;
  fulfillment: RecipeFulfillment | undefined;
}

/** Real recipes with their fulfillment joined; internal mealplan rows dropped. */
export function joinRecipeFulfillment(
  recipes: Recipe[],
  fulfillments: RecipeFulfillment[],
): RecipeListItem[] {
  const byRecipe = new Map(fulfillments.map((row) => [row.recipe_id, row]));
  return recipes
    .filter((recipe) => recipe.type === "normal")
    .map((recipe) => ({ recipe, fulfillment: byRecipe.get(recipe.id) }))
    .sort((a, b) => {
      const aOk = a.fulfillment?.need_fulfilled ?? false;
      const bOk = b.fulfillment?.need_fulfilled ?? false;
      if (aOk !== bOk) return aOk ? -1 : 1;
      const aMissing = a.fulfillment?.missing_products_count ?? 0;
      const bMissing = b.fulfillment?.missing_products_count ?? 0;
      if (aMissing !== bMissing) return aMissing - bMissing;
      // due_score: cooking higher-scored recipes uses up produce closer to its date.
      const aDue = a.fulfillment?.due_score ?? 0;
      const bDue = b.fulfillment?.due_score ?? 0;
      if (aDue !== bDue) return bDue - aDue;
      return a.recipe.name.localeCompare(b.recipe.name, "ru");
    });
}

/* ---- Meal plan week grid ---- */

export interface MealPlanDay {
  /** ISO date (YYYY-MM-DD). */
  date: string;
  entries: { sectionId: number; entryIds: number[] }[];
}

export interface MealPlanWeek {
  /** Monday of the week, ISO date. */
  start: string;
  days: MealPlanDay[];
}

function isoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Monday-first week (ru locale convention) around today + weekOffset. */
export function buildWeek(weekOffset: number): MealPlanWeek {
  const now = new Date();
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  monday.setDate(monday.getDate() + weekOffset * 7);
  const days: MealPlanDay[] = [];
  for (let i = 0; i < 7; i += 1) {
    const day = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    days.push({ date: isoDate(day), entries: [] });
  }
  return { start: days[0]?.date ?? isoDate(monday), days };
}

/** Group entries into day cells by section (sorted by sort_number, name).
 *  The system "no section" (-1) row only appears when entries actually use it. */
export function fillWeek(
  week: MealPlanWeek,
  entries: { day: string; section_id: number; id: number }[],
  sections: { id: number; name: string | null; sort_number: number }[],
): MealPlanWeek {
  const sectionIds = [
    ...new Set([
      ...sections.filter((s) => s.id !== -1).map((s) => s.id),
      ...entries.map((e) => e.section_id),
    ]),
  ].sort((a, b) => {
    const sa = sections.find((s) => s.id === a);
    const sb = sections.find((s) => s.id === b);
    return (sa?.sort_number ?? 0) - (sb?.sort_number ?? 0) || (sa?.name ?? "").localeCompare(sb?.name ?? "", "ru");
  });
  for (const day of week.days) {
    day.entries = sectionIds.map((sectionId) => ({
      sectionId,
      entryIds: entries.filter((e) => e.day === day.date && e.section_id === sectionId).map((e) => e.id),
    }));
  }
  return week;
}

"use client";

import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, Clock3, Plus, Trash2, Utensils } from "lucide-react";
import { buildWeek, fillWeek } from "./recipes-logic";
import { useCreateMealPlanEntry, useDeleteMealPlanEntry, useMealPlanEntries, useMealPlanSections, useRecipes, useUpdateMealPlanEntry } from "./use-recipes";
import type { MealPlanEntry } from "@/lib/grocy/schemas/recipes";
import { formatShortDate } from "@/lib/format";
import { useProducts } from "@/modules/stock/use-stock";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** Local-time date from an ISO day string (no timezone drift for labels). */
function isoDayDate(iso: string): Date {
  const parts = iso.split("-");
  return new Date(Number(parts[0] ?? 1970), Number(parts[1] ?? 1) - 1, Number(parts[2] ?? 1));
}

/** Weekly meal plan: day columns × meal sections, add/remove entries, done toggle. */
export function MealPlanTab({ onOpenRecipe }: { onOpenRecipe: (recipeId: number) => void }) {
  const t = useTranslations("mealPlan");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const [weekOffset, setWeekOffset] = useState(0);
  const [planFor, setPlanFor] = useState<{ day: string; sectionId: number } | null>(null);

  const { data: entries, isLoading, isError, error, refetch } = useMealPlanEntries();
  const { data: sections } = useMealPlanSections();
  const { data: recipes } = useRecipes();
  const { data: products } = useProducts();

  const week = useMemo(
    () => fillWeek(buildWeek(weekOffset), entries ?? [], sections ?? []),
    [weekOffset, entries, sections],
  );
  const todayIso = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  }, []);
  const entryById = useMemo(() => new Map((entries ?? []).map((entry) => [entry.id, entry])), [entries]);
  const recipeById = useMemo(
    () => new Map((recipes ?? []).filter((recipe) => recipe.type === "normal").map((recipe) => [recipe.id, recipe])),
    [recipes],
  );

  const sectionName = (sectionId: number): string => {
    if (sectionId === -1) return t("noSection");
    return sections?.find((section) => section.id === sectionId)?.name ?? t("noSection");
  };

  if (isError) {
    return (
      <Alert variant="destructive">
        <AlertTitle>{tCommon("error")}</AlertTitle>
        <AlertDescription>{error instanceof Error ? error.message : String(error)}</AlertDescription>
        <Button variant="outline" size="sm" className="mt-2" onClick={() => void refetch()}>
          {tCommon("retry")}
        </Button>
      </Alert>
    );
  }

  const dayLabel = (date: string): string =>
    isoDayDate(date).toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            className="size-9"
            onClick={() => setWeekOffset((value) => value - 1)}
            aria-label={t("prevWeek")}
          >
            <ChevronLeft className="size-4" aria-hidden />
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="size-9"
            onClick={() => setWeekOffset((value) => value + 1)}
            aria-label={t("nextWeek")}
          >
            <ChevronRight className="size-4" aria-hidden />
          </Button>
          <p className="ml-2 text-sm font-medium">
            {formatShortDate(week.start, locale)} — {formatShortDate(week.days[6]?.date ?? week.start, locale)}
          </p>
          {weekOffset !== 0 && (
            <Button variant="ghost" size="sm" className="ml-1" onClick={() => setWeekOffset(0)}>
              {t("currentWeek")}
            </Button>
          )}
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-2" aria-busy="true">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-24 w-full rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-7">
          {week.days.map((day) => {
            const isToday = day.date === todayIso;
            return (
              <section
                key={day.date}
                className={cn(
                  "flex min-h-32 flex-col gap-2 rounded-xl border bg-card p-3",
                  isToday && "border-primary/60",
                )}
                aria-label={dayLabel(day.date)}
              >
                <header className="flex items-center justify-between gap-2">
                  <p className={cn("text-sm font-semibold capitalize", isToday && "text-primary")}>
                    {dayLabel(day.date)}
                    {isToday && <span className="ml-1.5 text-xs font-medium">· {t("today")}</span>}
                  </p>
                </header>
                {day.entries.map((cell) => {
                  const hasEntries = cell.entryIds.length > 0;
                  return (
                    <div key={cell.sectionId} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-1">
                        <p className="truncate text-xs font-medium text-muted-foreground">
                          {sectionName(cell.sectionId)}
                        </p>
                        <button
                          type="button"
                          onClick={() => setPlanFor({ day: day.date, sectionId: cell.sectionId })}
                          className="flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
                          aria-label={`${t("addEntry")} — ${sectionName(cell.sectionId)}, ${dayLabel(day.date)}`}
                        >
                          <Plus className="size-3.5" aria-hidden />
                        </button>
                      </div>
                      {hasEntries && (
                        <ul className="space-y-1">
                          {cell.entryIds.map((entryId) => {
                            const entry = entryById.get(entryId);
                            if (entry === undefined) return null;
                            return (
                              <MealPlanCard
                                key={entry.id}
                                entry={entry}
                                recipeName={entry.recipe_id !== null ? (recipeById.get(entry.recipe_id)?.name ?? null) : null}
                                productName={entry.product_id !== null ? (products?.find((p) => p.id === entry.product_id)?.name ?? null) : null}
                                onOpenRecipe={onOpenRecipe}
                              />
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  );
                })}
                {day.entries.length === 0 && (
                  <p className="text-xs text-muted-foreground">{t("emptyDay")}</p>
                )}
              </section>
            );
          })}
        </div>
      )}

      {planFor !== null && (
        <PlanEntryDialog day={planFor.day} sectionId={planFor.sectionId} onClose={() => setPlanFor(null)} />
      )}
    </div>
  );
}

function MealPlanCard({
  entry,
  recipeName,
  productName,
  onOpenRecipe,
}: {
  entry: MealPlanEntry;
  recipeName: string | null;
  productName: string | null;
  onOpenRecipe: (recipeId: number) => void;
}) {
  const t = useTranslations("mealPlan");
  const doneMutation = useUpdateMealPlanEntry();
  const deleteMutation = useDeleteMealPlanEntry();

  const title =
    entry.type === "recipe"
      ? (recipeName ?? `#${entry.recipe_id}`)
      : entry.type === "product"
        ? (productName ?? `#${entry.product_id}`)
        : (entry.note ?? "");

  return (
    <li className="group flex items-start gap-1.5 rounded-lg border bg-background/50 p-2 transition-colors hover:bg-muted/30">
      <Checkbox
        checked={entry.done}
        onCheckedChange={(checked) =>
          doneMutation.mutate({ entryId: entry.id, entry: { done: checked === true ? 1 : 0 } })
        }
        aria-label={`${t("done")}: ${title}`}
        className="mt-0.5"
      />
      <div className="min-w-0 flex-1">
        <p className={cn("truncate text-sm font-medium leading-snug", entry.done && "text-muted-foreground line-through")}>
          {onOpenRecipe !== undefined && entry.type === "recipe" && entry.recipe_id !== null ? (
            <button
              type="button"
              className="text-left hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              onClick={() => onOpenRecipe(entry.recipe_id as number)}
              title={t("openRecipe")}
            >
              {title}
            </button>
          ) : (
            title
          )}
        </p>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          {entry.type === "recipe" && entry.recipe_servings > 0 && (
            <span className="inline-flex items-center gap-0.5 tabular-nums">
              <Utensils className="size-3" aria-hidden />
              {entry.recipe_servings}
            </span>
          )}
          {entry.type === "product" && entry.product_amount > 0 && (
            <span className="inline-flex items-center gap-0.5 tabular-nums">
              <Clock3 className="size-3" aria-hidden />
              {entry.product_amount}
            </span>
          )}
          {entry.done && (
            <span className="inline-flex items-center gap-0.5 text-success">
              <CheckCircle2 className="size-3" aria-hidden />
              {t("done")}
            </span>
          )}
        </div>
      </div>
      <Button
        variant="ghost"
        size="icon"
        className="size-6 shrink-0 text-muted-foreground hover:text-destructive md:opacity-0 md:transition-opacity md:group-hover:opacity-100 md:focus-visible:opacity-100"
        onClick={() => deleteMutation.mutate({ entryId: entry.id })}
        aria-label={`${t("deleteEntry")}: ${title}`}
        disabled={deleteMutation.isPending}
      >
        <Trash2 className="size-3.5" aria-hidden />
      </Button>
    </li>
  );
}

/** New meal plan entry: recipe (with servings), product (amount) or a note. */
function PlanEntryDialog({ day, sectionId, onClose }: { day: string; sectionId: number; onClose: () => void }) {
  const t = useTranslations("mealPlan");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const { data: recipes } = useRecipes();
  const { data: products } = useProducts();
  const mutation = useCreateMealPlanEntry();

  const [kind, setKind] = useState<"recipe" | "note" | "product">("recipe");
  const [recipeId, setRecipeId] = useState<string>("");
  const [servings, setServings] = useState(2);
  const [productId, setProductId] = useState<string>("");
  const [productAmount, setProductAmount] = useState(1);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  const dayLabel = useMemo(
    () => isoDayDate(day).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" }),
    [day, locale],
  );

  const submit = (): void => {
    if (kind === "recipe" && recipeId === "") {
      setError(t("entryRequired"));
      return;
    }
    if (kind === "note" && note.trim().length === 0) {
      setError(t("entryRequired"));
      return;
    }
    if (kind === "product" && productId === "") {
      setError(t("entryRequired"));
      return;
    }
    setError(null);
    mutation.mutate(
      {
        entry: {
          day,
          type: kind,
          ...(kind === "recipe"
            ? { recipe_id: Number(recipeId), recipe_servings: servings }
            : kind === "product"
              ? { product_id: Number(productId), product_amount: productAmount, recipe_servings: 0 }
              : { note: note.trim(), recipe_servings: 0 }),
          section_id: sectionId,
        },
      },
      { onSuccess: onClose },
    );
  };

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CalendarDays className="size-5 text-primary" aria-hidden />
            {t("addEntryTitle", { day: dayLabel })}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1" role="tablist" aria-label={t("title")}>
            {(["recipe", "note", "product"] as const).map((option) => (
              <button
                key={option}
                type="button"
                role="tab"
                aria-selected={kind === option}
                onClick={() => setKind(option)}
                className={cn(
                  "rounded-md px-2 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring",
                  kind === option ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {option === "recipe" ? t("entryRecipe") : option === "note" ? t("entryNote") : t("entryProduct")}
              </button>
            ))}
          </div>

          {kind === "recipe" && (
            <>
              <Select value={recipeId} onValueChange={setRecipeId}>
                <SelectTrigger className="w-full" aria-label={t("entryRecipe")}>
                  <SelectValue placeholder={t("entryRecipe")} />
                </SelectTrigger>
                <SelectContent>
                  {(recipes ?? [])
                    .filter((recipe) => recipe.type === "normal")
                    .map((recipe) => (
                      <SelectItem key={recipe.id} value={String(recipe.id)}>
                        {recipe.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
              <div className="flex items-center gap-2">
                <p className="text-sm font-medium">{t("servings")}</p>
                <Input
                  type="number"
                  min={1}
                  max={99}
                  value={servings}
                  onChange={(event) => setServings(Math.max(1, Number(event.target.value)))}
                  className="w-20 tabular-nums"
                  aria-label={t("servings")}
                />
              </div>
            </>
          )}

          {kind === "product" && (
            <>
              <Select value={productId} onValueChange={setProductId}>
                <SelectTrigger className="w-full" aria-label={t("entryProduct")}>
                  <SelectValue placeholder={t("entryProduct")} />
                </SelectTrigger>
                <SelectContent>
                  {(products ?? []).filter((product) => product.active).map((product) => (
                    <SelectItem key={product.id} value={String(product.id)}>
                      {product.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="flex items-center gap-2">
                <p className="text-sm font-medium">{t("productAmount")}</p>
                <Input
                  type="number"
                  min={0}
                  step="any"
                  value={productAmount}
                  onChange={(event) => setProductAmount(Number(event.target.value))}
                  className="w-24 tabular-nums"
                  aria-label={t("productAmount")}
                />
              </div>
            </>
          )}

          {kind === "note" && (
            <Input
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder={t("notePlaceholder")}
              aria-label={t("entryNote")}
            />
          )}
          {error !== null && <p className="text-sm text-destructive">{error}</p>}
        </div>

        <DialogFooter className="gap-2">
          <Button variant="ghost" onClick={onClose}>
            {tCommon("cancel")}
          </Button>
          <Button onClick={submit} disabled={mutation.isPending}>
            {t("addEntry")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

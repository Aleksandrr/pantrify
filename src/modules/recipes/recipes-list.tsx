"use client";

import { CheckCircle2, ChefHat, ChevronRight, Clock3, Plus, Search, ShoppingCart, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { joinRecipeFulfillment, type RecipeListItem } from "./recipes-logic";
import { useRecipeFulfillments, useRecipes } from "./use-recipes";
import { RecipeFormDialog } from "./recipe-form-dialog";
import { formatAmount, formatPrice } from "@/lib/format";
import { downloadXlsx } from "@/lib/xlsx";
import { QrBatchDialog, QrBulkButton, type QrBatchLabel } from "@/components/qr/qr-batch-dialog";
import { useBuildQrPayload } from "@/components/qr/use-qr-payload";
import { useCurrency } from "@/modules/stock/use-stock";
import { useDecimalPlaces } from "@/modules/settings/use-user-settings";
import { usePermissions } from "@/modules/user/use-permissions";
import { ListDisplayMenu, ListPagination, useListPrefs, usePagedItems } from "@/components/list/list-prefs";
import { ListView, type ListColumn } from "@/components/list/list-views";
import { useListSort } from "@/components/list/list-sorting";
import { BulkActionBar, useListSelection } from "@/components/list/list-selection";
import { LabeledSelect } from "@/components/list/list-filters";
import { DeleteConfirmDialog } from "@/modules/master-data/master-data-dialogs";
import { useDeleteRecipe } from "./use-recipes";
import { EmptyCatalogIllustration } from "@/components/illustrations/illustrations";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** Recipe catalog: fulfillment-sorted list with search; three display
 *  layouts + pagination since iteration #11. */
export function RecipesList({ onOpenRecipe }: { onOpenRecipe: (recipeId: number) => void }) {
  const t = useTranslations("recipes");
  const tCommon = useTranslations("common");
  const tList = useTranslations("list");
  const locale = useLocale();
  const currency = useCurrency();
  const decimals = useDecimalPlaces();
  const { can } = usePermissions();
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "cookable" | "missing">("all");
  const [formOpen, setFormOpen] = useState(false);
  const [bulkDelete, setBulkDelete] = useState(false);
  const [qrBatch, setQrBatch] = useState(false);
  const remove = useDeleteRecipe();

  const prefs = useListPrefs("recipes");
  const selection = useListSelection<RecipeListItem>((item) => item.recipe.id, `${query}|${statusFilter}`);
  const canCreate = can("RECIPES");

  const { data: recipes, isLoading, isError, error, refetch } = useRecipes();
  const { data: fulfillments } = useRecipeFulfillments();

  const items = useMemo(() => {
    const joined = joinRecipeFulfillment(recipes ?? [], fulfillments ?? []);
    const needle = query.trim().toLowerCase();
    const searched = needle.length === 0 ? joined : joined.filter((item) => item.recipe.name.toLowerCase().includes(needle));
    if (statusFilter === "all") return searched;
    if (statusFilter === "cookable") return searched.filter((item) => item.fulfillment?.need_fulfilled === true);
    return searched.filter((item) => item.fulfillment !== undefined && !item.fulfillment.need_fulfilled);
  }, [recipes, fulfillments, query, statusFilter]);

  // Click-to-sort (iteration #37): the header clicks reorder exactly what's
  // visible after the search/status filters. The list's own order stays
  // «fulfillment-sorted» (joinRecipeFulfillment).
  const columns = useMemo(
    () => recipeColumns({ t, locale, currency, decimals, onOpenRecipe }),
    [t, locale, currency, decimals, onOpenRecipe],
  );
  const { sorted, sort, toggle: toggleSort, sortKey } = useListSort(items, columns);
  const paged = usePagedItems(sorted, prefs.pageSize, `${query}|${statusFilter}|${sortKey}`);
  const bulkDeleteIds = items
    .filter((item) => selection.isSelected(item))
    .map((item) => ({ id: item.recipe.id, name: item.recipe.name }));

  // Batch QR labels (#50): the checked recipes as printable labels — a
  // kitchen card that deep-links straight into the recipe.
  const qrPayload = useBuildQrPayload();
  const qrBatchItems: QrBatchLabel[] = useMemo(
    () =>
      bulkDeleteIds.map((row) => ({
        key: row.id,
        title: row.name,
        subtitle: t("title"),
        payload: qrPayload({ kind: "recipe", id: row.id }),
      })),
    [bulkDeleteIds, t, qrPayload],
  );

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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-2">
        <div className="relative min-w-52 flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("searchPlaceholder")}
            className="pl-9"
            aria-label={t("searchPlaceholder")}
          />
        </div>
        <LabeledSelect
          label={t("filterStatusLabel")}
          value={statusFilter}
          onChange={(value) => setStatusFilter(value as typeof statusFilter)}
          options={[
            { value: "cookable", label: t("filterCookable") },
            { value: "missing", label: t("filterNotFulfilled") },
          ]}
          allLabel={t("filterAll")}
          className="w-44"
        />
        <ListDisplayMenu mode={prefs.mode} onModeChange={prefs.setMode} />
        {canCreate && (
          <Button onClick={() => setFormOpen(true)}>
            <Plus className="mr-1.5 size-4" aria-hidden />
            {t("create")}
          </Button>
        )}
      </div>

      <BulkActionBar
        count={selection.count}
        onClear={selection.clear}
        onExport={() => {
          // Iteration #24: selected recipes → XLSX; the status column uses the
          // same wording as the fulfillment badges.
          const rows = items.filter((item) => selection.isSelected(item));
          void downloadXlsx(
            [
              {
                name: t("title"),
                rows: [
                  [t("name"), t("servingsCount"), t("costs"), t("statusCol")],
                  ...rows.map(({ recipe, fulfillment }) => [
                    recipe.name,
                    recipe.desired_servings,
                    fulfillment?.costs ?? 0,
                    recipeExportStatus(fulfillment, t),
                  ]),
                ],
              },
            ],
            `${t("title")} ${new Date().toISOString().slice(0, 10)}`,
          );
        }}
      >
        {canCreate && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="text-destructive hover:text-destructive"
            disabled={remove.isPending || selection.count === 0}
            onClick={() => setBulkDelete(true)}
          >
            <Trash2 className="size-4" aria-hidden />
            {tList("bulkDelete")}
          </Button>
        )}
        <QrBulkButton count={selection.count} onClick={() => setQrBatch(true)} />
      </BulkActionBar>

      {isLoading ? (
        <div className="space-y-2" aria-busy="true">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-20 w-full rounded-xl" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="space-y-3 rounded-xl border border-dashed py-10 text-center">
          <EmptyCatalogIllustration className="mx-auto h-28 w-44" />
          <p className="text-sm font-medium">{query.length > 0 ? tCommon("empty") : t("recipesEmpty")}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {prefs.mode === "cards" ? (
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {paged.pageItems.map(({ recipe, fulfillment }) => (
                <RecipeCard
                  key={recipe.id}
                  name={recipe.name}
                  servings={recipe.desired_servings}
                  fulfillment={fulfillment}
                  currency={currency}
                  locale={locale}
                  decimals={decimals}
                  onOpen={() => onOpenRecipe(recipe.id)}
                />
              ))}
            </ul>
          ) : (
            <ListView
              mode={prefs.mode}
              items={paged.pageItems}
              keyOf={({ recipe }) => recipe.id}
              ariaLabel={t("title")}
              sort={sort}
              onSortToggle={toggleSort}
              selectionAdapter={{
                selection,
                pageItems: paged.pageItems,
                rowLabel: ({ recipe }) => recipe.name,
                selectAllLabel: tList("selectAll"),
              }}
              columns={columns}
              renderCard={({ recipe, fulfillment }) => (
                <RecipeRowInline
                  name={recipe.name}
                  fulfillment={fulfillment}
                  onOpen={() => onOpenRecipe(recipe.id)}
                />
              )}
              renderCompact={({ recipe, fulfillment }) => (
                <RecipeRowInline
                  name={recipe.name}
                  fulfillment={fulfillment}
                  onOpen={() => onOpenRecipe(recipe.id)}
                  compact
                />
              )}
            />
          )}
          <ListPagination
            page={paged.page}
            pageCount={paged.pageCount}
            total={paged.total}
            from={paged.from}
            to={paged.to}
            onPage={paged.setPage}
            pageSize={prefs.pageSize}
            onPageSizeChange={prefs.setPageSize}
          />
        </div>
      )}

      {formOpen && <RecipeFormDialog recipe={null} onClose={() => setFormOpen(false)} />}
      {qrBatch && qrBatchItems.length > 0 && (
        <QrBatchDialog items={qrBatchItems} onClose={() => setQrBatch(false)} />
      )}
      {bulkDelete && bulkDeleteIds.length > 0 && (
        <DeleteConfirmDialog
          name={bulkDeleteIds.map((row) => row.name).join(", ")}
          busy={remove.isPending}
          onConfirm={() => {
            for (const row of bulkDeleteIds) {
              remove.mutate({ recipeId: row.id });
            }
            selection.clear();
            setBulkDelete(false);
          }}
          onClose={() => setBulkDelete(false)}
        />
      )}
    </div>
  );
}

function RecipeCard({
  name,
  servings,
  fulfillment,
  currency,
  locale,
  decimals,
  onOpen,
}: {
  name: string;
  servings: number;
  fulfillment: import("@/lib/grocy/schemas/recipes").RecipeFulfillment | undefined;
  currency: string;
  locale: string;
  decimals: { amounts: number; prices: number };
  onOpen: () => void;
}) {
  const t = useTranslations("recipes");
  const fulfilled = fulfillment?.need_fulfilled ?? false;
  const withList = fulfillment?.need_fulfilled_with_shopping_list ?? false;
  const missing = fulfillment?.missing_products_count ?? 0;

  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className={cn(
          "group flex w-full flex-col gap-2 rounded-xl border bg-card p-4 text-left transition-colors",
          "hover:bg-muted/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <p className="min-w-0 font-semibold leading-snug">{name}</p>
          <ChevronRight
            className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
            aria-hidden
          />
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <ChefHat className="size-3.5" aria-hidden />
            {t("servings", { count: servings })}
          </span>
          {fulfillment !== undefined && fulfillment.calories > 0 && (
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Clock3 className="size-3.5" aria-hidden />
              {formatAmount(fulfillment.calories, locale, decimals.amounts)} {t("calories")}
            </span>
          )}
          {fulfillment !== undefined && fulfillment.costs > 0 && (
            <span className="tabular-nums">{formatPrice(fulfillment.costs, currency, locale, decimals.prices)}</span>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {fulfilled ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-success/10 px-2 py-0.5 text-xs font-medium text-success">
              <CheckCircle2 className="size-3.5" aria-hidden />
              {t("canCook")}
            </span>
          ) : withList ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
              <ShoppingCart className="size-3.5" aria-hidden />
              {t("canCookWithList")}
            </span>
          ) : (
            missing > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-warning/15 px-2 py-0.5 text-xs font-medium text-warning">
                {t("missingCount", { count: missing })}
              </span>
            )
          )}
          {fulfilled && fulfillment !== undefined && fulfillment.due_score > 0 && (
            <span
              className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground"
              title={t("dueScoreHint")}
            >
              {t("dueScoreHint")}
            </span>
          )}
        </div>
      </button>
    </li>
  );
}

type RecipeFulfillment = import("@/lib/grocy/schemas/recipes").RecipeFulfillment;

/** Fulfillment wording for the XLSX export — mirrors the badge logic. */
function recipeExportStatus(
  fulfillment: RecipeFulfillment | undefined,
  t: ReturnType<typeof useTranslations>,
): string {
  if (fulfillment === undefined) return "";
  if (fulfillment.need_fulfilled) return t("canCook");
  if (fulfillment.need_fulfilled_with_shopping_list) return t("canCookWithList");
  if (fulfillment.missing_products_count > 0) return t("missingCount", { count: fulfillment.missing_products_count });
  return "";
}

/** Fulfillment badge shared by the table / compact / inline rows. */
function RecipeStatus({ fulfillment }: { fulfillment: RecipeFulfillment | undefined }) {
  const t = useTranslations("recipes");
  const fulfilled = fulfillment?.need_fulfilled ?? false;
  const withList = fulfillment?.need_fulfilled_with_shopping_list ?? false;
  const missing = fulfillment?.missing_products_count ?? 0;
  if (fulfilled) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-success/10 px-2 py-0.5 text-xs font-medium text-success">
        <CheckCircle2 className="size-3.5" aria-hidden />
        {t("canCook")}
      </span>
    );
  }
  if (withList) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
        <ShoppingCart className="size-3.5" aria-hidden />
        {t("canCookWithList")}
      </span>
    );
  }
  if (missing > 0) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-warning/15 px-2 py-0.5 text-xs font-medium text-warning">
        {t("missingCount", { count: missing })}
      </span>
    );
  }
  return <span className="text-muted-foreground">—</span>;
}

/** Table columns for the recipes list. */
function recipeColumns({
  t,
  locale,
  currency,
  decimals,
  onOpenRecipe,
}: {
  t: ReturnType<typeof useTranslations>;
  locale: string;
  currency: string;
  decimals: { amounts: number; prices: number };
  onOpenRecipe: (recipeId: number) => void;
}): ListColumn<{ recipe: import("@/lib/grocy/schemas/recipes").Recipe; fulfillment: RecipeFulfillment | undefined }>[] {
  return [
    {
      header: t("name"),
      sortValue: ({ recipe }) => recipe.name,
      cell: ({ recipe }) => (
        <button
          type="button"
          onClick={() => onOpenRecipe(recipe.id)}
          className="flex max-w-72 items-center gap-1 text-left text-sm font-medium focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        >
          <span className="truncate">{recipe.name}</span>
          <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
        </button>
      ),
    },
    {
      header: t("servingsCount"),
      sortValue: ({ recipe }) => recipe.desired_servings,
      cell: ({ recipe }) => <span className="tabular-nums text-muted-foreground">{recipe.desired_servings}</span>,
    },
    {
      header: t("costs"),
      sortValue: ({ fulfillment }) => (fulfillment !== undefined && fulfillment.costs > 0 ? fulfillment.costs : null),
      cell: ({ fulfillment }) =>
        fulfillment !== undefined && fulfillment.costs > 0 ? (
          <span className="tabular-nums">{formatPrice(fulfillment.costs, currency, locale, decimals.prices)}</span>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
      hiddenOnMobile: true,
    },
    {
      header: t("statusCol"),
      cell: ({ fulfillment }) => <RecipeStatus fulfillment={fulfillment} />,
    },
  ];
}

/** Dense row for the table-like list variants. */
function RecipeRowInline({
  name,
  fulfillment,
  onOpen,
  compact = false,
}: {
  name: string;
  fulfillment: RecipeFulfillment | undefined;
  onOpen: () => void;
  compact?: boolean;
}) {
  return (
    <>
      <button
        type="button"
        onClick={onOpen}
        className={cn(
          "min-w-0 flex-1 truncate text-left text-sm font-medium focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
          !compact && "flex items-center gap-1",
        )}
      >
        <span className="truncate">{name}</span>
        {!compact && <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />}
      </button>
      <RecipeStatus fulfillment={fulfillment} />
    </>
  );
}

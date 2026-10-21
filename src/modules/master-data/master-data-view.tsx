"use client";

import { Copy, GitMerge, Pencil, Plus, Search, Trash2, Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import {
  DeleteConfirmDialog,
  ProductFormDialog,
  SimpleEntityDialog,
} from "./master-data-dialogs";
import { ProductMergeDialog, useCopyProduct } from "./product-actions";
import {
  useDeleteEntity,
  useProductConversions,
  type SimpleEntityKind,
} from "./use-master-data";
import { useDeleteUserfieldDefinition, useEntityUserfields, useUserentities } from "./use-custom-data";
import { useDeleteSection } from "@/modules/assets/use-lifecycle";
import { usePermissions } from "@/modules/user/use-permissions";
import { UserentityDialog, UserfieldDialog } from "@/modules/assets/asset-dialogs";
import { ImportProductsDialog } from "./import-products-dialog";
import { AssetIcon } from "@/modules/assets/asset-icon";
import { isJournalEntity, userentityFieldKey, type Userentity, type Userfield } from "@/lib/grocy/schemas/custom";
import {
  useLocations,
  useProductGroups,
  useProducts,
  useQuantityUnits,
  useStock,
  useStores,
} from "@/modules/stock/use-stock";
import { translateGrocyError } from "@/lib/grocy/errors";
import { formatAmount } from "@/lib/format";
import { EmptyCatalogIllustration } from "@/components/illustrations/illustrations";
import { useSwipeTabs } from "@/components/app-shell/swipe-tabs";
import { LabeledSelect } from "@/components/list/list-filters";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Location, Product, ProductGroup, QuantityUnit, Store } from "@/lib/grocy/schemas/product";
import { cn } from "@/lib/utils";

interface RowAction {
  icon: typeof Pencil;
  label: string;
  onClick: () => void;
}

/** Master-data tab values, in strip order (the primary strip is the swipe
 *  target — iteration #20). */
const MASTER_TABS = ["products", "locations", "stores", "groups", "units", "sections", "fields"] as const;
type MasterTab = (typeof MASTER_TABS)[number];

function EntityRow({
  title,
  meta,
  actions,
}: {
  title: string;
  meta: React.ReactNode;
  actions: RowAction[];
}) {
  return (
    <li className="group flex items-center gap-3 px-3.5 py-2.5 transition-colors hover:bg-muted/30">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{title}</p>
        {meta !== null && <div className="truncate text-xs text-muted-foreground">{meta}</div>}
      </div>
      <div className="flex shrink-0 items-center gap-0.5">
        {actions.map(({ icon: Icon, label, onClick }) => (
          <Button
            key={label}
            size="icon"
            variant="ghost"
            className={cn(
              "size-11 rounded-lg",
              label.includes("remove") || label.includes("delete") || label.includes("Удалить")
                ? "text-muted-foreground hover:text-destructive"
                : "text-muted-foreground hover:text-foreground",
              "md:opacity-0 md:transition-opacity md:group-hover:opacity-100 md:focus-visible:opacity-100",
            )}
            aria-label={label}
            onClick={onClick}
          >
            <Icon className="size-4" aria-hidden />
          </Button>
        ))}
      </div>
    </li>
  );
}

/** Small count badge inside a tab trigger (iteration #13). */
function TabCount({ value }: { value: number }) {
  return (
    <span className="ml-1.5 rounded-full bg-muted px-1.5 text-[11px] font-medium leading-4 tabular-nums text-muted-foreground">
      {value}
    </span>
  );
}

function MasterListShell({
  busy,
  count,
  emptyLabel,
  children,
}: {
  busy: boolean;
  count: number;
  emptyLabel: string;
  children: React.ReactNode;
}) {
  if (busy) {
    return (
      <div className="space-y-2" aria-busy="true">
        {Array.from({ length: 5 }, (_, index) => (
          <Skeleton key={index} className="h-12 w-full rounded-lg" />
        ))}
      </div>
    );
  }
  if (count === 0) {
    return (
      <div className="space-y-3 rounded-xl border border-dashed py-10 text-center">
        <EmptyCatalogIllustration className="mx-auto h-28 w-44" />
        <p className="text-sm font-medium">{emptyLabel}</p>
      </div>
    );
  }
  return <ul className="divide-y overflow-hidden rounded-xl border bg-card">{children}</ul>;
}

export function MasterDataView() {
  const t = useTranslations("masterData");
  const tAssets = useTranslations("assets");
  const tCommon = useTranslations("common");
  const tNav = useTranslations("nav");
  const tHousehold = useTranslations("household");

  const { data: products, isLoading: productsLoading, isError, error, refetch } = useProducts();
  const { data: locations } = useLocations();
  const { data: stores } = useStores();
  const { data: groups } = useProductGroups();
  const { data: units } = useQuantityUnits();
  const { data: stock } = useStock();
  const { data: conversions } = useProductConversions();

  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<MasterTab>("products");
  // The primary strip is the swipe target (iteration #20).
  useSwipeTabs({
    values: MASTER_TABS,
    current: tab,
    step: (delta) => {
      const next = MASTER_TABS[MASTER_TABS.indexOf(tab) + delta];
      if (next !== undefined) setTab(next);
    },
  });
  const [productDialog, setProductDialog] = useState<Product | null | undefined>(undefined);
  const [simpleDialog, setSimpleDialog] = useState<
    { kind: SimpleEntityKind; entity: Location | Store | ProductGroup | QuantityUnit | null } | null
  >(null);
  const [deleteTarget, setDeleteTarget] = useState<{ entity: "products" | SimpleEntityKind; id: number; name: string } | null>(null);

  // Custom sections & fields (iteration #13): the canonical place to manage
  // userentities and userfields — moved out of the assets view.
  const { data: userentities } = useUserentities();
  const [entityDialog, setEntityDialog] = useState<Userentity | null | undefined>(undefined);
  const [fieldsEntityKey, setFieldsEntityKey] = useState<string>("products");
  const { data: fields } = useEntityUserfields(fieldsEntityKey);
  const [fieldDialog, setFieldDialog] = useState<{ field: Userfield | null } | null>(null);
  const [deleteEntityTarget, setDeleteEntityTarget] = useState<Userentity | null>(null);
  const [deleteFieldTarget, setDeleteFieldTarget] = useState<Userfield | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const deleteUserentity = useDeleteSection();
  const deleteUserfield = useDeleteUserfieldDefinition();

  // Merge & copy (iteration #25): both require STOCK_EDIT (gotchas №36).
  const { can } = usePermissions();
  const canStockEdit = can("STOCK_EDIT");
  const copyProductMutation = useCopyProduct();
  const [mergeTarget, setMergeTarget] = useState<Product | null>(null);

  /** Standard entities that can carry userfields, plus custom sections. */
  const fieldEntities: { key: string; label: string }[] = [
    { key: "products", label: t("tabProducts") },
    { key: "chores", label: tNav("household") + " · " + tHousehold("tabChores") },
    { key: "batteries", label: tNav("household") + " · " + tHousehold("tabBatteries") },
    { key: "equipment", label: tNav("household") + " · " + tHousehold("tabEquipment") },
    { key: "tasks", label: tNav("household") + " · " + tHousehold("tabTasks") },
    ...(userentities ?? []).map((entity) => ({
      key: userentityFieldKey(entity.name),
      label: entity.caption,
    })),
  ];
  const fieldsEntityLabel = fieldEntities.find((item) => item.key === fieldsEntityKey)?.label ?? fieldsEntityKey;

  const deleteProduct = useDeleteEntity("products");
  const deleteLocation = useDeleteEntity("locations");
  const deleteStore = useDeleteEntity("shopping_locations");
  const deleteGroup = useDeleteEntity("product_groups");
  const deleteUnit = useDeleteEntity("quantity_units");

  const needle = search.trim().toLowerCase();

  const stockAmounts = useMemo(() => {
    const map = new Map<number, number>();
    for (const entry of stock ?? []) map.set(entry.product_id, entry.amount);
    return map;
  }, [stock]);

  const locationName = useMemo(() => {
    const map = new Map<number, string>();
    for (const loc of locations ?? []) map.set(loc.id, loc.name);
    return (id: number | null) => (id !== null ? (map.get(id) ?? "") : "");
  }, [locations]);

  const groupName = useMemo(() => {
    const map = new Map<number, string>();
    for (const group of groups ?? []) map.set(group.id, group.name);
    return (id: number | null) => (id !== null ? (map.get(id) ?? "") : "");
  }, [groups]);

  const filteredProducts = useMemo(() => {
    const active = (products ?? []).filter((p) => p.active);
    if (needle.length === 0) return active;
    return active.filter((p) => p.name.toLowerCase().includes(needle));
  }, [products, needle]);

  if (isError) {
    return (
      <Alert variant="destructive" className="mt-8">
        <AlertTitle>{tCommon("error")}</AlertTitle>
        <AlertDescription className="flex items-center gap-3">
          <span>{translateGrocyError(error, tCommon)}</span>
          <Button size="sm" variant="outline" onClick={() => void refetch()}>
            {tCommon("retry")}
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  const deleteMutationByEntity = (entity: "products" | SimpleEntityKind) => {
    switch (entity) {
      case "products":
        return deleteProduct;
      case "locations":
        return deleteLocation;
      case "shopping_locations":
        return deleteStore;
      case "product_groups":
        return deleteGroup;
      case "quantity_units":
        return deleteUnit;
    }
  };

  return (
    <div className="space-y-4">
      <div className="relative max-w-md">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t("searchPlaceholder")}
          className="pl-9"
          aria-label={t("searchPlaceholder")}
          type="search"
        />
      </div>

      <Tabs
        value={tab}
        onValueChange={(next) => {
          if ((MASTER_TABS as readonly string[]).includes(next)) setTab(next as MasterTab);
        }}
      >
        <TabsList>
          <TabsTrigger value="products">
            {t("tabProducts")}
            <TabCount value={filteredProducts.length} />
          </TabsTrigger>
          <TabsTrigger value="locations">
            {t("tabLocations")}
            <TabCount value={(locations ?? []).length} />
          </TabsTrigger>
          <TabsTrigger value="stores">
            {t("tabStores")}
            <TabCount value={(stores ?? []).length} />
          </TabsTrigger>
          <TabsTrigger value="groups">
            {t("tabGroups")}
            <TabCount value={(groups ?? []).length} />
          </TabsTrigger>
          <TabsTrigger value="units">
            {t("tabUnits")}
            <TabCount value={(units ?? []).length} />
          </TabsTrigger>
          <TabsTrigger value="sections">
            {t("tabSections")}
            <TabCount value={(userentities ?? []).length} />
          </TabsTrigger>
          <TabsTrigger value="fields">{t("tabFields")}</TabsTrigger>
        </TabsList>

        <TabsContent value="products" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground" role="status">
              {t("productCount", { count: filteredProducts.length })}
            </p>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" onClick={() => setImportOpen(true)}>
                <Upload className="size-4" aria-hidden />
                {t("importButton")}
              </Button>
              <Button size="sm" onClick={() => setProductDialog(null)}>
                <Plus className="size-4" aria-hidden />
                {t("create")}
              </Button>
            </div>
          </div>
          <MasterListShell busy={productsLoading} count={filteredProducts.length} emptyLabel={t("productsEmpty")}>
            {filteredProducts.map((product) => {
              const amount = stockAmounts.get(product.id);
              const meta: string[] = [];
              const group = groupName(product.product_group_id);
              const loc = locationName(product.location_id);
              if (group.length > 0) meta.push(group);
              if (loc.length > 0) meta.push(loc);
              if (amount !== undefined) meta.push(t("inStock", { amount: formatAmount(amount) }));
              return (
                <EntityRow
                  key={product.id}
                  title={product.name}
                  meta={meta.join(" · ")}
                  actions={[
                    { icon: Pencil, label: `${tCommon("edit")} — ${product.name}`, onClick: () => setProductDialog(product) },
                    ...(canStockEdit
                      ? [
                          {
                            icon: Copy,
                            label: `${t("copyAction")} — ${product.name}`,
                            onClick: () =>
                              copyProductMutation.mutate(product.id, {
                                // The copy keeps the original name — open the
                                // form so it gets renamed right away.
                                onSuccess: (created) => setProductDialog(created),
                              }),
                          },
                          {
                            icon: GitMerge,
                            label: `${t("mergeAction")} — ${product.name}`,
                            onClick: () => setMergeTarget(product),
                          },
                        ]
                      : []),
                    {
                      icon: Trash2,
                      label: `${tCommon("remove")} — ${product.name}`,
                      onClick: () => setDeleteTarget({ entity: "products", id: product.id, name: product.name }),
                    },
                  ]}
                />
              );
            })}
          </MasterListShell>
        </TabsContent>

        <TabsContent value="locations" className="space-y-3">
          <div className="flex justify-end">
            <Button size="sm" onClick={() => setSimpleDialog({ kind: "locations", entity: null })}>
              <Plus className="size-4" aria-hidden />
              {t("create")}
            </Button>
          </div>
          <MasterListShell busy={locations === undefined} count={(locations ?? []).length} emptyLabel={t("locationsEmpty")}>
            {(locations ?? []).map((location) => (
              <EntityRow
                key={location.id}
                title={location.name}
                meta={location.is_freezer ? t("fieldIsFreezer") : null}
                actions={[
                  { icon: Pencil, label: `${tCommon("edit")} — ${location.name}`, onClick: () => setSimpleDialog({ kind: "locations", entity: location }) },
                  {
                    icon: Trash2,
                    label: `${tCommon("remove")} — ${location.name}`,
                    onClick: () => setDeleteTarget({ entity: "locations", id: location.id, name: location.name }),
                  },
                ]}
              />
            ))}
          </MasterListShell>
        </TabsContent>

        <TabsContent value="stores" className="space-y-3">
          <div className="flex justify-end">
            <Button size="sm" onClick={() => setSimpleDialog({ kind: "shopping_locations", entity: null })}>
              <Plus className="size-4" aria-hidden />
              {t("create")}
            </Button>
          </div>
          <MasterListShell busy={stores === undefined} count={(stores ?? []).length} emptyLabel={t("storesEmpty")}>
            {(stores ?? []).map((store) => (
              <EntityRow
                key={store.id}
                title={store.name}
                meta={null}
                actions={[
                  { icon: Pencil, label: `${tCommon("edit")} — ${store.name}`, onClick: () => setSimpleDialog({ kind: "shopping_locations", entity: store }) },
                  {
                    icon: Trash2,
                    label: `${tCommon("remove")} — ${store.name}`,
                    onClick: () => setDeleteTarget({ entity: "shopping_locations", id: store.id, name: store.name }),
                  },
                ]}
              />
            ))}
          </MasterListShell>
        </TabsContent>

        <TabsContent value="groups" className="space-y-3">
          <div className="flex justify-end">
            <Button size="sm" onClick={() => setSimpleDialog({ kind: "product_groups", entity: null })}>
              <Plus className="size-4" aria-hidden />
              {t("create")}
            </Button>
          </div>
          <MasterListShell busy={groups === undefined} count={(groups ?? []).length} emptyLabel={t("groupsEmpty")}>
            {(groups ?? []).map((group) => (
              <EntityRow
                key={group.id}
                title={group.name}
                meta={null}
                actions={[
                  { icon: Pencil, label: `${tCommon("edit")} — ${group.name}`, onClick: () => setSimpleDialog({ kind: "product_groups", entity: group }) },
                  {
                    icon: Trash2,
                    label: `${tCommon("remove")} — ${group.name}`,
                    onClick: () => setDeleteTarget({ entity: "product_groups", id: group.id, name: group.name }),
                  },
                ]}
              />
            ))}
          </MasterListShell>
        </TabsContent>

        <TabsContent value="units" className="space-y-3">
          <div className="flex justify-end">
            <Button size="sm" onClick={() => setSimpleDialog({ kind: "quantity_units", entity: null })}>
              <Plus className="size-4" aria-hidden />
              {t("create")}
            </Button>
          </div>
          <MasterListShell busy={units === undefined} count={(units ?? []).length} emptyLabel={t("unitsEmpty")}>
            {(units ?? []).map((unit) => (
              <EntityRow
                key={unit.id}
                title={unit.name}
                meta={unit.name_plural !== null && unit.name_plural !== unit.name ? unit.name_plural : null}
                actions={[
                  { icon: Pencil, label: `${tCommon("edit")} — ${unit.name}`, onClick: () => setSimpleDialog({ kind: "quantity_units", entity: unit }) },
                  {
                    icon: Trash2,
                    label: `${tCommon("remove")} — ${unit.name}`,
                    onClick: () => setDeleteTarget({ entity: "quantity_units", id: unit.id, name: unit.name }),
                  },
                ]}
              />
            ))}
          </MasterListShell>
        </TabsContent>

        <TabsContent value="sections" className="space-y-3">
          <div className="flex justify-end">
            <Button size="sm" onClick={() => setEntityDialog(null)}>
              <Plus className="size-4" aria-hidden />
              {t("create")}
            </Button>
          </div>
          <MasterListShell busy={userentities === undefined} count={(userentities ?? []).length} emptyLabel={t("sectionsEmpty")}>
            {(userentities ?? []).map((entity) => (
              <EntityRow
                key={entity.id}
                title={entity.caption}
                meta={
                  <span className="flex items-center gap-2">
                    <AssetIcon cssClass={entity.icon_css_class} className="size-3.5" />
                    {entity.show_in_sidebar_menu === true && (
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[11px]">{t("sectionShowInSidebarBadge")}</span>
                    )}
                    {isJournalEntity(entity) && (
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[11px]">{tAssets("journalBadge")}</span>
                    )}
                  </span>
                }
                actions={[
                  { icon: Pencil, label: `${tCommon("edit")} — ${entity.caption}`, onClick: () => setEntityDialog(entity) },
                  {
                    icon: Trash2,
                    label: `${tCommon("remove")} — ${entity.caption}`,
                    onClick: () => setDeleteEntityTarget(entity),
                  },
                ]}
              />
            ))}
          </MasterListShell>
        </TabsContent>

        <TabsContent value="fields" className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <LabeledSelect
              label={t("entityForFields")}
              value={fieldsEntityKey}
              onChange={setFieldsEntityKey}
              options={fieldEntities.filter((item) => item.key !== "products").map((item) => ({ value: item.key, label: item.label }))}
              allLabel={t("tabProducts")}
            />
            <Button size="sm" onClick={() => setFieldDialog({ field: null })}>
              <Plus className="size-4" aria-hidden />
              {t("create")}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground" role="status">
            {t("fieldsFor", { entity: fieldsEntityLabel })}
          </p>
          <MasterListShell busy={fields === undefined} count={(fields ?? []).length} emptyLabel={t("fieldsEmpty")}>
            {(fields ?? []).map((field) => (
              <EntityRow
                key={field.id}
                title={field.caption}
                meta={
                  <span className="flex items-center gap-2">
                    <span className="text-[11px] uppercase tracking-wide text-muted-foreground/70">{field.type}</span>
                    {field.input_required === true && (
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[11px]">{t("fieldRequiredBadge")}</span>
                    )}
                  </span>
                }
                actions={[
                  { icon: Pencil, label: `${tCommon("edit")} — ${field.caption}`, onClick: () => setFieldDialog({ field }) },
                  {
                    icon: Trash2,
                    label: `${tCommon("remove")} — ${field.caption}`,
                    onClick: () => setDeleteFieldTarget(field),
                  },
                ]}
              />
            ))}
          </MasterListShell>
        </TabsContent>
    </Tabs>

      {productDialog !== undefined && (
        <ProductFormDialog
          product={productDialog}
          groups={groups ?? []}
          locations={locations ?? []}
          units={units ?? []}
          conversions={conversions ?? []}
          onClose={() => setProductDialog(undefined)}
        />
      )}

      {mergeTarget !== null && (
        <ProductMergeDialog
          product={mergeTarget}
          products={products ?? []}
          onClose={() => setMergeTarget(null)}
          onMerged={() => setMergeTarget(null)}
        />
      )}

      {simpleDialog !== null && (
        <SimpleEntityDialog
          kind={simpleDialog.kind}
          entity={simpleDialog.entity}
          onClose={() => setSimpleDialog(null)}
        />
      )}

      {entityDialog !== undefined && <UserentityDialog entity={entityDialog} onClose={() => setEntityDialog(undefined)} />}

      {fieldDialog !== null && (
        <UserfieldDialog entityKey={fieldsEntityKey} field={fieldDialog.field} onClose={() => setFieldDialog(null)} />
      )}

      {importOpen && (
        <ImportProductsDialog
          products={products ?? []}
          units={units ?? []}
          locations={locations ?? []}
          groups={groups ?? []}
          onClose={() => setImportOpen(false)}
        />
      )}

      {deleteEntityTarget !== null && (
        <DeleteConfirmDialog
          name={deleteEntityTarget.caption}
          title={tAssets("deleteEntityTitle", { name: deleteEntityTarget.caption })}
          hint={tAssets("deleteEntityHintJournal")}
          busy={deleteUserentity.isPending}
          onClose={() => setDeleteEntityTarget(null)}
          onConfirm={() => {
            deleteUserentity.mutate(deleteEntityTarget, { onSettled: () => setDeleteEntityTarget(null) });
          }}
        />
      )}

      {deleteFieldTarget !== null && (
        <DeleteConfirmDialog
          name={deleteFieldTarget.caption}
          busy={deleteUserfield.isPending}
          onClose={() => setDeleteFieldTarget(null)}
          onConfirm={() => {
            deleteUserfield.mutate(deleteFieldTarget.id, { onSettled: () => setDeleteFieldTarget(null) });
          }}
        />
      )}

      {deleteTarget !== null && (
        <DeleteConfirmDialog
          name={deleteTarget.name}
          busy={deleteMutationByEntity(deleteTarget.entity).isPending}
          onClose={() => setDeleteTarget(null)}
          onConfirm={() => {
            deleteMutationByEntity(deleteTarget.entity).mutate(deleteTarget.id, {
              onSettled: () => setDeleteTarget(null),
            });
          }}
        />
      )}
    </div>
  );
}

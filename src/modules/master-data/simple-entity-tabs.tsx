"use client";

/**
 * Табы простых сущностей справочников: места / магазины / группы / единицы
 * (разрез master-data-view.tsx, итерация #27). Редактирование и удаление
 * уходят наверх колбэками onEdit/onDelete.
 */

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { EntityRow, MasterListShell } from "./master-list-shell";
import type { SimpleEntityKind } from "./use-master-data";
import type { Location, ProductGroup, QuantityUnit, Store } from "@/lib/grocy/schemas/product";
import { Button } from "@/components/ui/button";
import { TabsContent } from "@/components/ui/tabs";

type Entity = Location | Store | ProductGroup | QuantityUnit;

export function SimpleEntityTabs({
  t,
  tCommon,
  locations,
  stores,
  groups,
  units,
  onEdit,
  onDelete,
}: {
  t: ReturnType<typeof useTranslations>;
  tCommon: ReturnType<typeof useTranslations>;
  locations: Location[] | undefined;
  stores: Store[] | undefined;
  groups: ProductGroup[] | undefined;
  units: QuantityUnit[] | undefined;
  onEdit: (kind: SimpleEntityKind, entity: Entity | null) => void;
  onDelete: (entity: SimpleEntityKind, id: number, name: string) => void;
}) {
  return (
    <>
        <TabsContent value="locations" className="space-y-3">
          <div className="flex justify-end">
            <Button size="sm" onClick={() => onEdit("locations", null)}>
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
                  { icon: Pencil, label: `${tCommon("edit")} — ${location.name}`, onClick: () => onEdit("locations", location) },
                  {
                    icon: Trash2,
                    label: `${tCommon("remove")} — ${location.name}`,
                    onClick: () => onDelete("locations", location.id, location.name),
                  },
                ]}
              />
            ))}
          </MasterListShell>
        </TabsContent>

        <TabsContent value="stores" className="space-y-3">
          <div className="flex justify-end">
            <Button size="sm" onClick={() => onEdit("shopping_locations", null)}>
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
                  { icon: Pencil, label: `${tCommon("edit")} — ${store.name}`, onClick: () => onEdit("shopping_locations", store) },
                  {
                    icon: Trash2,
                    label: `${tCommon("remove")} — ${store.name}`,
                    onClick: () => onDelete("shopping_locations", store.id, store.name),
                  },
                ]}
              />
            ))}
          </MasterListShell>
        </TabsContent>

        <TabsContent value="groups" className="space-y-3">
          <div className="flex justify-end">
            <Button size="sm" onClick={() => onEdit("product_groups", null)}>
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
                  { icon: Pencil, label: `${tCommon("edit")} — ${group.name}`, onClick: () => onEdit("product_groups", group) },
                  {
                    icon: Trash2,
                    label: `${tCommon("remove")} — ${group.name}`,
                    onClick: () => onDelete("product_groups", group.id, group.name),
                  },
                ]}
              />
            ))}
          </MasterListShell>
        </TabsContent>

        <TabsContent value="units" className="space-y-3">
          <div className="flex justify-end">
            <Button size="sm" onClick={() => onEdit("quantity_units", null)}>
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
                  { icon: Pencil, label: `${tCommon("edit")} — ${unit.name}`, onClick: () => onEdit("quantity_units", unit) },
                  {
                    icon: Trash2,
                    label: `${tCommon("remove")} — ${unit.name}`,
                    onClick: () => onDelete("quantity_units", unit.id, unit.name),
                  },
                ]}
              />
            ))}
          </MasterListShell>
        </TabsContent>
    </>
  );
}

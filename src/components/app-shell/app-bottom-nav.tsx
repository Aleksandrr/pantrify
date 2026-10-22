"use client";

import {
  BookOpen,
  CalendarDays,
  ChefHat,
  House,
  LayoutDashboard,
  Menu,
  Package,
  Plus,
  ScanBarcode,
  ShoppingBasket,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { TABBAR_POOL, tabItemAllowed, useTabbar, type TabView } from "./tabbar";
import { navKey, type View } from "./view-router";
import { usePermissions, useCanHousehold } from "@/modules/user/use-permissions";
import { AssetIcon } from "@/modules/assets/asset-icon";
import type { Userentity } from "@/lib/grocy/schemas/custom";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/** Icons for the assignable bottom bar pool (iteration #18): the scanner
 *  lost its fixed center FAB (audit A4) and became a regular slot item. */
const TAB_ICONS: Record<TabView, typeof Package> = {
  dashboard: LayoutDashboard,
  stock: Package,
  shopping: ShoppingBasket,
  recipes: ChefHat,
  household: House,
  calendar: CalendarDays,
  scanner: ScanBarcode,
  master: BookOpen,
};

/** One rendered bar button: either a pool view or a pinned custom asset
 *  section (iteration #20) — both get the pill active marker. */
type BottomNavItem =
  | { kind: "view"; view: TabView; icon: typeof Package; label: string }
  | { kind: "entity"; name: string; iconCssClass: string | null; label: string };

export function BottomNav({
  current,
  currentEntityName,
  entities,
  onNavigate,
  onOpenMore,
}: {
  current: View;
  currentEntityName: string | null;
  entities: Userentity[];
  onNavigate: (view: View, entityName?: string) => void;
  onOpenMore: () => void;
}) {
  const t = useTranslations("nav");
  const { can } = usePermissions();
  const canHousehold = useCanHousehold();
  const tabbar = useTabbar();
  const items: BottomNavItem[] = tabbar.flatMap((slot): BottomNavItem[] => {
    if (slot.startsWith("entity:")) {
      // A pinned section renders only while its userentity exists AND keeps
      // show_in_sidebar_menu (the same flag the sidebar and «Ещё» follow).
      const entity = entities.find(
        (item) => item.name === slot.slice("entity:".length) && item.show_in_sidebar_menu === true,
      );
      return entity === undefined
        ? []
        : [{ kind: "entity", name: entity.name, iconCssClass: entity.icon_css_class, label: entity.caption }];
    }
    const pool = TABBAR_POOL.find((item) => item.view === slot);
    if (pool === undefined || !tabItemAllowed(pool, can, canHousehold)) return [];
    return [{ kind: "view", view: pool.view, icon: TAB_ICONS[pool.view], label: t(navKey(pool.view)) }];
  });
  const isItemActive = (item: BottomNavItem): boolean =>
    item.kind === "view"
      ? navKey(current) === item.view
      : current === "assets" && currentEntityName === item.name;
  // «Ещё» is active whenever the open view/section is not one of the bar's own.
  const moreActive = !items.some(isItemActive);
  return (
    <nav
      aria-label={t("stock")}
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80 lg:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div
        className="grid items-end px-1.5"
        style={{ gridTemplateColumns: `repeat(${Math.max(items.length, 1) + 1}, minmax(0, 1fr))` }}
      >
        {items.map((item) => (
          <BottomTab key={item.kind === "view" ? item.view : `entity:${item.name}`} item={item} active={isItemActive(item)} onNavigate={onNavigate} />
        ))}
        <button
          type="button"
          onClick={onOpenMore}
          aria-current={moreActive ? "page" : undefined}
          aria-label={t("more")}
          className={cn(
            "flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-lg px-0.5 py-2 text-[10px] font-medium leading-none tracking-tight",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
            moreActive ? "text-primary" : "text-muted-foreground",
          )}
        >
          <span
            className={cn("flex size-7 items-center justify-center rounded-full transition-colors", moreActive && "bg-primary/15")}
            aria-hidden
          >
            <Menu className={cn("size-5 transition-colors", moreActive && "text-primary")} />
          </span>
          <span className="w-full truncate text-center">{t("more")}</span>
        </button>
      </div>
    </nav>
  );
}

function BottomTab({
  item,
  active,
  onNavigate,
}: {
  item: BottomNavItem;
  active: boolean;
  onNavigate: (view: View, entityName?: string) => void;
}) {
  const label = item.label;
  return (
    <button
      type="button"
      onClick={() =>
        item.kind === "view" ? onNavigate(item.view) : onNavigate("assets", item.name)
      }
      aria-current={active ? "page" : undefined}
      className={cn(
        // 10px + tight tracking so the longest pool label («Справочники»,
        // «Catalogs») fits a 5-slot bar even on 360px — the 0.17 audit's
        // «Покуп…» truncation must never come back. truncate stays as a
        // last-resort guard for hypothetical longer locales.
        "flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-lg px-0.5 py-2 text-[10px] font-medium leading-none tracking-tight",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        active ? "text-primary" : "text-muted-foreground",
      )}
    >
      {/* Active marker: a Material-style pill behind the icon — color alone
       * was too subtle on the 0.18 audit (plans/016 phase 3 leftover). */}
      <span
        className={cn("flex size-7 items-center justify-center rounded-full transition-colors", active && "bg-primary/15")}
        aria-hidden
      >
        {item.kind === "view" ? (
          <item.icon className={cn("size-5 shrink-0 transition-colors", active && "text-primary")} />
        ) : (
          <AssetIcon cssClass={item.iconCssClass} className={cn("size-5 shrink-0 transition-colors", active && "text-primary")} />
        )}
      </span>
      <span className="w-full truncate text-center">{label}</span>
    </button>
  );
}

/** Mobile «Ещё» overflow sheet (bottom-positioned dialog): every pool view
 *  that is NOT on the bottom bar right now (so assigning a slot reshuffles
 *  the sheet too), custom assets and creating a new asset type. The journal
 *  lives in the account menu (header avatar), like on desktop. Custom
 *  sections highlight only the OPEN one (mirrors the desktop sidebar's
 *  currentEntityName check). */
export function MoreSheet({
  open,
  onClose,
  current,
  entities,
  currentEntityName,
  onNavigate,
  onNewEntity,
}: {
  open: boolean;
  onClose: () => void;
  current: View;
  entities: Userentity[];
  currentEntityName: string | null;
  onNavigate: (view: View, entityName?: string) => void;
  onNewEntity: () => void;
}) {
  const t = useTranslations("nav");
  const { can } = usePermissions();
  const canHousehold = useCanHousehold();
  const tabbar = useTabbar();
  const sidebarEntities = entities.filter((entity) => entity.show_in_sidebar_menu === true);
  const overflowViews = TABBAR_POOL.filter(
    (item) => !tabbar.includes(item.view) && tabItemAllowed(item, can, canHousehold),
  );
  const go = (view: View, entityName?: string): void => {
    onClose();
    onNavigate(view, entityName);
  };
  return (
    <Dialog open={open} onOpenChange={(next) => (!next ? onClose() : undefined)}>
      <DialogContent
        showCloseButton={false}
        className="rounded-b-none rounded-t-2xl border-t sm:top-auto sm:bottom-0 sm:max-w-md sm:translate-y-0 sm:rounded-b-none sm:rounded-t-2xl"
        bodyClassName="gap-0 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]"
      >
        <div className="mx-auto mb-3 hidden h-1 w-10 rounded-full bg-muted sm:block" aria-hidden />
        {overflowViews.length > 0 && (
          <ul className="max-h-[70dvh] space-y-0.5 overflow-y-auto">
            {overflowViews.map(({ view }) => {
              const Icon = TAB_ICONS[view];
              const active = navKey(current) === view;
              return (
                <li key={view}>
                  <button
                    type="button"
                    onClick={() => go(view)}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                      active ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                    )}
                  >
                    <Icon className="size-4.5" aria-hidden />
                    {t(navKey(view))}
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {can("MASTER_DATA_EDIT") && sidebarEntities.length > 0 && (
          <>
            <p className="mt-3 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/70">
              {t("assets")}
            </p>
            <ul className="mt-1 max-h-[40dvh] space-y-0.5 overflow-y-auto">
              {sidebarEntities.map((entity) => {
                const active = current === "assets" && currentEntityName === entity.name;
                return (
                  <li key={entity.id}>
                    <button
                      type="button"
                      onClick={() => go("assets", entity.name)}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                        active ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                      )}
                    >
                      <AssetIcon cssClass={entity.icon_css_class} className={cn("size-4.5", active && "text-primary")} />
                      <span className="truncate">{entity.caption}</span>
                    </button>
                  </li>
                );
              })}
              <li>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNewEntity();
                  }}
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium text-primary transition-colors hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <span className="flex size-4.5 items-center justify-center rounded-full border border-dashed border-primary/60">
                    <Plus className="size-3" aria-hidden />
                  </span>
                  {t("newEntity")}
                </button>
              </li>
            </ul>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

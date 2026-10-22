"use client";

/**
 * Примитивы списков справочников (разрез master-data-view.tsx, итерация #27):
 * EntityRow — строка с действиями, TabCount — бейдж счётчика,
 * MasterListShell — скелетон/пустое состояние/список.
 */

import { Pencil } from "lucide-react";
import { EmptyCatalogIllustration } from "@/components/illustrations/illustrations";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export interface RowAction {
  icon: typeof Pencil;
  label: string;
  onClick: () => void;
}

export function EntityRow({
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
export function TabCount({ value }: { value: number }) {
  return (
    <span className="ml-1.5 rounded-full bg-muted px-1.5 text-[11px] font-medium leading-4 tabular-nums text-muted-foreground">
      {value}
    </span>
  );
}

export function MasterListShell({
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

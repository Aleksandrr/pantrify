"use client";

/**
 * Карточки-примитивы дашборда (разрез dashboard-view.tsx, итерация #27):
 * строгая линейка — одинаковая высота, размеры sm (1×1) / wide (2×1).
 */

import { Wallet } from "lucide-react";
import type { WidgetSize } from "./dashboard-settings";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

// ── card primitives: strict ruler — same height everywhere ─────────────────

export function WidgetCard({
  label,
  value,
  sub,
  icon: Icon,
  tone = "default",
  onClick,
  span,
  children,
  loading,
}: {
  label: string;
  value?: string;
  sub?: string;
  icon: typeof Wallet;
  tone?: "default" | "warning" | "destructive" | "success";
  /** Optional since iteration #39: a widget with its own inner controls
   *  (store chips, breakdown rows) is a plain container — nested buttons
   *  inside a button would be invalid HTML. */
  onClick?: () => void;
  span: WidgetSize;
  children?: React.ReactNode;
  loading?: boolean;
}) {
  const className = cn(
    // Adaptive height (iteration #16, audit C1): min-h instead of a fixed
    // h-32 so two-line labels grow the card instead of being cut with an
    // ellipsis; grid rows keep equal heights within a row.
    "group flex min-h-32 w-full flex-col justify-between gap-2 rounded-xl border bg-card p-4 text-left transition-colors",
    "hover:border-ring/40 hover:bg-muted/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
    span === "wide" && "col-span-2",
  );
  const body = (
    <>
      <span className="flex items-center justify-between gap-2">
        <span
          className={cn(
            "flex size-8 shrink-0 items-center justify-center rounded-full",
            tone === "default" && "bg-primary/10 text-primary",
            tone === "success" && "bg-success/10 text-success",
            tone === "warning" && "bg-warning/15 text-warning",
            tone === "destructive" && "bg-destructive/10 text-destructive",
          )}
          aria-hidden
        >
          <Icon className="size-4" />
        </span>
        <span className="break-words text-right text-xs font-medium leading-snug line-clamp-2 text-muted-foreground group-hover:text-foreground">{label}</span>
      </span>
      {children ?? (
        <span className="flex min-w-0 flex-col gap-0.5">
          <span
            className={cn(
              "truncate text-2xl font-semibold leading-none tabular-nums",
              tone === "warning" && "text-warning",
              tone === "destructive" && "text-destructive",
              tone === "success" && "text-success",
            )}
          >
            {loading ? <Skeleton className="h-7 w-14" /> : (value ?? "—")}
          </span>
          {sub !== undefined && !loading && (
            <span className="break-words text-[11px] leading-snug line-clamp-2 text-muted-foreground">{sub}</span>
          )}
        </span>
      )}
    </>
  );
  if (onClick === undefined) {
    return <div className={className}>{body}</div>;
  }
  return (
    <button type="button" onClick={onClick} className={className}>
      {body}
    </button>
  );
}

/** Wide-widget inline list row (meal plan / today). */
export function WidgetRow({ icon: Icon, text, strong }: { icon: typeof Wallet; text: string; strong?: boolean }) {
  return (
    <span className="flex min-w-0 items-center gap-2 text-sm">
      <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      <span className={cn("truncate", strong ? "font-medium" : "text-muted-foreground")}>{text}</span>
    </span>
  );
}

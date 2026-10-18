"use client";

import { CloudUpload, RefreshCw, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useOfflineQueue } from "./use-offline-queue";
import type { QueueItem } from "./queue-types";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Settings section: inspect, retry and discard queued offline operations. */
export function PendingOperations() {
  const t = useTranslations("queue");
  const { items, syncNow, discard, discardAll, isSyncing, pendingCount } = useOfflineQueue();

  if (pendingCount === 0) return null;

  return (
    <section className="space-y-3 rounded-xl border bg-card p-4" aria-label={t("title")}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <CloudUpload className="size-4 text-muted-foreground" aria-hidden />
          {t("title")} · {pendingCount}
        </h2>
        <div className="flex gap-1">
          <Button size="sm" variant="outline" onClick={() => void syncNow()} disabled={isSyncing}>
            <RefreshCw className={cn("size-4", isSyncing && "animate-spin")} aria-hidden />
            {t("retryAll")}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => void discardAll()} disabled={isSyncing}>
            <Trash2 className="size-4" aria-hidden />
            {t("discardAll")}
          </Button>
        </div>
      </div>
      <ul className="max-h-72 space-y-1.5 overflow-y-auto" aria-live="polite">
        {items.map((item) => (
          <PendingRow key={item.id} item={item} onDiscard={() => void discard(item.id)} busy={isSyncing} />
        ))}
      </ul>
    </section>
  );
}

function PendingRow({ item, onDiscard, busy }: { item: QueueItem; onDiscard: () => void; busy: boolean }) {
  const t = useTranslations("queue");
  const label = queueOpLabelKey(item.op.kind);
  return (
    <li className="flex items-center gap-3 rounded-lg border bg-background/60 px-3 py-2">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">
          {t(label)}
          {item.productName !== null && item.productName.length > 0 && ` — ${item.productName}`}
        </p>
        {item.attempts > 0 && item.lastError !== null && (
          <p className="truncate text-xs text-destructive" title={item.lastError}>
            {t("attempts", { count: item.attempts })} · {t("lastError", { message: item.lastError })}
          </p>
        )}
      </div>
      <Button size="sm" variant="ghost" onClick={onDiscard} disabled={busy} aria-label={t("discard")}>
        <Trash2 className="size-4" aria-hidden />
      </Button>
    </li>
  );
}

function queueOpLabelKey(
  kind: QueueItem["op"]["kind"],
):
  | "opStockAdd"
  | "opStockConsume"
  | "opStockInventory"
  | "opStockOpen"
  | "opStockTransfer"
  | "opShoppingAdd"
  | "opShoppingSetDone"
  | "opShoppingRemove"
  | "opShoppingSetAmount"
  | "opShoppingClearDone"
  | "opShoppingAddMissing"
  | "opRecipeConsume"
  | "opChoreExecute"
  | "opBatteryCharge"
  | "opTaskComplete"
  | "opTaskUndo" {
  switch (kind) {
    case "stock.add":
      return "opStockAdd";
    case "stock.consume":
      return "opStockConsume";
    case "stock.inventory":
      return "opStockInventory";
    case "stock.open":
      return "opStockOpen";
    case "stock.transfer":
      return "opStockTransfer";
    case "shopping.add":
      return "opShoppingAdd";
    case "shopping.setDone":
      return "opShoppingSetDone";
    case "shopping.remove":
      return "opShoppingRemove";
    case "shopping.setAmount":
      return "opShoppingSetAmount";
    case "shopping.clearDone":
      return "opShoppingClearDone";
    case "shopping.addMissing":
      return "opShoppingAddMissing";
    case "recipe.consume":
      return "opRecipeConsume";
    case "chore.execute":
      return "opChoreExecute";
    case "battery.charge":
      return "opBatteryCharge";
    case "task.complete":
      return "opTaskComplete";
    case "task.undo":
      return "opTaskUndo";
  }
}

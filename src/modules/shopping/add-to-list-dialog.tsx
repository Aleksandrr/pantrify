"use client";

import { Check, Loader2, Plus, ShoppingBasket } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useCreateShoppingList, useShoppingLists } from "@/modules/shopping/use-shopping";
import { translateGrocyError } from "@/lib/grocy/errors";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * "Add to shopping list…" target picker (feedback iteration #23): the product
 * page used to silently add to the FIRST list. Now it opens a picker — one
 * tap on a list, or create a new one inline (input + Enter) without leaving
 * the dialog. The new list is created first, then the item lands in it.
 */
export function AddToListDialog({
  productName,
  onPick,
  onClose,
}: {
  productName: string;
  /** Receives the chosen list id (existing or freshly created). */
  onPick: (listId: number, listName: string) => void;
  onClose: () => void;
}) {
  const t = useTranslations("shopping");
  const tCommon = useTranslations("common");
  const { data: lists, isLoading } = useShoppingLists();
  const createList = useCreateShoppingList();
  const [selected, setSelected] = useState<number | null>(null);
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);

  const commitNewList = (): void => {
    const name = newName.trim();
    if (name.length === 0 || createList.isPending) return;
    setCreating(true);
    createList.mutate(
      { name },
      {
        onSuccess: (created) => {
          // The owner adds the item itself — one clear responsibility chain.
          onPick(created.created_object_id, name);
        },
        onSettled: () => setCreating(false),
      },
    );
  };

  const busy = creating || createList.isPending;

  return (
    <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShoppingBasket className="size-5 text-primary" aria-hidden />
            {t("addToListTitle")}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">{t("addToListFor", { product: productName })}</p>

          <div className="space-y-1.5" role="radiogroup" aria-label={t("addToListTitle")}>
            {isLoading &&
              Array.from({ length: 3 }, (_, index) => (
                <div key={index} className="h-11 animate-pulse rounded-lg bg-muted/40" aria-hidden />
              ))}
            {(lists ?? []).map((list) => (
              <button
                key={list.id}
                type="button"
                role="radio"
                aria-checked={selected === list.id}
                onClick={() => setSelected(list.id)}
                className={cn(
                  "flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left text-sm font-medium transition-colors",
                  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  selected === list.id
                    ? "border-primary/40 bg-primary/10 text-primary"
                    : "hover:bg-muted/50",
                )}
              >
                <span
                  className={cn(
                    "flex size-5 shrink-0 items-center justify-center rounded-full border",
                    selected === list.id ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/30",
                  )}
                  aria-hidden
                >
                  {selected === list.id && <Check className="size-3" />}
                </span>
                <span className="min-w-0 flex-1 truncate">{list.name}</span>
              </button>
            ))}
          </div>

          {/* Inline creation: no detour into the shopping view. */}
          <div className="flex items-center gap-1.5 rounded-lg border border-dashed p-2">
            <Input
              value={newName}
              placeholder={t("addToListNewPlaceholder")}
              aria-label={t("addToListNew")}
              disabled={busy}
              onChange={(event) => setNewName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  commitNewList();
                }
              }}
              className="h-9"
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="size-9 shrink-0"
              aria-label={t("addToListNew")}
              disabled={busy || newName.trim().length === 0}
              onClick={commitNewList}
            >
              {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Plus className="size-4" aria-hidden />}
            </Button>
          </div>

          {createList.isError && (
            <p className="text-sm text-destructive" role="alert">
              {translateGrocyError(createList.error, tCommon)}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            {tCommon("cancel")}
          </Button>
          <Button
            type="button"
            disabled={selected === null}
            onClick={() => {
              const list = (lists ?? []).find((item) => item.id === selected);
              if (list === undefined) return;
              onPick(list.id, list.name);
            }}
          >
            {t("addToListConfirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

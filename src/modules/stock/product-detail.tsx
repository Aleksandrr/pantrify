"use client";

import { ArrowLeft, ArrowLeftRight, ClipboardList, Minus, PackageOpen, Plus, ShoppingBasket } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useCurrency, useLocations, useProductGroups, useQuantityUnits, useStockProduct, useStockProductEntries, usePriceHistory } from "./use-stock";
import { useAddShoppingItem } from "@/modules/shopping/use-shopping";
import { AddToListDialog } from "@/modules/shopping/add-to-list-dialog";
import { useProductObject } from "@/modules/master-data/use-master-data";
import { useEntityUserfields } from "@/modules/master-data/use-custom-data";
import { ConsumeDialog, InventoryDialog, OpenDialog, PurchaseDialog, TransferDialog } from "./stock-dialogs";
import { usePermissions } from "@/modules/user/use-permissions";
import { DueBadge, ValueText } from "./stock-ui";
import { isNeverDue } from "@/lib/stock-logic";
import { formatAmount, formatPrice, formatShortDate } from "@/lib/format";
import { translateGrocyError } from "@/lib/grocy/errors";
import { grocyPictureUrl } from "@/lib/grocy/file-url";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type ActionKind = "purchase" | "consume" | "inventory" | "transfer" | "open";

interface ProductDetailProps {
  productId: number;
  onBack: () => void;
}

export function ProductDetail({ productId, onBack }: ProductDetailProps) {
  const t = useTranslations("product");
  const tStock = useTranslations("stock");
  const tD = useTranslations("dialogs");
  const { can } = usePermissions();
  const tCommon = useTranslations("common");
  const currency = useCurrency();
  const { data: product, isLoading, isError, error, refetch } = useStockProduct(productId);
  const { data: entries } = useStockProductEntries(productId);
  // Price history (iteration #25): purchases over time — the section stays
  // hidden until the first priced purchase exists (no empty essays).
  const { data: priceHistory } = usePriceHistory(productId);
  const { data: locations } = useLocations();
  const { data: groups } = useProductGroups();
  const { data: quantityUnits } = useQuantityUnits();
  const { data: productObject } = useProductObject(productId);
  const { data: productUserfields } = useEntityUserfields("products");
  const addToShoppingList = useAddShoppingItem();
  const [action, setAction] = useState<ActionKind | null>(null);
  // «В список покупок…» (итерация #23): не первый попавшийся список, а
  // выбор в модалке — существующий или новый (инлайн, без переходов).
  const [pickListOpen, setPickListOpen] = useState(false);

  const quName = (id: number | null): string => {
    if (id === null) return "";
    const qu = (quantityUnits ?? []).find((unit) => unit.id === id);
    return qu?.name ?? "";
  };
  const locationName = (id: number | null): string => {
    if (id === null) return "—";
    const loc = (locations ?? []).find((item) => item.id === id);
    return loc?.name ?? "—";
  };
  const groupName = (id: number | null): string => {
    if (id === null) return "—";
    const group = (groups ?? []).find((item) => item.id === id);
    return group?.name ?? "—";
  };

  if (isError) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" size="sm" onClick={onBack} className="-ml-2">
          <ArrowLeft className="mr-1 size-4" aria-hidden />
          {tStock("title")}
        </Button>
        <Alert variant="destructive">
          <AlertTitle>{tCommon("error")}</AlertTitle>
          <AlertDescription className="flex items-center gap-3">
            <span>{translateGrocyError(error, tCommon)}</span>
            <Button size="sm" variant="outline" onClick={() => void refetch()}>
              {tCommon("retry")}
            </Button>
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  if (isLoading || !product) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  const p = product.product;
  const canOpen = !p.disable_open && product.stock_amount > product.stock_amount_opened;

  const addToList = (listId: number): void => {
    addToShoppingList.mutate({
      listId,
      productId: p.id,
      amount: 1,
      quId: p.qu_id_purchase,
      note: null,
      productName: p.name,
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" onClick={onBack} aria-label={tStock("title")}>
          <ArrowLeft className="size-5" aria-hidden />
        </Button>
        <h2 className="min-w-0 flex-1 truncate text-xl font-bold">{p.name}</h2>
        <span className="shrink-0 rounded-full bg-primary/10 px-3 py-1 text-sm font-bold tabular-nums text-primary">
          {formatAmount(product.stock_amount)}{" "}
          <span className="font-normal">{quName(p.qu_id_stock)}</span>
        </span>
      </div>

      {product.stock_amount_opened > 0 && (
        <p className="text-sm text-muted-foreground">
          {tStock("opened")}: {formatAmount(product.stock_amount_opened)}
        </p>
      )}

      <div className="flex flex-wrap gap-2" role="toolbar" aria-label={tCommon("done")}>
        {can("STOCK_PURCHASE") && (
          <Button onClick={() => setAction("purchase")}>
            <Plus className="mr-1.5 size-4" aria-hidden />
            {tD("purchaseTitle")}
          </Button>
        )}
        {can("STOCK_CONSUME") && (
          <Button variant="outline" onClick={() => setAction("consume")}>
            <Minus className="mr-1.5 size-4" aria-hidden />
            {tD("consumeTitle")}
          </Button>
        )}
        {can("STOCK_INVENTORY") && (
          <Button variant="outline" onClick={() => setAction("inventory")}>
            <ClipboardList className="mr-1.5 size-4" aria-hidden />
            {tD("inventoryTitle")}
          </Button>
        )}
        {can("STOCK_TRANSFER") && (
          <Button variant="outline" onClick={() => setAction("transfer")}>
            <ArrowLeftRight className="mr-1.5 size-4" aria-hidden />
            {tD("transferTitle")}
          </Button>
        )}
        {can("STOCK_OPEN") && (
          <Button variant="outline" onClick={() => setAction("open")} disabled={!canOpen}>
            <PackageOpen className="mr-1.5 size-4" aria-hidden />
            {tD("openTitle")}
          </Button>
        )}
        {can("SHOPPINGLIST_ITEMS_ADD") && (
          <Button variant="outline" onClick={() => setPickListOpen(true)} disabled={addToShoppingList.isPending}>
            <ShoppingBasket className="mr-1.5 size-4" aria-hidden />
            {t("addToList")}
          </Button>
        )}
      </div>

      {pickListOpen && (
        <AddToListDialog
          productName={p.name}
          onClose={() => setPickListOpen(false)}
          onPick={(listId) => {
            setPickListOpen(false);
            addToList(listId);
          }}
        />
      )}

      <div className="flex items-start gap-4">
        {p.picture_file_name !== null && p.picture_file_name.length > 0 && (
          <img
            src={grocyPictureUrl("productpictures", p.picture_file_name, 400)}
            alt={p.name}
            className="size-20 shrink-0 rounded-xl border object-cover"
            onError={(event) => {
              event.currentTarget.style.display = "none";
            }}
          />
        )}
        <dl className="grid min-w-0 flex-1 grid-cols-2 gap-x-4 gap-y-3 rounded-xl border bg-card p-4 sm:grid-cols-3">
          <InfoRow label={t("currentStock")} value={`${formatAmount(product.stock_amount)} ${quName(p.qu_id_stock)}`} />
          <InfoRow label={t("location")} value={locationName(p.location_id)} />
          <InfoRow label={t("group")} value={groupName(p.product_group_id)} />
          <InfoRow label={t("minStock")} value={formatAmount(p.min_stock_amount)} />
          <InfoRow label={t("quStock")} value={quName(p.qu_id_stock)} />
          <InfoRow label={t("quPurchase")} value={quName(p.qu_id_purchase)} />
          {p.calories !== null && <InfoRow label={t("calories")} value={formatAmount(p.calories)} />}
          <InfoRow label={t("avgPrice")} value={product.avg_price !== null ? formatPrice(product.avg_price, currency) : "—"} />
          <InfoRow label={t("lastPrice")} value={product.last_price !== null ? formatPrice(product.last_price, currency) : "—"} />
          {(productUserfields ?? []).map((field) => {
            const raw = productObject?.userfields?.[field.name];
            if (raw === undefined || raw === null) return null;
            const value = field.type === "checkbox" ? (String(raw) === "1" ? tCommon("yes") : tCommon("no")) : String(raw);
            if (value.length === 0) return null;
            return <InfoRow key={field.id} label={field.caption} value={value} />;
          })}
        </dl>
      </div>

      <section aria-label={t("stockEntries")}>
        <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          {t("stockEntries")}
        </h3>
        {(entries ?? []).length === 0 ? (
          <p className="rounded-xl border border-dashed py-8 text-center text-sm text-muted-foreground">
            {t("notInStock")}
          </p>
        ) : (
          <div className="overflow-hidden rounded-xl border">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50 hover:bg-muted/50">
                  <TableHead className="pl-4">{t("entryDue")}</TableHead>
                  <TableHead className="text-right">{t("entryAmount")}</TableHead>
                  <TableHead>{t("entryPrice")}</TableHead>
                  <TableHead className="pr-4">{t("entryPurchased")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(entries ?? []).map((entry) => (
                  <TableRow key={entry.id}>
                    <TableCell className="pl-4">
                      {isNeverDue(entry.best_before_date, entry.due_type ?? 1) ? (
                        <span className="text-xs text-muted-foreground">{tStock("neverExpires")}</span>
                      ) : (
                        <DueBadge status="ok" date={entry.best_before_date} />
                      )}
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {formatAmount(entry.amount)}
                      {entry.open && (
                        <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                          {tStock("opened")}
                        </span>
                      )}
                    </TableCell>
                    <TableCell>
                      <ValueText value={entry.price} currency={currency} />
                    </TableCell>
                    <TableCell className="pr-4 text-muted-foreground">
                      {entry.purchased_date !== null ? formatShortDate(entry.purchased_date) : "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </section>

      {priceHistory !== undefined && priceHistory.length > 0 && (
        <section aria-label={t("priceHistory")}>
          <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            {t("priceHistory")}
          </h3>
          <div className="overflow-hidden rounded-xl border">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50 hover:bg-muted/50">
                  <TableHead className="pl-4">{t("phDate")}</TableHead>
                  <TableHead className="text-right">{t("phPrice")}</TableHead>
                  <TableHead className="pr-4">{t("phStore")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {[...priceHistory]
                  .sort((a, b) => b.date.localeCompare(a.date))
                  .map((entry) => (
                    <TableRow key={`${entry.date}-${entry.price ?? ""}`}>
                      <TableCell className="pl-4 tabular-nums text-muted-foreground">
                        {formatShortDate(entry.date)}
                      </TableCell>
                      <TableCell className="text-right">
                        <ValueText value={entry.price} currency={currency} />
                      </TableCell>
                      <TableCell className="pr-4">{entry.shopping_location?.name ?? "—"}</TableCell>
                    </TableRow>
                  ))}
              </TableBody>
            </Table>
          </div>
        </section>
      )}

      {action === "purchase" && <PurchaseDialog product={product} onClose={() => setAction(null)} />}
      {action === "consume" && <ConsumeDialog product={product} onClose={() => setAction(null)} />}
      {action === "inventory" && <InventoryDialog product={product} onClose={() => setAction(null)} />}
      {action === "transfer" && <TransferDialog product={product} onClose={() => setAction(null)} />}
      {action === "open" && <OpenDialog product={product} onClose={() => setAction(null)} />}
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 truncate text-sm font-medium tabular-nums">{value}</dd>
    </div>
  );
}

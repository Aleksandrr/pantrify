"use client";

import { ArrowLeft, ChevronDown, History, MessageSquare, Pencil, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { AssetDeleteDialog } from "./asset-dialogs";
import { AssetIcon } from "./asset-icon";
import { QrLabelButton } from "./qr-label";
import { useJournalEntries, useTransitionStatus } from "./use-lifecycle";
import { findStatusField, isInactiveStatus, recordTitle } from "./lifecycle-logic";
import { formatUserfieldValue } from "@/modules/master-data/userfield-controls";
import { useCurrentUser, userDisplayName } from "@/modules/user/use-current-user";
import { usePermissions } from "@/modules/user/use-permissions";
import { formatDateTime } from "@/lib/format";
import { useCurrency } from "@/modules/stock/use-stock";
import { cn } from "@/lib/utils";
import {
  parseFileValue,
  parseLinkValue,
  splitChecklistValue,
  userfieldOptions,
  type Userentity,
  type Userfield,
  type UserobjectRow,
} from "@/lib/grocy/schemas/custom";
import { grocyFileUrl } from "@/lib/grocy/file-url";
import { isSafeHref } from "@/lib/safe-href";
import { translateGrocyError } from "@/lib/grocy/errors";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

/**
 * Record detail page (moved out of asset-view, iteration #14): rich values
 * plus the lifecycle layer — the status badge with one-click transitions
 * («with a comment…» opens a small dialog) and the change-history timeline
 * from the hidden journal entity.
 */

// recordTitle lives in lifecycle-logic since iteration #15; re-exported here
// for the existing importers.
export { recordTitle } from "./lifecycle-logic";

/** Field types that read better on a full row of the record card (iteration
 *  #63): multi-line prose, chip runs, files/images with previews — the same
 *  intent as the dialog's WIDE_FIELD_TYPES (asset-dialogs.tsx), plus the
 *  checklist whose wrapped chips want the width. */
const WIDE_DETAIL_FIELD_TYPES = new Set(["text-multi-line", "preset-checklist", "file", "image"]);

/** Rich read-only value for the record detail page. Iteration #64: money
 *  fields render with the currency sign (system_config.CURRENCY through
 *  useCurrency + formatPrice) — «Стоимость: 1 250,00 ₽» instead of a bare
 *  number; every other type is unchanged. */
function AssetValue({ field, value }: { field: Userfield; value: string }) {
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const currency = useCurrency();
  if (value.length === 0) return <span className="text-muted-foreground">—</span>;
  if (field.type === "checkbox") {
    // Iteration #65: a non-binary legacy value (a type change left «3500.5»
    // in a checkbox field) renders as the raw string — «Нет» would lie
    // about what is actually stored.
    if (value !== "1" && value !== "0") {
      return <span className="break-words font-medium">{value}</span>;
    }
    // Iteration #63: a binary value renders as a pill, not bare text — «Да»
    // carries the success tone (the recipes/dashboard pill pattern), «Нет»
    // stays neutral on the card background so it is visible inside a tile.
    return value === "1" ? (
      <span className="inline-flex items-center rounded-full bg-success/10 px-2.5 py-0.5 text-xs font-medium text-success">
        {tCommon("yes")}
      </span>
    ) : (
      <span className="inline-flex items-center rounded-full border bg-background px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
        {tCommon("no")}
      </span>
    );
  }
  if (field.type === "preset-checklist") {
    const selected = splitChecklistValue(value);
    if (selected.length === 0) return <span className="text-muted-foreground">—</span>;
    return (
      <span className="flex flex-wrap gap-1">
        {selected.map((item) => (
          <span key={item} className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
            {item}
          </span>
        ))}
      </span>
    );
  }
  if (field.type === "link" || field.type === "link-with-title") {
    const link = parseLinkValue(value);
    const href = link.link;
    const label = field.type === "link-with-title" && link.title.length > 0 ? link.title : href;
    if (href.length === 0) return <span className="text-muted-foreground">—</span>;
    // Iteration #67: stored values are untrusted (hand edits, XLSX/CSV
    // import) — a javascript:/data: "link" renders as inert text instead of
    // a live XSS anchor (PAT javascript-URI; see lib/safe-href).
    if (!isSafeHref(href)) {
      return <span className="break-words font-medium">{label}</span>;
    }
    return (
      <a
        href={href}
        target="_blank"
        rel="noreferrer noopener"
        className="font-medium text-primary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        {label}
      </a>
    );
  }
  if (field.type === "file" || field.type === "image") {
    const file = parseFileValue(value);
    // Iteration #65: unparseable storage (a type change left prose here)
    // shows the raw string — the value must not disappear behind «—».
    if (file === null) return <span className="break-words font-medium">{value}</span>;
    return (
      <span className="flex items-center gap-2">
        {field.type === "image" && (
          <img
            src={grocyFileUrl("userfiles", file.storedName)}
            alt=""
            className="size-12 shrink-0 rounded-lg border object-cover"
          />
        )}
        <a
          href={grocyFileUrl("userfiles", file.storedName)}
          target="_blank"
          rel="noreferrer noopener"
          className="min-w-0 font-medium text-primary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <span className="break-words">{file.displayName}</span>
        </a>
      </span>
    );
  }
  // tabular-nums (money only) — sums align digit-to-digit in the tile grid.
  return (
    <span className={cn("font-medium", field.type === "number-currency" && "tabular-nums")}>
      {formatUserfieldValue(field, value, { currency, locale })}
    </span>
  );
}

export function RecordDetail({
  entity,
  row,
  fields,
  journal,
  onBack,
  onEdit,
}: {
  entity: Userentity;
  row: UserobjectRow;
  fields: Userfield[];
  journal: Userentity | null;
  onBack: () => void;
  onEdit: () => void;
}) {
  const t = useTranslations("assets");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const { can } = usePermissions();
  const canEdit = can("MASTER_DATA_EDIT");
  const [deleteOpen, setDeleteOpen] = useState(false);
  // Iteration #39: the change history moves behind an explicit «История»
  // button (opens a dialog) instead of an always-inline section — the card
  // stays compact, the journal is still one click away.
  const [historyOpen, setHistoryOpen] = useState(false);
  const [commentOpen, setCommentOpen] = useState(false);
  const [commentTarget, setCommentTarget] = useState("");
  const [comment, setComment] = useState("");
  const transition = useTransitionStatus();
  const { data: user } = useCurrentUser();
  const entries = useJournalEntries(journal, row.id);

  const columns = useMemo(() => fields.filter((field) => field.show_as_column_in_tables === true), [fields]);
  const title = recordTitle(columns, row, (id) => t("recordFallbackTitle", { id }));
  const statusField = useMemo(() => findStatusField(fields), [fields]);
  const statusOptions = statusField !== null ? userfieldOptions(statusField) : [];
  const currentStatus = statusField !== null ? row.values[statusField.name] ?? "" : "";

  const applyStatus = (next: string, commentText: string): void => {
    if (statusField === null || transition.isPending || next.length === 0 || next === currentStatus) return;
    transition.mutate({
      section: entity,
      statusFieldName: statusField.name,
      recordId: row.id,
      current: currentStatus,
      next,
      comment: commentText,
      author: user !== null && user !== undefined ? userDisplayName(user) : "",
      journal,
    });
  };

  return (
    <div className="space-y-4">
      <Button variant="ghost" size="sm" className="-ml-2" onClick={onBack}>
        <ArrowLeft className="size-4" aria-hidden />
        {t("backToList", { entity: entity.caption })}
      </Button>

      {/* Iteration #63 («посимпатичнее»): the section icon in an accent tile
          anchors the header (the product-card pattern), the title grows to
          text-xl bold, and «Изменить» becomes the primary action — История /
          QR / Удалить stay quiet outline siblings. flex-wrap keeps the four
          actions stacking under the title at 360px instead of overflowing. */}
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="flex min-w-0 items-center gap-3.5">
          <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <AssetIcon cssClass={entity.icon_css_class} className="size-6" />
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-xl font-bold leading-tight">{title}</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {t("recordCreated", { when: formatDateTime(row.row_created_timestamp, locale) })}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap justify-end gap-1.5">
          {journal !== null && (
            <Button variant="outline" size="sm" onClick={() => setHistoryOpen(true)}>
              <History className="size-4" aria-hidden />
              {t("journalHistory")}
              {entries.length > 0 && (
                <span className="rounded-full bg-primary/10 px-1.5 text-[11px] font-medium tabular-nums text-primary">
                  {entries.length}
                </span>
              )}
            </Button>
          )}
          <QrLabelButton entity={entity} title={title} recordId={row.id} />
          {canEdit && (
            <Button size="sm" onClick={onEdit}>
              <Pencil className="size-4" aria-hidden />
              {tCommon("edit")}
            </Button>
          )}
          {canEdit && (
            <Button
              variant="outline"
              size="sm"
              className="text-destructive hover:text-destructive"
              onClick={() => setDeleteOpen(true)}
            >
              <Trash2 className="size-4" aria-hidden />
              {tCommon("remove")}
            </Button>
          )}
        </div>
      </div>

      {/* Iteration #63: the label-left/value-right ledger became a tile
          grid — 2 columns, same fields in the same order as the record dialog
          (#62), wide types on a full row; each tile: caption on top, value
          below. Tiles (bg-muted/40) separate fields on dark theme better than
          hairline borders did. The visible heading is gone — every tile
          carries its own caption, the section keeps an aria-label. */}
      <section className="rounded-xl border bg-card p-3" aria-label={t("recordFields")}>
        {fields.length === 0 ? (
          <p className="rounded-lg border border-dashed px-3 py-6 text-center text-sm text-muted-foreground">
            {t("fieldsEmpty")}
          </p>
        ) : (
          <dl className="grid grid-cols-2 gap-2">
            {fields.map((field) => {
              const value = row.values[field.name] ?? "";
              const isStatus = statusField !== null && field.id === statusField.id;
              return (
                <div
                  key={field.id}
                  className={cn(
                    "min-w-0 rounded-lg bg-muted/40 px-3 py-2.5",
                    WIDE_DETAIL_FIELD_TYPES.has(field.type) && "col-span-2",
                  )}
                >
                  <dt className="text-xs font-medium text-muted-foreground">{field.caption}</dt>
                  <dd className={cn("mt-1 text-sm", isStatus && "flex flex-wrap items-center gap-2")}>
                    {isStatus ? (
                      <>
                        <span
                          className={cn(
                            "rounded-full px-2.5 py-0.5 text-xs font-medium",
                            isInactiveStatus(currentStatus)
                              ? "bg-muted text-muted-foreground"
                              : "bg-primary/10 text-primary",
                          )}
                        >
                          {currentStatus.length > 0 ? currentStatus : "—"}
                        </span>
                        {canEdit && (
                          <DropdownMenu>
                            <DropdownMenuTrigger
                              aria-label={t("changeStatus")}
                              className="flex size-7 items-center justify-center rounded-md border bg-background text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                            >
                              <ChevronDown className="size-4" aria-hidden />
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-52">
                              {statusOptions
                                .filter((option) => option !== currentStatus)
                                .map((option) => (
                                  <DropdownMenuItem key={option} onSelect={() => applyStatus(option, "")}>
                                    {option}
                                  </DropdownMenuItem>
                                ))}
                              {statusOptions.length > 0 && (
                                <DropdownMenuSeparator />
                              )}
                              <DropdownMenuItem
                                onSelect={() => {
                                  setCommentTarget(
                                    statusOptions.find((option) => option !== currentStatus) ?? "",
                                  );
                                  setComment("");
                                  setCommentOpen(true);
                                }}
                              >
                                <MessageSquare className="size-4" aria-hidden />
                                {t("withComment")}
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                      </>
                    ) : (
                      <AssetValue field={field} value={value} />
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
        )}
      </section>

      {/* Iteration #39: journal timeline in a dialog (was an inline section):
          the same rows — moment, field (record-edit entries, #40), from → to,
          author, full-line comment. Empty sides render as «—». */}
      {historyOpen && (
        <Dialog open onOpenChange={(open) => (!open ? setHistoryOpen(false) : undefined)}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>{t("journalHistoryTitle", { title })}</DialogTitle>
            </DialogHeader>
            {entries.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("journalHistoryEmpty")}</p>
            ) : (
              <ol className="max-h-[55vh] space-y-2.5 overflow-y-auto">
                {entries.map((entry) => {
                  const field = entry.values["field"] ?? "";
                  const from = entry.values["from_status"] ?? "";
                  const to = entry.values["to_status"] ?? "";
                  const author = entry.values["author"] ?? "";
                  const comment = entry.values["comment"] ?? "";
                  return (
                    <li
                      key={entry.id}
                      className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 border-b pb-2.5 text-sm last:border-b-0 last:pb-0"
                    >
                      <span className="tabular-nums text-xs text-muted-foreground">
                        {formatDateTime(entry.row_created_timestamp, locale)}
                      </span>
                      <span className="font-medium">
                        {field.length > 0 && (
                          <span className="text-xs font-normal text-muted-foreground">{field}: </span>
                        )}
                        {from.length > 0 ? from : "—"} → {to.length > 0 ? to : "—"}
                      </span>
                      {author.length > 0 && (
                        <span className="text-xs text-muted-foreground">{author}</span>
                      )}
                      {comment.length > 0 && (
                        <span className="w-full text-xs text-muted-foreground">{comment}</span>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setHistoryOpen(false)}>
                {tCommon("close")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {transition.isError && (
        <p className="text-sm text-destructive" role="alert">
          {translateGrocyError(transition.error, tCommon)}
        </p>
      )}
      {deleteOpen && (
        <AssetDeleteDialog
          target={{ kind: "object", id: row.id, name: title, journal }}
          onClose={() => setDeleteOpen(false)}
        />
      )}
      {commentOpen && (
        <Dialog open onOpenChange={(open) => (!open ? setCommentOpen(false) : undefined)}>
          <DialogContent className="sm:max-w-sm">
            <DialogHeader>
              <DialogTitle>{t("changeStatus")}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="transition-status">{statusField?.caption}</Label>
                <Select value={commentTarget} onValueChange={setCommentTarget}>
                  <SelectTrigger id="transition-status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {statusOptions
                      .filter((option) => option !== currentStatus)
                      .map((option) => (
                        <SelectItem key={option} value={option}>
                          {option}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="transition-comment">{t("journalFieldComment")}</Label>
                <Textarea
                  id="transition-comment"
                  value={comment}
                  onChange={(event) => setComment(event.target.value)}
                  className="min-h-20"
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCommentOpen(false)} disabled={transition.isPending}>
                {tCommon("cancel")}
              </Button>
              <Button
                type="button"
                disabled={transition.isPending || commentTarget.length === 0 || commentTarget === currentStatus}
                onClick={() => {
                  applyStatus(commentTarget, comment);
                  setCommentOpen(false);
                }}
              >
                {tCommon("save")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

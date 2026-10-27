"use client";

import { Pencil, Plus, Search, Trash2, Wrench } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { EquipmentFormDialog } from "./household-dialogs";
import { UserfieldFacts } from "./household-ui";
import { useDeleteEquipment, useEquipment } from "./use-household";
import { grocyFileUrl } from "@/lib/grocy/file-url";
import type { Equipment } from "@/lib/grocy/schemas/household";
import { translateGrocyError } from "@/lib/grocy/errors";
import { downloadXlsx } from "@/lib/xlsx";
import { usePermissions } from "@/modules/user/use-permissions";
import { QrBatchDialog, QrBulkButton, type QrBatchLabel } from "@/components/qr/qr-batch-dialog";
import { useBuildQrPayload } from "@/components/qr/use-qr-payload";
import { ListDisplayMenu, ListPagination, useListPrefs, usePagedItems } from "@/components/list/list-prefs";
import { ListView, useColumnFilters, type ListColumn } from "@/components/list/list-views";
import { useListSort } from "@/components/list/list-sorting";
import { BulkActionBar, useListSelection } from "@/components/list/list-selection";
import { DeleteConfirmDialog } from "@/modules/master-data/master-data-dialogs";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { RichText } from "./rich-text";
import { cn } from "@/lib/utils";

/** One-line preview: strip HTML tags from the description. */
function descriptionPreview(value: string | null): string {
  if (value === null || value.trim().length === 0) return "";
  return value
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

/** Equipment details: full description + manual file link. */
function EquipmentDetailDialog({ item, onClose, onEdit }: { item: Equipment; onClose: () => void; onEdit: () => void }) {
  const t = useTranslations("household");
  const tCommon = useTranslations("common");
  const manualUrl =
    item.instruction_manual_file_name !== null && item.instruction_manual_file_name.length > 0
      ? grocyFileUrl("equipmentmanuals", item.instruction_manual_file_name)
      : null;
  return (
    <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="pr-6">{item.name}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <RichText value={item.description} />
          <UserfieldFacts entityKey="equipment" values={item.userfields} />
          {manualUrl !== null ? (
            <Button asChild variant="outline" size="sm">
              <a href={manualUrl} target="_blank" rel="noopener noreferrer">
                {t("openManual")}
              </a>
            </Button>
          ) : (
            <p className="text-xs text-muted-foreground">{t("manualNone")}</p>
          )}
          <div className="flex justify-end border-t pt-3">
            <Button size="sm" variant="outline" onClick={onEdit}>
              {tCommon("edit")}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Equipment tab: reference cards with descriptions and manuals (plans/005);
 *  three display layouts + pagination since iteration #11. Equipment CRUD
 *  needs the EQUIPMENT permission (Grocy's generic entity gate). */
export function EquipmentTab({
  focusEquipmentId = null,
  onFocusHandled,
}: {
  /** Open this equipment's detail dialog once data arrives (QR deep-links
   *  since #50 — same derived pattern as the chores/batteries focus). */
  focusEquipmentId?: number | null;
  onFocusHandled?: () => void;
}) {
  const t = useTranslations("household");
  const tCommon = useTranslations("common");
  const tList = useTranslations("list");
  const { data: equipment, isLoading, isError, error, refetch } = useEquipment();
  const remove = useDeleteEquipment();
  const { can } = usePermissions();

  const [search, setSearch] = useState("");
  const [detail, setDetail] = useState<Equipment | null>(null);
  const [formTarget, setFormTarget] = useState<Equipment | null | undefined>(undefined);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);
  const [bulkDelete, setBulkDelete] = useState(false);
  const [qrBatch, setQrBatch] = useState(false);

  // QR deep link (#50): derived detail — appears once data arrives, cleared
  // by the same handlers that dismiss the explicit detail.
  const focusRow =
    focusEquipmentId !== null ? (equipment ?? []).find((row) => row.id === focusEquipmentId) ?? null : null;
  const activeDetail = detail ?? focusRow;
  const dismissFocus = (): void => {
    if (focusRow !== null) onFocusHandled?.();
  };

  const prefs = useListPrefs("equipment");
  const canEdit = can("EQUIPMENT");

  const needle = search.trim().toLowerCase();
  const visible = useMemo(() => {
    const rows = [...(equipment ?? [])].sort((a, b) => a.name.localeCompare(b.name, "ru"));
    if (needle.length === 0) return rows;
    return rows.filter((row) => {
      const haystack = `${row.name} ${descriptionPreview(row.description)}`.toLowerCase();
      return haystack.includes(needle);
    });
  }, [equipment, needle]);

  const columns: ListColumn<Equipment>[] = [
    {
      header: t("colName"),
      filterText: (row) => row.name,
      sortValue: (row) => row.name,
      cell: (row) => (
        <button
          type="button"
          onClick={() => setDetail(row)}
          className="flex max-w-64 items-center gap-2 text-left text-sm font-medium focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        >
          <Wrench className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span className="truncate">{row.name}</span>
        </button>
      ),
    },
    {
      header: t("colDescription"),
      filterText: (row) => descriptionPreview(row.description),
      sortValue: (row) => descriptionPreview(row.description),
      cell: (row) => {
        const preview = descriptionPreview(row.description);
        return preview.length > 0 ? (
          <span className="block max-w-96 truncate text-xs text-muted-foreground">{preview}</span>
        ) : (
          <span className="text-muted-foreground">—</span>
        );
      },
      hiddenOnMobile: true,
    },
    {
      header: t("manualLabel"),
      cell: (row) =>
        row.instruction_manual_file_name !== null && row.instruction_manual_file_name.length > 0 ? (
          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
            {t("manualLabel")}
          </span>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
      hiddenOnMobile: true,
    },
    {
      header: "",
      className: "w-20",
      cell: (row) => <EquipmentActions row={row} onEdit={() => setFormTarget(row)} onDelete={() => setDeleteTarget({ id: row.id, name: row.name })} canEdit={canEdit} />,
    },
  ];

  // Column filters (iteration #23) + click-to-sort (iteration #37) — the
  // equipment table gains name/description inputs and sortable headers.
  const { filtered, filters } = useColumnFilters(visible, columns);
  const { sorted, sort, toggle: toggleSort, sortKey } = useListSort(filtered, columns);
  const paged = usePagedItems(sorted, prefs.pageSize, `${search}|${JSON.stringify(filters.values)}|${sortKey}`);

  // Selection lives AFTER the column filters so its resetKey covers them
  // (iteration #25) — same behavior as the stock table.
  const selection = useListSelection<Equipment>(
    (row) => row.id,
    `${search}|${JSON.stringify(filters.values)}`,
  );
  const bulkDeleteIds = visible.filter((row) => selection.isSelected(row)).map((row) => ({ id: row.id, name: row.name }));

  // Batch QR labels (#50): the checked rows as printable labels.
  const qrPayload = useBuildQrPayload();
  const qrBatchItems: QrBatchLabel[] = useMemo(
    () =>
      bulkDeleteIds.map((row) => ({
        key: row.id,
        title: row.name,
        subtitle: t("tabEquipment"),
        payload: qrPayload({ kind: "equipment", id: row.id }),
      })),
    [bulkDeleteIds, t, qrPayload],
  );

  if (isError) {
    return (
      <Alert variant="destructive" className="mt-4">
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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-44 flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t("searchEquipment")}
            className="pl-9"
            aria-label={t("searchEquipment")}
            type="search"
          />
        </div>
        <ListDisplayMenu mode={prefs.mode} onModeChange={prefs.setMode} />
        {canEdit && (
          <Button size="sm" onClick={() => setFormTarget(null)}>
            <Plus className="size-4" aria-hidden />
            {t("addEquipment")}
          </Button>
        )}
      </div>

      <BulkActionBar
        count={selection.count}
        onClear={selection.clear}
        onExport={() => {
          // Iteration #24: selected rows → XLSX (name / description / manual).
          const rows = filtered.filter((row) => selection.isSelected(row));
          void downloadXlsx(
            [
              {
                name: t("tabEquipment"),
                rows: [
                  [t("colName"), t("colDescription"), t("manualLabel")],
                  ...rows.map((row) => [
                    row.name,
                    descriptionPreview(row.description),
                    row.instruction_manual_file_name ?? "",
                  ]),
                ],
              },
            ],
            `${t("tabEquipment")} ${new Date().toISOString().slice(0, 10)}`,
          );
        }}
      >
        {canEdit && (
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
            <Skeleton key={index} className="h-16 w-full rounded-xl" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="space-y-3 rounded-xl border border-dashed py-10 text-center">
          <p className="text-sm font-medium">
            {equipment === undefined || equipment.length === 0 ? t("emptyEquipment") : tCommon("empty")}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <ListView
            mode={prefs.mode}
            items={paged.pageItems}
            columns={columns}
            columnFilters={filters}
            sort={sort}
            onSortToggle={toggleSort}
            keyOf={(row) => row.id}
            ariaLabel={t("title")}
            selectionAdapter={{
              selection,
              pageItems: paged.pageItems,
              rowLabel: (row) => row.name,
              selectAllLabel: tList("selectAll"),
            }}
            renderCard={(row) => {
              const preview = descriptionPreview(row.description);
              const hasManual = row.instruction_manual_file_name !== null && row.instruction_manual_file_name.length > 0;
              return (
                <>
                  <Wrench className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => setDetail(row)}
                      className="flex w-full items-center gap-1 text-left text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      <span className="truncate">{row.name}</span>
                    </button>
                    {preview.length > 0 && <p className="mt-0.5 truncate text-xs text-muted-foreground">{preview}</p>}
                  </div>
                  {hasManual && (
                    <span className="hidden shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary sm:inline">
                      {t("manualLabel")}
                    </span>
                  )}
                  <EquipmentActions row={row} onEdit={() => setFormTarget(row)} onDelete={() => setDeleteTarget({ id: row.id, name: row.name })} canEdit={canEdit} />
                </>
              );
            }}
            renderCompact={(row) => (
              <>
                <button
                  type="button"
                  onClick={() => setDetail(row)}
                  className="min-w-0 flex-1 truncate text-left text-sm font-medium focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                >
                  {row.name}
                </button>
                <EquipmentActions row={row} onEdit={() => setFormTarget(row)} onDelete={() => setDeleteTarget({ id: row.id, name: row.name })} canEdit={canEdit} />
              </>
            )}
          />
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

      {activeDetail !== null && (
        <EquipmentDetailDialog
          item={activeDetail}
          onClose={() => {
            setDetail(null);
            dismissFocus();
          }}
          onEdit={() => {
            setDetail(null);
            dismissFocus();
            setFormTarget(activeDetail);
          }}
        />
      )}
      {formTarget !== undefined && (
        <EquipmentFormDialog equipment={formTarget} onClose={() => setFormTarget(undefined)} />
      )}
      {qrBatch && qrBatchItems.length > 0 && (
        <QrBatchDialog items={qrBatchItems} onClose={() => setQrBatch(false)} />
      )}
      {deleteTarget !== null && (
        <DeleteConfirmDialog
          name={deleteTarget.name}
          busy={remove.isPending}
          onConfirm={() => {
            remove.mutate(deleteTarget.id, { onSettled: () => setDeleteTarget(null) });
          }}
          onClose={() => setDeleteTarget(null)}
        />
      )}
      {bulkDelete && bulkDeleteIds.length > 0 && (
        <DeleteConfirmDialog
          name={bulkDeleteIds.map((row) => row.name).join(", ")}
          busy={remove.isPending}
          onConfirm={() => {
            for (const row of bulkDeleteIds) {
              remove.mutate(row.id);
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

/** Edit / delete actions for one equipment row (permission-gated). */
function EquipmentActions({
  row,
  onEdit,
  onDelete,
  canEdit,
}: {
  row: Equipment;
  onEdit: () => void;
  onDelete: () => void;
  canEdit: boolean;
}) {
  const tCommon = useTranslations("common");
  if (!canEdit) return null;
  return (
    <div className="flex shrink-0 items-center gap-0.5 md:opacity-0 md:transition-opacity md:group-hover:opacity-100 md:focus-within:opacity-100">
      <Button
        size="icon"
        variant="ghost"
        className={cn(
          "text-muted-foreground hover:text-foreground",
          "size-11 rounded-lg",
        )}
        onClick={onEdit}
        aria-label={`${tCommon("edit")} — ${row.name}`}
      >
        <Pencil className="size-4" aria-hidden />
      </Button>
      <Button
        size="icon"
        variant="ghost"
        className={cn(
          "text-muted-foreground hover:text-destructive",
          "size-11 rounded-lg",
        )}
        onClick={onDelete}
        aria-label={`${tCommon("remove")} — ${row.name}`}
      >
        <Trash2 className="size-4" aria-hidden />
      </Button>
    </div>
  );
}

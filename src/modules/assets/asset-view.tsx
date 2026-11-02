"use client";

import { Search, Settings2, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useMemo, useState } from "react";
import { AssetDeleteDialog, UserentityDialog, UserobjectDialog, SectionFieldsDialog, type AssetDeleteTarget } from "./asset-dialogs";
import { AssetImportDialog } from "./asset-import-dialog";
import { buildAssetExportRows } from "./asset-export";
import { AssetRecordView } from "./asset-record-view";
import { assetColumns, AssetRowContent } from "./asset-table";
import { AssetSectionHeader } from "./asset-section-header";
import { recordTitle } from "./asset-record";
import { useJournalEntity, useDeleteAssetRecord } from "./use-lifecycle";
import {
  applyStatusFilter,
  countByStatus,
  findStatusField,
  isInactiveStatus,
  STATUS_FILTER_ACTIVE,
  STATUS_FILTER_ALL,
} from "./lifecycle-logic";
import {
  useEntityUserfields,
  useUserentities,
  useUserobjectRows,
} from "@/modules/master-data/use-custom-data";
import { formatUserfieldValue } from "@/modules/master-data/userfield-controls";
import { useCurrency } from "@/modules/stock/use-stock";
import { downloadXlsx } from "@/lib/xlsx";
import { usePermissions } from "@/modules/user/use-permissions";
import { QrBatchDialog, QrBulkButton, type QrBatchLabel } from "@/components/qr/qr-batch-dialog";
import { useBuildQrPayload } from "@/components/qr/use-qr-payload";
import { ListDisplayMenu, ListPagination, useListPrefs, usePagedItems } from "@/components/list/list-prefs";
import { ListView, useColumnFilters } from "@/components/list/list-views";
import { useListSort } from "@/components/list/list-sorting";
import { BulkActionBar, useListSelection } from "@/components/list/list-selection";
import { StatusChips, type FilterChip } from "@/components/list/status-chips";
import { DeleteConfirmDialog } from "@/modules/master-data/master-data-dialogs";
import {
  userentityFieldKey,
  userfieldOptions,
  type Userentity,
  type UserobjectRow,
} from "@/lib/grocy/schemas/custom";
import { translateGrocyError } from "@/lib/grocy/errors";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Asset view: each Grocy userentity gets its own sidebar entry and a full
 * page — records list with search, chips and pagination, record detail with
 * rich values and the lifecycle layer (iteration #14: status transitions,
 * journal timeline, «Активные» default filter). Entity management lives in
 * the section dialog; the section's own fields are managed right here —
 * the field-chips strip and «Новое поле» in the section menu (restored in
 * iteration #16 after disappearing in #13's reshuffle).
 */

export function AssetView({
  entityName,
  recordId,
  onOpenRecord,
  onBackToList,
}: {
  entityName: string | null;
  recordId: number | null;
  onOpenRecord: (recordId: number | null) => void;
  onBackToList: () => void;
}) {
  const t = useTranslations("assets");
  const tNav = useTranslations("nav");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const currency = useCurrency();
  const { can } = usePermissions();
  const canEdit = can("MASTER_DATA_EDIT");

  const { data: entities, isLoading: entitiesLoading, isError, error, refetch } = useUserentities();
  const entity = useMemo(
    () => (entities ?? []).find((item) => item.name === entityName) ?? null,
    [entities, entityName],
  );

  const { data: rows, isLoading: rowsLoading } = useUserobjectRows(entity);
  const { data: fields } = useEntityUserfields(entity !== null ? userentityFieldKey(entity.name) : "");
  const journal = useJournalEntity(entity);

  const [search, setSearch] = useState("");
  const [entityDialog, setEntityDialog] = useState<Userentity | null | undefined>(undefined);
  const [objectDialog, setObjectDialog] = useState<{ entity: Userentity; object: UserobjectRow | null } | null>(null);
  const [fieldsManager, setFieldsManager] = useState<Userentity | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AssetDeleteTarget | null>(null);
  const [bulkDelete, setBulkDelete] = useState(false);
  const [qrBatch, setQrBatch] = useState(false);
  // Record import (iteration #66): a section with fields can take a sheet.
  const [importOpen, setImportOpen] = useState(false);
  const removeRecord = useDeleteAssetRecord();

  const prefs = useListPrefs("assets");
  const tList = useTranslations("list");

  // Searched rows first, then the status chip filter on top of them.
  // The filter is stored per entity — switching sections reads its own value
  // (or the default) without reset effects.
  const statusField = useMemo(() => findStatusField(fields ?? []), [fields]);
  const [statusFilterState, setStatusFilterState] = useState<{
    entityId: number | null;
    value: string;
  }>({ entityId: null, value: STATUS_FILTER_ACTIVE });
  const entityId = entity?.id ?? null;
  const statusFilter =
    statusFilterState.entityId === entityId ? statusFilterState.value : STATUS_FILTER_ACTIVE;
  const setStatusFilter = (value: string): void => setStatusFilterState({ entityId, value });

  const needle = search.trim().toLowerCase();
  const searchedRows = useMemo(
    () =>
      (rows ?? []).filter((row) => {
        if (needle.length === 0) return true;
        const haystack = fields
          ?.map((field) => formatUserfieldValue(field, row.values[field.name] ?? ""))
          .filter((value) => value.length > 0)
          .join(" ")
          .toLowerCase();
        return haystack?.includes(needle) === true;
      }),
    [rows, fields, needle],
  );
  const visibleRows = useMemo(
    () => applyStatusFilter(searchedRows, statusField, statusFilter),
    [searchedRows, statusField, statusFilter],
  );

  const statusChips = useMemo<FilterChip[]>(() => {
    if (statusField === null) return [];
    const counts = countByStatus(searchedRows, statusField);
    const activeCount = searchedRows.filter(
      (row) => !isInactiveStatus(row.values[statusField.name] ?? ""),
    ).length;
    return [
      { value: STATUS_FILTER_ACTIVE, label: t("statusActive"), count: activeCount },
      { value: STATUS_FILTER_ALL, label: t("statusAll"), count: searchedRows.length },
      ...userfieldOptions(statusField).map((option) => ({
        value: option,
        label: option,
        count: counts.get(option) ?? 0,
      })),
    ];
  }, [searchedRows, statusField, t]);

  const columns = useMemo(
    () => (fields ?? []).filter((field) => field.show_as_column_in_tables === true).slice(0, 4),
    [fields],
  );
  const fallbackTitle = useCallback(
    (id: number) => t("recordFallbackTitle", { id }),
    [t],
  );

  // Column filters (iteration #23): the records table gains title + column
  // value inputs under the headers (table mode only).
  const tableColumns = useMemo(
    () =>
      entity !== null
        ? assetColumns({
            entity,
            columns,
            fallbackTitle,
            canEdit,
            currency,
            locale,
            onOpenRecord,
            setObjectDialog,
            setDeleteTarget,
            journal,
          })
        : [],
    [entity, columns, fallbackTitle, canEdit, currency, locale, onOpenRecord, setObjectDialog, setDeleteTarget, journal],
  );
  const { filtered: filteredRows, filters: recordFilters } = useColumnFilters(visibleRows, tableColumns);
  // Click-to-sort (iteration #37): the header clicks reorder the section's
  // records — title and the "show as column" userfields.
  const { sorted: sortedRows, sort, toggle: toggleSort, sortKey } = useListSort(filteredRows, tableColumns);
  const filteredPaged = usePagedItems(sortedRows, prefs.pageSize, `${search}|${JSON.stringify(recordFilters.values)}|${sortKey}`);

  // Selection lives AFTER the column filters so its resetKey covers them,
  // the status chips AND the current section (iteration #25): row ids are
  // per-entity, a stale selection must never leak into another section.
  const selection = useListSelection<UserobjectRow>(
    (row) => row.id,
    `${entityId}|${statusFilter}|${search}|${JSON.stringify(recordFilters.values)}`,
  );
  const bulkDeleteIds = visibleRows.filter((row) => selection.isSelected(row));
  // Batch QR labels (iteration #48): the same selected rows, as label items
  // (shared dialog since #50 — every listable section prints the same way).
  // entity may still be null here — hooks run before the early returns.
  const qrPayload = useBuildQrPayload();
  const qrBatchItems: QrBatchLabel[] = useMemo(
    () =>
      entity === null
        ? []
        : bulkDeleteIds.map((row) => ({
            key: row.id,
            title: recordTitle(columns, row, fallbackTitle),
            subtitle: entity.caption,
            payload: qrPayload({ kind: "assets", id: row.id, entityName: entity.name }),
          })),
    [bulkDeleteIds, columns, fallbackTitle, entity, qrPayload],
  );

  if (isError) {
    return (
      <Alert variant="destructive">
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

  if (entitiesLoading) {
    return (
      <div className="space-y-3" aria-busy="true">
        <Skeleton className="h-10 w-64 rounded-xl" />
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  if (entity === null) {
    // Entity deleted from another device or a stale deep-link.
    return (
      <div className="space-y-3 rounded-xl border border-dashed py-12 text-center">
        <p className="text-sm font-medium">{t("entityNotFound")}</p>
        <Button size="sm" variant="outline" onClick={onBackToList}>
          {t("backHome")}
        </Button>
      </div>
    );
  }

  // ── record detail ─────────────────────────────────────────────────────────
  // (leaf module since iteration #48 — the 500-line budget, RULES.md 1.11)
  if (recordId !== null) {
    return (
      <AssetRecordView
        entity={entity}
        recordId={recordId}
        rows={rows}
        rowsLoading={rowsLoading}
        fields={fields ?? []}
        journal={journal}
        onOpenRecord={onOpenRecord}
        objectDialog={objectDialog}
        setObjectDialog={setObjectDialog}
      />
    );
  }

  // ── records list ──────────────────────────────────────────────────────────

  return (
    <div className="space-y-4">
      <AssetSectionHeader
        entity={entity}
        canEdit={canEdit}
        visibleCount={visibleRows.length}
        onNewRecord={() => setObjectDialog({ entity, object: null })}
        onEditEntity={() => setEntityDialog(entity)}
        onManageFields={() => setFieldsManager(entity)}
        onImportRecords={
          canEdit && (fields ?? []).length > 0 ? () => setImportOpen(true) : undefined
        }
        onDeleteEntity={() =>
          setDeleteTarget({
            kind: "entity",
            id: entity.id,
            name: entity.caption,
            entity,
            hasJournal: journal !== null,
          })
        }
      />

      {entity.description !== null && entity.description.length > 0 && (
        <p className="max-w-2xl text-sm text-muted-foreground">{entity.description}</p>
      )}

      {canEdit && (
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Visible even with zero fields — a new section needs its first
              field without hunting through the menu (the «Хухня» case). */}
          <button
            type="button"
            onClick={() => setFieldsManager(entity)}
            className="inline-flex items-center gap-1.5 rounded-full border bg-card px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            aria-label={t("manageFields")}
          >
            <Settings2 className="size-3" aria-hidden />
            {t("manageFieldsCount", { count: (fields ?? []).length })}
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative max-w-md min-w-0 flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t("searchRecords")}
            className="pl-9"
            aria-label={t("searchRecords")}
            type="search"
          />
        </div>
        <ListDisplayMenu mode={prefs.mode} onModeChange={prefs.setMode} />
      </div>

      {statusField !== null && (
        <StatusChips
          label={t("statusFilterLabel")}
          value={statusFilter}
          onChange={setStatusFilter}
          chips={statusChips}
        />
      )}

      <BulkActionBar
        count={selection.count}
        onClear={selection.clear}
        onExport={() => {
          // Iteration #67: exports EVERY field of the section (raw storage
          // values — the import round-trips them), not just the up-to-4
          // visible table columns; file/image fields export their names.
          const selected = visibleRows.filter((row) => selection.isSelected(row));
          void downloadXlsx(
            [
              {
                name: entity?.caption ?? tNav("assets"),
                rows: buildAssetExportRows(fields ?? [], selected, t("colRecordTitle"), fallbackTitle),
              },
            ],
            `${entity?.caption ?? "assets"} ${new Date().toISOString().slice(0, 10)}`,
          );
        }}
      >
        {/* Batch QR labels (iteration #48): available without edit rights —
            printing labels is a read-only flow. */}
        <QrBulkButton count={selection.count} onClick={() => setQrBatch(true)} />
        {canEdit && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="text-destructive hover:text-destructive"
            disabled={removeRecord.isPending || selection.count === 0}
            onClick={() => setBulkDelete(true)}
          >
            <Trash2 className="size-4" aria-hidden />
            {tList("bulkDelete")}
          </Button>
        )}
      </BulkActionBar>

      {rowsLoading ? (
        <div className="space-y-2" aria-busy="true">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-14 w-full rounded-xl" />
          ))}
        </div>
      ) : visibleRows.length === 0 ? (
        <div className="space-y-3 rounded-xl border border-dashed py-10 text-center">
          <p className="text-sm font-medium">{(rows ?? []).length === 0 ? t("recordsEmpty") : t("recordsNotFound")}</p>
        </div>
      ) : (
        <div className="space-y-3">
          <ListView
            mode={prefs.mode}
            items={filteredPaged.pageItems}
            keyOf={(row) => row.id}
            ariaLabel={entity.caption}
            // Iteration #59: the whole row opens the record card — on desktop
            // the plain-text title gave no click affordance and the card
            // (with the section journal) stayed undiscovered.
            onRowActivate={(row) => onOpenRecord(row.id)}
            sort={sort}
            onSortToggle={toggleSort}
            selectionAdapter={{
              selection,
              pageItems: filteredPaged.pageItems,
              rowLabel: (row) => recordTitle(columns, row, fallbackTitle),
              selectAllLabel: tList("selectAll"),
            }}
            columns={tableColumns}
            columnFilters={recordFilters}
            renderCard={(row) => (
              <AssetRowContent
                entity={entity}
                row={row}
                columns={columns}
                locale={locale}
                fallbackTitle={fallbackTitle}
                canEdit={canEdit}
                onOpenRecord={onOpenRecord}
                setObjectDialog={setObjectDialog}
                setDeleteTarget={setDeleteTarget}
                journal={journal}
              />
            )}
            renderCompact={(row) => (
              <AssetRowContent
                entity={entity}
                row={row}
                columns={columns}
                locale={locale}
                fallbackTitle={fallbackTitle}
                canEdit={canEdit}
                onOpenRecord={onOpenRecord}
                setObjectDialog={setObjectDialog}
                setDeleteTarget={setDeleteTarget}
                journal={journal}
                compact
              />
            )}
          />
          <ListPagination
            page={filteredPaged.page}
            pageCount={filteredPaged.pageCount}
            total={filteredPaged.total}
            from={filteredPaged.from}
            to={filteredPaged.to}
            onPage={filteredPaged.setPage}
            pageSize={prefs.pageSize}
            onPageSizeChange={prefs.setPageSize}
          />
        </div>
      )}

      {entityDialog !== undefined && (
        <UserentityDialog entity={entityDialog} onClose={() => setEntityDialog(undefined)} />
      )}
      {fieldsManager !== null && (
        <SectionFieldsDialog
          entity={fieldsManager}
          fields={fields ?? []}
          onClose={() => setFieldsManager(null)}
        />
      )}
      {objectDialog !== null && (
        <UserobjectDialog
          entity={objectDialog.entity}
          object={objectDialog.object}
          onClose={() => setObjectDialog(null)}
        />
      )}
      {importOpen && (
        <AssetImportDialog
          entity={entity}
          fields={fields ?? []}
          rows={rows ?? []}
          onClose={() => setImportOpen(false)}
        />
      )}
      {deleteTarget !== null && <AssetDeleteDialog target={deleteTarget} onClose={() => setDeleteTarget(null)} />}
      {qrBatch && qrBatchItems.length > 0 && (
        <QrBatchDialog items={qrBatchItems} onClose={() => setQrBatch(false)} />
      )}
      {bulkDelete && bulkDeleteIds.length > 0 && (
        <DeleteConfirmDialog
          name={bulkDeleteIds.map((row) => recordTitle(columns, row, fallbackTitle)).join(", ")}
          busy={removeRecord.isPending}
          onConfirm={() => {
            for (const row of bulkDeleteIds) {
              removeRecord.mutate({ recordId: row.id, journal });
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


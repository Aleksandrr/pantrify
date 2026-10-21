"use client";

import { MoreHorizontal, Pencil, Plus, Search, Settings2, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useMemo, useState } from "react";
import { AssetDeleteDialog, UserentityDialog, UserobjectDialog, SectionFieldsDialog, type AssetDeleteTarget } from "./asset-dialogs";
import { RecordDetail, recordTitle } from "./asset-record";
import { useJournalEntity, useDeleteAssetRecord } from "./use-lifecycle";
import {
  applyStatusFilter,
  countByStatus,
  findStatusField,
  isInactiveStatus,
  STATUS_FILTER_ACTIVE,
  STATUS_FILTER_ALL,
} from "./lifecycle-logic";
import { AssetIcon } from "./asset-icon";
import {
  useEntityUserfields,
  useUserentities,
  useUserobjectRows,
} from "@/modules/master-data/use-custom-data";
import { formatUserfieldValue } from "@/modules/master-data/userfield-controls";
import { downloadXlsx } from "@/lib/xlsx";
import { usePermissions } from "@/modules/user/use-permissions";
import { ListDisplayMenu, ListPagination, useListPrefs, usePagedItems } from "@/components/list/list-prefs";
import { ListView, useColumnFilters, type ListColumn } from "@/components/list/list-views";
import { BulkActionBar, useListSelection } from "@/components/list/list-selection";
import { StatusChips, type FilterChip } from "@/components/list/status-chips";
import { DeleteConfirmDialog } from "@/modules/master-data/master-data-dialogs";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  userentityFieldKey,
  userfieldOptions,
  type Userentity,
  type Userfield,
  type UserobjectRow,
} from "@/lib/grocy/schemas/custom";
import { translateGrocyError } from "@/lib/grocy/errors";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
            onOpenRecord,
            setObjectDialog,
            setDeleteTarget,
            journal,
          })
        : [],
    [entity, columns, fallbackTitle, canEdit, onOpenRecord, setObjectDialog, setDeleteTarget, journal],
  );
  const { filtered: filteredRows, filters: recordFilters } = useColumnFilters(visibleRows, tableColumns);
  const filteredPaged = usePagedItems(filteredRows, prefs.pageSize, `${search}|${JSON.stringify(recordFilters.values)}`);

  // Selection lives AFTER the column filters so its resetKey covers them,
  // the status chips AND the current section (iteration #25): row ids are
  // per-entity, a stale selection must never leak into another section.
  const selection = useListSelection<UserobjectRow>(
    (row) => row.id,
    `${entityId}|${statusFilter}|${search}|${JSON.stringify(recordFilters.values)}`,
  );
  const bulkDeleteIds = visibleRows.filter((row) => selection.isSelected(row));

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
  if (recordId !== null) {
    const row = (rows ?? []).find((item) => item.id === recordId) ?? null;
    if (rowsLoading || row === null) {
      if (row === null && !rowsLoading) {
        return (
          <div className="space-y-3 rounded-xl border border-dashed py-12 text-center">
            <p className="text-sm font-medium">{t("recordNotFound")}</p>
            <Button size="sm" variant="outline" onClick={() => onOpenRecord(null)}>
              {t("backToList", { entity: entity.caption })}
            </Button>
          </div>
        );
      }
      return (
        <div className="space-y-3" aria-busy="true">
          <Skeleton className="h-8 w-40 rounded-lg" />
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-48 w-full rounded-xl" />
        </div>
      );
    }
    return (
      <>
        <RecordDetail
          entity={entity}
          row={row}
          fields={fields ?? []}
          journal={journal}
          onBack={() => onOpenRecord(null)}
          onEdit={() => setObjectDialog({ entity, object: row })}
        />
        {objectDialog !== null && (
          <UserobjectDialog
            entity={objectDialog.entity}
            object={objectDialog.object}
            onClose={() => setObjectDialog(null)}
          />
        )}
      </>
    );
  }

  // ── records list ──────────────────────────────────────────────────────────

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <AssetIcon cssClass={entity.icon_css_class} className="size-5.5" />
          </span>
          {/* The section NAME lives in the app bar (h1) — repeating it here
              showed the caption twice in a row on mobile. The count + icon
              keep the body header meaningful on its own. */}
          <p className="min-w-0 text-xs text-muted-foreground" role="status">
            {t("recordCount", { count: visibleRows.length })}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          {canEdit && (
            <Button size="sm" onClick={() => setObjectDialog({ entity, object: null })}>
              <Plus className="size-4" aria-hidden />
              {t("newRecord")}
            </Button>
          )}
          {canEdit && (
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label={t("entityMenu")}
                className="flex size-8 items-center justify-center rounded-lg border bg-background text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <MoreHorizontal className="size-4" aria-hidden />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuItem onSelect={() => setEntityDialog(entity)}>
                  <Pencil className="size-4" aria-hidden />
                  {t("entityEdit")}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setFieldsManager(entity)}>
                  <Settings2 className="size-4" aria-hidden />
                  {t("manageFields")}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-destructive focus:text-destructive"
                  onSelect={() =>
                    setDeleteTarget({
                      kind: "entity",
                      id: entity.id,
                      name: entity.caption,
                      entity,
                      hasJournal: journal !== null,
                    })
                  }
                >
                  <Trash2 className="size-4" aria-hidden />
                  {t("entityDelete")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>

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
          const rows = visibleRows.filter((row) => selection.isSelected(row));
          void downloadXlsx(
            [
              {
                name: entity?.caption ?? tNav("assets"),
                rows: [
                  [t("colRecordTitle"), ...columns.map((field) => field.caption)],
                  ...rows.map((row) => [
                    recordTitle(columns, row, fallbackTitle),
                    ...columns.map((field) => formatUserfieldValue(field, row.values[field.name] ?? "")),
                  ]),
                ],
              },
            ],
            `${entity?.caption ?? "assets"} ${new Date().toISOString().slice(0, 10)}`,
          );
        }}
      >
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
      {deleteTarget !== null && <AssetDeleteDialog target={deleteTarget} onClose={() => setDeleteTarget(null)} />}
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

/** Table columns for a userentity's records: the title plus its
 *  "show as column" userfields — mirroring Grocy's userobjects table. */
function assetColumns({
  entity,
  columns,
  fallbackTitle,
  canEdit,
  onOpenRecord,
  setObjectDialog,
  setDeleteTarget,
  journal,
}: {
  entity: Userentity;
  columns: Userfield[];
  fallbackTitle: (id: number) => string;
  canEdit: boolean;
  onOpenRecord: (recordId: number) => void;
  setObjectDialog: (target: { entity: Userentity; object: UserobjectRow | null } | null) => void;
  setDeleteTarget: (target: AssetDeleteTarget | null) => void;
  journal: Userentity | null;
}): ListColumn<UserobjectRow>[] {
  return [
    {
      // The title column header: the caption of the field the title comes
      // from, or a generic «record» header (iteration #12 — table headers).
      header: columns[0]?.caption ?? entity.caption,
      filterText: (row) => recordTitle(columns, row, fallbackTitle),
      cell: (row) => {
        const title = recordTitle(columns, row, fallbackTitle);
        return (
          <button
            type="button"
            onClick={() => onOpenRecord(row.id)}
            aria-label={title}
            className="max-w-56 truncate text-left text-sm font-medium focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
          >
            {title}
          </button>
        );
      },
    },
    ...columns.slice(1, 4).map(
      (field): ListColumn<UserobjectRow> => ({
        header: field.caption,
        filterText: (row) => formatUserfieldValue(field, row.values[field.name] ?? ""),
        cell: (row) => {
          const value = row.values[field.name] ?? "";
          if (field.type === "checkbox") {
            return <span className="text-muted-foreground">{value === "1" ? "✓" : "—"}</span>;
          }
          const rendered = formatUserfieldValue(field, value);
          return rendered.length > 0 ? (
            <span className="block max-w-48 truncate text-sm">{rendered}</span>
          ) : (
            <span className="text-muted-foreground">—</span>
          );
        },
        hiddenOnMobile: true,
      }),
    ),
    {
      header: "",
      className: "w-20",
      cell: (row) => (
        <AssetRowActions
          entity={entity}
          row={row}
          title={recordTitle(columns, row, fallbackTitle)}
          canEdit={canEdit}
          setObjectDialog={setObjectDialog}
          setDeleteTarget={setDeleteTarget}
          journal={journal}
          compact
        />
      ),
    },
  ];
}

/** Edit / delete actions for one record row (permission-gated). */
function AssetRowActions({
  entity,
  row,
  title,
  canEdit,
  setObjectDialog,
  setDeleteTarget,
  journal,
  compact = false,
}: {
  entity: Userentity;
  row: UserobjectRow;
  title: string;
  canEdit: boolean;
  setObjectDialog: (target: { entity: Userentity; object: UserobjectRow | null } | null) => void;
  setDeleteTarget: (target: AssetDeleteTarget | null) => void;
  journal: Userentity | null;
  compact?: boolean;
}) {
  const tCommon = useTranslations("common");
  if (!canEdit) return null;
  return (
    <span className={compact ? "flex justify-end gap-0.5" : "flex shrink-0 items-center gap-0.5 md:opacity-0 md:transition-opacity md:group-hover:opacity-100 md:focus-within:opacity-100"}>
      <Button
        size="icon"
        variant="ghost"
        className={cn(
          "text-muted-foreground hover:text-foreground",
          "size-11 rounded-lg",
        )}
        aria-label={`${tCommon("edit")} — ${title}`}
        onClick={() => setObjectDialog({ entity, object: row })}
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
        aria-label={`${tCommon("remove")} — ${title}`}
        onClick={() => setDeleteTarget({ kind: "object", id: row.id, name: title, journal })}
      >
        <Trash2 className="size-4" aria-hidden />
      </Button>
    </span>
  );
}

/** Row content for the cards / compact modes of a userentity's records. */
function AssetRowContent({
  entity,
  row,
  columns,
  locale,
  fallbackTitle,
  canEdit,
  onOpenRecord,
  setObjectDialog,
  setDeleteTarget,
  journal,
  compact = false,
}: {
  entity: Userentity;
  row: UserobjectRow;
  columns: Userfield[];
  locale: string;
  fallbackTitle: (id: number) => string;
  canEdit: boolean;
  onOpenRecord: (recordId: number) => void;
  setObjectDialog: (target: { entity: Userentity; object: UserobjectRow | null } | null) => void;
  setDeleteTarget: (target: AssetDeleteTarget | null) => void;
  journal: Userentity | null;
  compact?: boolean;
}) {
  const title = recordTitle(columns, row, fallbackTitle);
  if (compact) {
    return (
      <>
        <button
          type="button"
          onClick={() => onOpenRecord(row.id)}
          aria-label={title}
          className="min-w-0 flex-1 truncate text-left text-sm font-medium focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        >
          {title}
        </button>
        {columns.length > 1 &&
          (() => {
            const field = columns[1];
            if (field === undefined) return null;
            return (
              <span className="hidden max-w-48 truncate text-xs text-muted-foreground sm:inline">
                {formatUserfieldValue(field, row.values[field.name] ?? "")}
              </span>
            );
          })()}
        <AssetRowActions
          entity={entity}
          row={row}
          title={title}
          canEdit={canEdit}
          setObjectDialog={setObjectDialog}
          setDeleteTarget={setDeleteTarget}
          journal={journal}
          compact
        />
      </>
    );
  }
  return (
    <>
      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={() => onOpenRecord(row.id)}
          aria-label={title}
          className="w-full text-left text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {/* block — an inline span ignores truncate's overflow, letting the
              title run under the row's action icons (36px measured overlap). */}
          <span className="block truncate">{title}</span>
        </button>
        {columns.length > 0 && (
          <p className="truncate text-xs text-muted-foreground">
            {columns
              .slice(1)
              .map((field) => {
                const value = row.values[field.name] ?? "";
                if (field.type === "checkbox") {
                  return value === "1" ? field.caption : null;
                }
                const rendered = formatUserfieldValue(field, value);
                return rendered.length > 0 ? `${field.caption}: ${rendered}` : null;
              })
              .filter((part): part is string => part !== null)
              .join(" · ") || formatDateTime(row.row_created_timestamp, locale)}
          </p>
        )}
      </div>
      <AssetRowActions
        entity={entity}
        row={row}
        title={title}
        canEdit={canEdit}
        setObjectDialog={setObjectDialog}
        setDeleteTarget={setDeleteTarget}
        journal={journal}
      />
    </>
  );
}

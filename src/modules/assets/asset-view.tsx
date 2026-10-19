"use client";

import { ArrowLeft, MoreHorizontal, Pencil, Plus, Search, Settings2, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useMemo, useState } from "react";
import { AssetDeleteDialog, UserentityDialog, UserfieldDialog, UserobjectDialog, type AssetDeleteTarget } from "./asset-dialogs";
import { AssetIcon } from "./asset-icon";
import {
  useDeleteUserobject,
  useEntityUserfields,
  useUserentities,
  useUserobjectRows,
} from "@/modules/master-data/use-custom-data";
import { formatUserfieldValue } from "@/modules/master-data/userfield-controls";
import { usePermissions } from "@/modules/user/use-permissions";
import { ListDisplayMenu, ListPagination, useListPrefs, usePagedItems } from "@/components/list/list-prefs";
import { ListView, type ListColumn } from "@/components/list/list-views";
import { BulkActionBar, useListSelection } from "@/components/list/list-selection";
import { DeleteConfirmDialog } from "@/modules/master-data/master-data-dialogs";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  parseFileValue,
  parseLinkValue,
  splitChecklistValue,
  userentityFieldKey,
  type Userentity,
  type Userfield,
  type UserobjectRow,
} from "@/lib/grocy/schemas/custom";
import { grocyFileUrl } from "@/lib/grocy/file-url";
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
 * Asset view (iteration #10): each Grocy userentity gets its own sidebar
 * entry and a full page — records list with search, record detail with rich
 * values, plus entity/field management. The lifecycle stays inside one place:
 * create the type from the sidebar "+", manage fields from the chips strip,
 * create/edit/delete records from the list.
 */

function recordTitle(
  columns: Userfield[],
  row: UserobjectRow,
  fallbackTitle: (id: number) => string,
): string {
  const first = columns[0];
  if (first !== undefined && first.type !== "checkbox") {
    const rendered = formatUserfieldValue(first, row.values[first.name] ?? "");
    if (rendered.length > 0) return rendered;
  }
  return fallbackTitle(row.id);
}

/** Rich read-only value for the record detail page. */
function AssetValue({ field, value }: { field: Userfield; value: string }) {
  const tCommon = useTranslations("common");
  if (value.length === 0) return <span className="text-muted-foreground">—</span>;
  if (field.type === "checkbox") {
    return <span>{value === "1" ? tCommon("yes") : tCommon("no")}</span>;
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
    if (file === null) return <span className="text-muted-foreground">—</span>;
    return (
      <span className="flex items-center gap-2">
        {field.type === "image" && (
          <img
            src={grocyFileUrl("userfiles", file.storedName)}
            alt=""
            className="size-10 rounded-md border object-cover"
          />
        )}
        <a
          href={grocyFileUrl("userfiles", file.storedName)}
          target="_blank"
          rel="noreferrer noopener"
          className="font-medium text-primary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {file.displayName}
        </a>
      </span>
    );
  }
  return <span className="font-medium">{formatUserfieldValue(field, value)}</span>;
}

function RecordDetail({
  entity,
  row,
  fields,
  onBack,
  onEdit,
}: {
  entity: Userentity;
  row: UserobjectRow;
  fields: Userfield[];
  onBack: () => void;
  onEdit: () => void;
}) {
  const t = useTranslations("assets");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const remove = useDeleteUserobject();
  const { can } = usePermissions();
  const canEdit = can("MASTER_DATA_EDIT");
  const [deleteOpen, setDeleteOpen] = useState(false);
  const columns = useMemo(() => fields.filter((field) => field.show_as_column_in_tables === true), [fields]);
  const title = recordTitle(columns, row, (id) => t("recordFallbackTitle", { id }));

  return (
    <div className="space-y-4">
      <Button variant="ghost" size="sm" className="-ml-2" onClick={onBack}>
        <ArrowLeft className="size-4" aria-hidden />
        {t("backToList", { entity: entity.caption })}
      </Button>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate text-lg font-semibold">{title}</h2>
          <p className="text-xs text-muted-foreground">
            {t("recordCreated", { when: formatDateTime(row.row_created_timestamp, locale) })}
          </p>
        </div>
        <div className="flex gap-1.5">
          {canEdit && (
            <Button variant="outline" size="sm" onClick={onEdit}>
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

      <section className="rounded-xl border bg-card p-4">
        <h3 className="mb-3 text-sm font-semibold">{t("recordFields")}</h3>
        {fields.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("fieldsEmpty")}</p>
        ) : (
          <dl className="space-y-2.5">
            {fields.map((field) => (
              <div key={field.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b pb-2.5 last:border-b-0 last:pb-0">
                <dt className="shrink-0 text-sm text-muted-foreground">{field.caption}</dt>
                <dd className="min-w-0 text-right text-sm">
                  <AssetValue field={field} value={row.values[field.name] ?? ""} />
                </dd>
              </div>
            ))}
          </dl>
        )}
      </section>

      {remove.isError && (
        <p className="text-sm text-destructive" role="alert">
          {translateGrocyError(remove.error, tCommon)}
        </p>
      )}
      {deleteOpen && (
        <AssetDeleteDialog
          target={{ kind: "object", id: row.id, name: title }}
          onClose={() => setDeleteOpen(false)}
        />
      )}
    </div>
  );
}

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

  const [search, setSearch] = useState("");
  const [entityDialog, setEntityDialog] = useState<Userentity | null | undefined>(undefined);
  const [fieldDialog, setFieldDialog] = useState<{ entity: Userentity; field: Userfield | null } | null>(null);
  const [objectDialog, setObjectDialog] = useState<{ entity: Userentity; object: UserobjectRow | null } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AssetDeleteTarget | null>(null);
  const [bulkDelete, setBulkDelete] = useState(false);
  const removeRecord = useDeleteUserobject();

  const prefs = useListPrefs("assets");
  const tList = useTranslations("list");
  const selection = useListSelection<UserobjectRow>((row) => row.id, search);

  // Filtered + paged records (hooks must run before the early returns below).
  const needle = search.trim().toLowerCase();
  const visibleRows = useMemo(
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
  const pagedRows = usePagedItems(visibleRows, prefs.pageSize, search);
  const bulkDeleteIds = visibleRows.filter((row) => selection.isSelected(row));

  const columns = useMemo(
    () => (fields ?? []).filter((field) => field.show_as_column_in_tables === true).slice(0, 4),
    [fields],
  );
  const fallbackTitle = useCallback(
    (id: number) => t("recordFallbackTitle", { id }),
    [t],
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
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold">{entity.caption}</h2>
            <p className="text-xs text-muted-foreground" role="status">
              {t("recordCount", { count: visibleRows.length })}
            </p>
          </div>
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
                <DropdownMenuItem onSelect={() => setFieldDialog({ entity, field: null })}>
                  <Settings2 className="size-4" aria-hidden />
                  {t("newField")}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-destructive focus:text-destructive"
                  onSelect={() => setDeleteTarget({ kind: "entity", id: entity.id, name: entity.caption })}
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

      {(fields ?? []).length > 0 && canEdit && (
        <div className="flex flex-wrap items-center gap-1.5">
          {(fields ?? []).map((field) => (
            <button
              key={field.id}
              type="button"
              onClick={() => setFieldDialog({ entity, field })}
              className="inline-flex items-center gap-1.5 rounded-full border bg-card px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              aria-label={`${tCommon("edit")} — ${field.caption}`}
            >
              {field.caption}
              <Pencil className="size-3" aria-hidden />
            </button>
          ))}
          <button
            type="button"
            onClick={() => setFieldDialog({ entity, field: null })}
            className="inline-flex items-center gap-1.5 rounded-full border border-dashed px-2.5 py-1 text-xs text-primary transition-colors hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <Plus className="size-3" aria-hidden />
            {t("newField")}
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

      <BulkActionBar count={selection.count} onClear={selection.clear}>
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
          {(rows ?? []).length === 0 && canEdit && (
            <Button size="sm" variant="outline" onClick={() => setObjectDialog({ entity, object: null })}>
              <Plus className="size-4" aria-hidden />
              {t("newRecord")}
            </Button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <ListView
            mode={prefs.mode}
            items={pagedRows.pageItems}
            keyOf={(row) => row.id}
            ariaLabel={entity.caption}
            selectionAdapter={{
              selection,
              pageItems: pagedRows.pageItems,
              rowLabel: (row) => recordTitle(columns, row, fallbackTitle),
              selectAllLabel: tList("selectAll"),
            }}
            columns={assetColumns({ entity, columns, fallbackTitle, canEdit, onOpenRecord, setObjectDialog, setDeleteTarget })}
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
                compact
              />
            )}
          />
          <ListPagination
            page={pagedRows.page}
            pageCount={pagedRows.pageCount}
            total={pagedRows.total}
            from={pagedRows.from}
            to={pagedRows.to}
            onPage={pagedRows.setPage}
            pageSize={prefs.pageSize}
            onPageSizeChange={prefs.setPageSize}
          />
        </div>
      )}

      {entityDialog !== undefined && (
        <UserentityDialog entity={entityDialog} onClose={() => setEntityDialog(undefined)} />
      )}
      {fieldDialog !== null && (
        <UserfieldDialog
          entity={fieldDialog.entity}
          field={fieldDialog.field}
          onClose={() => setFieldDialog(null)}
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
              removeRecord.mutate(row.id);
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
}: {
  entity: Userentity;
  columns: Userfield[];
  fallbackTitle: (id: number) => string;
  canEdit: boolean;
  onOpenRecord: (recordId: number) => void;
  setObjectDialog: (target: { entity: Userentity; object: UserobjectRow | null } | null) => void;
  setDeleteTarget: (target: AssetDeleteTarget | null) => void;
}): ListColumn<UserobjectRow>[] {
  return [
    {
      // The title column header: the caption of the field the title comes
      // from, or a generic «record» header (iteration #12 — table headers).
      header: columns[0]?.caption ?? entity.caption,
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
          columns={columns}
          fallbackTitle={fallbackTitle}
          canEdit={canEdit}
          setObjectDialog={setObjectDialog}
          setDeleteTarget={setDeleteTarget}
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
  compact = false,
}: {
  entity: Userentity;
  row: UserobjectRow;
  title: string;
  columns: Userfield[];
  fallbackTitle: (id: number) => string;
  canEdit: boolean;
  setObjectDialog: (target: { entity: Userentity; object: UserobjectRow | null } | null) => void;
  setDeleteTarget: (target: AssetDeleteTarget | null) => void;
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
          compact ? "size-7 rounded-md" : "size-8 rounded-lg",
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
          compact ? "size-7 rounded-md" : "size-8 rounded-lg",
        )}
        aria-label={`${tCommon("remove")} — ${title}`}
        onClick={() => setDeleteTarget({ kind: "object", id: row.id, name: title })}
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
          columns={columns}
          fallbackTitle={fallbackTitle}
          canEdit={canEdit}
          setObjectDialog={setObjectDialog}
          setDeleteTarget={setDeleteTarget}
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
          <span className="truncate">{title}</span>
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
        columns={columns}
        fallbackTitle={fallbackTitle}
        canEdit={canEdit}
        setObjectDialog={setObjectDialog}
        setDeleteTarget={setDeleteTarget}
      />
    </>
  );
}

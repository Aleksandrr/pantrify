"use client";

import { Pencil, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { recordTitle } from "./asset-record";
import { type AssetDeleteTarget } from "./asset-dialogs";
import { formatUserfieldValue } from "@/modules/master-data/userfield-controls";
import { useCurrency } from "@/modules/stock/use-stock";
import { type ListColumn } from "@/components/list/list-views";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Userentity, Userfield, UserobjectRow } from "@/lib/grocy/schemas/custom";

/** Table columns for a userentity's records: the title plus its
 *  "show as column" userfields — mirroring Grocy's userobjects table.
 *  Iteration #64: money columns format with the currency sign (cell + filter
 *  option list); sortValue stays the RAW stored string — numeric-aware sort. */
export function assetColumns({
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
}: {
  entity: Userentity;
  columns: Userfield[];
  fallbackTitle: (id: number) => string;
  canEdit: boolean;
  currency: string;
  locale: string;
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
      sortValue: (row) => recordTitle(columns, row, fallbackTitle),
      cell: (row) => {
        const title = recordTitle(columns, row, fallbackTitle);
        return (
          <button
            type="button"
            onClick={(event) => {
              // Iteration #59: the whole row opens the record too — stop the
              // double activation (title + row would both fire otherwise).
              event.stopPropagation();
              onOpenRecord(row.id);
            }}
            aria-label={title}
            className="hover:underline max-w-56 truncate text-left text-sm font-medium underline-offset-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
          >
            {title}
          </button>
        );
      },
    },
    ...columns.slice(1, 4).map(
      (field): ListColumn<UserobjectRow> => ({
        header: field.caption,
        // Date-typed userfields get the day/range funnel (iteration #36);
        // every other type keeps the Excel value list. Iteration #37: the
        // header sorts by the RAW value — dates/numbers-as-text sort fine
        // through the numeric-aware collator, blanks sink to the end.
        ...(field.type === "date"
          ? {
              filterDate: (row: UserobjectRow) => {
                const value = row.values[field.name];
                return value !== undefined && value.length > 0 ? value : null;
              },
            }
          : {
              filterText: (row: UserobjectRow) =>
                formatUserfieldValue(field, row.values[field.name] ?? "", { currency, locale }),
            }),
        sortValue: (row: UserobjectRow) => {
          const value = row.values[field.name];
          return value !== undefined && value.length > 0 ? value : null;
        },
        cell: (row) => {
          const value = row.values[field.name] ?? "";
          if (field.type === "checkbox") {
            // Iteration #65: a non-binary legacy value (type change) shows
            // the raw string — «—» would hide real stored data.
            if (value !== "1" && value !== "0" && value.length > 0) {
              return <span className="text-sm">{value}</span>;
            }
            return <span className="text-muted-foreground">{value === "1" ? "✓" : "—"}</span>;
          }
          const rendered = formatUserfieldValue(field, value, { currency, locale });
          return rendered.length > 0 ? (
            <span
              className={cn(
                "block max-w-48 truncate text-sm",
                field.type === "number-currency" && "tabular-nums",
              )}
            >
              {rendered}
            </span>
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

/** Edit / delete actions for one record row (permission-gated).
 * Iteration #59: both buttons stopPropagation — rows are clickable through
 * to the record card now, and a pencil/trash click must not open it too. */
export function AssetRowActions({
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
        onClick={(event) => {
          event.stopPropagation();
          setObjectDialog({ entity, object: row });
        }}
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
        onClick={(event) => {
          event.stopPropagation();
          setDeleteTarget({ kind: "object", id: row.id, name: title, journal });
        }}
      >
        <Trash2 className="size-4" aria-hidden />
      </Button>
    </span>
  );
}

/** Row content for the cards / compact modes of a userentity's records.
 *  Iteration #64: money values format with the currency sign here too —
 *  useCurrency hook inside, locale arrives as a prop. */
export function AssetRowContent({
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
  const currency = useCurrency();
  const moneyFormat = { currency, locale } as const;
  if (compact) {
    return (
      <>
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onOpenRecord(row.id);
          }}
          aria-label={title}
          className="hover:underline min-w-0 flex-1 truncate text-left text-sm font-medium underline-offset-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        >
          {title}
        </button>
        {columns.length > 1 &&
          (() => {
            const field = columns[1];
            if (field === undefined) return null;
            return (
              <span className="hidden max-w-48 truncate text-xs text-muted-foreground sm:inline">
                {formatUserfieldValue(field, row.values[field.name] ?? "", moneyFormat)}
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
          onClick={(event) => {
            event.stopPropagation();
            onOpenRecord(row.id);
          }}
          aria-label={title}
          className="hover:underline w-full text-left text-sm font-medium underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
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
                  // "1" shows the caption (a true flag needs no noise), "0"
                  // hides — and a legacy non-binary value (type change, #65)
                  // surfaces as "caption: value" so it cannot vanish.
                  if (value === "1") return field.caption;
                  if (value === "0" || value.length === 0) return null;
                  return `${field.caption}: ${value}`;
                }
                const rendered = formatUserfieldValue(field, value, moneyFormat);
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

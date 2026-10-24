"use client";

import { useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { ListFilter } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * Excel-style column AutoFilter (iteration #35): the filter lives in the
 * column header as a funnel button. The popup (like Excel's «Показать/
 * скрыть») offers a value search, a «Выбрать все» checkbox and the list of
 * the column's EXISTING values — checking values shows those rows,
 * unchecking hides them. The draft is applied on ОК/Enter; Отмена and any
 * outside click close without changes. An empty selection is not applied
 * (the ОК button is disabled — Excel behaves the same).
 *
 * selected === undefined means «no filter» (all values shown); the hook
 * (useColumnFilters) keeps that convention.
 *
 * Iteration #36 — date columns (`filterDate`): instead of the value list
 * the popup offers preset chips (Просрочено / Сегодня / Завтра / 7 дней /
 * 30 дней / Без срока) plus «От»/«До» date inputs for an exact day or a
 * custom range. «Без срока» shows only the rows without a date («Бессрочно»).
 */

export interface DateRange {
  from: string | null;
  to: string | null;
  /** «Только строки без даты» — exclusive with from/to. */
  blank?: boolean;
}

export function isDateRange(value: unknown): value is DateRange {
  return typeof value === "object" && value !== null && !Array.isArray(value) && ("from" in value || "to" in value || "blank" in value);
}

export function isEmptyDateRange(range: DateRange): boolean {
  return range.blank !== true && range.from === null && range.to === null;
}

function isoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function ColumnFilterMenu({
  label,
  options,
  selected,
  onApply,
  selectedDate,
  onApplyDate,
}: {
  /** Column header text — anchors the funnel button and the popup. */
  label: string;
  /** Unique display-ready values of the column (values mode). */
  options?: readonly string[];
  /** Currently selected values; undefined = no filter (everything shown). */
  selected?: readonly string[] | undefined;
  /** Apply the next value selection; an empty array resets the column. */
  onApply?: (next: readonly string[]) => void;
  /** Currently applied date range; undefined = no filter (date mode). */
  selectedDate?: DateRange | undefined;
  /** Apply the next date range; an empty range resets the column. */
  onApplyDate?: (next: DateRange) => void;
}) {
  const tList = useTranslations("list");
  const tCommon = useTranslations("common");
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState<readonly string[]>([]);
  const [draftDate, setDraftDate] = useState<DateRange>({ from: null, to: null });
  const searchRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  const dateMode = onApplyDate !== undefined;
  const active = dateMode ? selectedDate !== undefined && !isEmptyDateRange(selectedDate) : selected !== undefined;

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) {
      setQuery("");
      setDraft(selected ?? options ?? []);
      setDraftDate(selectedDate ?? { from: null, to: null });
    }
  };

  const apply = () => {
    if (dateMode) {
      if (onApplyDate === undefined || isEmptyDateRange(draftDate)) return;
      onApplyDate(draftDate);
    } else {
      if (onApply === undefined || draft.length === 0) return;
      onApply(draft);
    }
    setOpen(false);
  };

  const trigger = (
    <PopoverTrigger
      type="button"
      aria-label={`${label} — ${tList("filterColumn")}`}
      className={cn(
        "inline-flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground/70 transition-colors",
        "hover:bg-muted hover:text-foreground",
        "focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-ring",
        active && "bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary",
      )}
    >
      <ListFilter className="size-3.5" aria-hidden />
    </PopoverTrigger>
  );

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      {trigger}
      <PopoverContent
        className={dateMode ? "w-64 p-2" : "w-60 p-2"}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          if (!dateMode) searchRef.current?.focus();
        }}
      >
        {dateMode ? (
          <DateFilterBody
            label={label}
            draft={draftDate}
            onChange={setDraftDate}
            onApply={apply}
            searchRef={searchRef}
          />
        ) : (
          <ValuesFilterBody
            label={label}
            options={options ?? []}
            draft={draft}
            onChange={setDraft}
            query={query}
            setQuery={setQuery}
            listId={listId}
            searchRef={searchRef}
            onApply={apply}
          />
        )}
        <div className="mt-1.5 flex items-center justify-end gap-1.5 border-t pt-1.5">
          {active && (
            <Button
              size="sm"
              variant="ghost"
              className="h-7 px-2.5 text-muted-foreground"
              onClick={() => {
                if (dateMode) onApplyDate?.({ from: null, to: null });
                else onApply?.([]);
                setOpen(false);
              }}
            >
              {tList("filterReset")}
            </Button>
          )}
          <Button size="sm" variant="ghost" className="h-7 px-2.5" onClick={() => setOpen(false)}>
            {tCommon("cancel")}
          </Button>
          <Button
            size="sm"
            className="h-7 px-3"
            disabled={dateMode ? isEmptyDateRange(draftDate) : draft.length === 0}
            onClick={apply}
          >
            {tCommon("ok")}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** Presets for the date mode — relative to «today», like fridge expiry questions. */
function presetRanges(tList: ReturnType<typeof useTranslations>): { key: string; label: string; range: DateRange }[] {
  const today = new Date();
  const tomorrow = new Date(today.getTime() + 86_400_000);
  const in6 = new Date(today.getTime() + 6 * 86_400_000);
  const in29 = new Date(today.getTime() + 29 * 86_400_000);
  const yesterday = new Date(today.getTime() - 86_400_000);
  return [
    { key: "overdue", label: tList("filterOverdue"), range: { from: null, to: isoDate(yesterday) } },
    { key: "today", label: tList("filterToday"), range: { from: isoDate(today), to: isoDate(today) } },
    { key: "tomorrow", label: tList("filterTomorrow"), range: { from: isoDate(tomorrow), to: isoDate(tomorrow) } },
    { key: "week", label: tList("filter7d"), range: { from: isoDate(today), to: isoDate(in6) } },
    { key: "month", label: tList("filter30d"), range: { from: isoDate(today), to: isoDate(in29) } },
    { key: "blank", label: tList("filterNoDate"), range: { from: null, to: null, blank: true } },
  ];
}

function DateFilterBody({
  label,
  draft,
  onChange,
  onApply,
  searchRef,
}: {
  label: string;
  draft: DateRange;
  onChange: (next: DateRange) => void;
  onApply: () => void;
  searchRef: React.RefObject<HTMLInputElement | null>;
}) {
  const tList = useTranslations("list");
  const presets = presetRanges(tList);
  const activePreset =
    draft.blank === true
      ? "blank"
      : presets.find((preset) => preset.range.from === draft.from && preset.range.to === draft.to && preset.range.blank !== true)?.key ?? null;

  return (
    <div>
      <div className="flex flex-wrap gap-1" role="group" aria-label={`${label} — ${tList("filterColumn")}`}>
        {presets.map((preset) => (
          <button
            key={preset.key}
            type="button"
            aria-pressed={activePreset === preset.key}
            onClick={() => onChange(preset.range)}
            className={cn(
              "rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
              activePreset === preset.key
                ? "border-primary bg-primary/10 text-primary"
                : "border-input text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {preset.label}
          </button>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-1.5">
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          {tList("filterFrom")}
          <Input
            type="date"
            value={draft.from ?? ""}
            disabled={draft.blank === true}
            onChange={(event) => onChange({ from: event.target.value || null, to: draft.to, blank: false })}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                onApply();
              }
            }}
            aria-label={`${label} — ${tList("filterFrom")}`}
            className="h-8"
            ref={searchRef}
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          {tList("filterTo")}
          <Input
            type="date"
            value={draft.to ?? ""}
            disabled={draft.blank === true}
            onChange={(event) => onChange({ from: draft.from, to: event.target.value || null, blank: false })}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                onApply();
              }
            }}
            aria-label={`${label} — ${tList("filterTo")}`}
            className="h-8"
          />
        </label>
      </div>
    </div>
  );
}

function ValuesFilterBody({
  label,
  options,
  draft,
  onChange,
  query,
  setQuery,
  listId,
  searchRef,
  onApply,
}: {
  label: string;
  options: readonly string[];
  draft: readonly string[];
  onChange: (next: readonly string[]) => void;
  query: string;
  setQuery: (next: string) => void;
  listId: string;
  searchRef: React.RefObject<HTMLInputElement | null>;
  onApply: () => void;
}) {
  const tList = useTranslations("list");

  const needle = query.trim().toLowerCase();
  const visible = needle === "" ? options : options.filter((value) => value.toLowerCase().includes(needle));
  const visibleSelected = visible.filter((value) => draft.includes(value));
  const allVisibleSelected = visible.length > 0 && visibleSelected.length === visible.length;
  const someVisibleSelected = visibleSelected.length > 0 && !allVisibleSelected;

  const toggleValue = (value: string) => {
    onChange(draft.includes(value) ? draft.filter((item) => item !== value) : [...draft, value]);
  };

  const toggleAllVisible = () => {
    onChange(
      allVisibleSelected
        ? draft.filter((value) => !visible.includes(value))
        : Array.from(new Set([...draft, ...visible])),
    );
  };

  const displayOf = (value: string) => (value === "" ? tList("filterBlank") : value);

  return (
    <div>
      <Input
        ref={searchRef}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            onApply();
          }
        }}
        type="search"
        placeholder={tList("filterSearchPlaceholder")}
        aria-label={`${label} — ${tList("filterSearchPlaceholder")}`}
        className="h-8"
      />
      <div className="mt-1.5 space-y-0.5 overflow-y-auto py-0.5 pr-0.5 max-h-56">
        <label
          htmlFor={`${listId}-all`}
          className="flex cursor-pointer select-none items-center gap-2 rounded-md px-1.5 py-1 text-sm font-medium hover:bg-muted/60"
        >
          <Checkbox
            id={`${listId}-all`}
            checked={allVisibleSelected ? true : someVisibleSelected ? "indeterminate" : false}
            onCheckedChange={toggleAllVisible}
            aria-label={tList("filterSelectAll")}
            className="tap-zone"
          />
          <span className="truncate">{tList("filterSelectAll")}</span>
        </label>
        {visible.length === 0 ? (
          <p className="px-1.5 py-2 text-sm text-muted-foreground">{tList("filterNoMatch")}</p>
        ) : (
          visible.map((value, index) => (
            <label
              key={value}
              htmlFor={`${listId}-${index}`}
              className="flex cursor-pointer select-none items-center gap-2 rounded-md px-1.5 py-1 text-sm hover:bg-muted/60"
            >
              <Checkbox
                id={`${listId}-${index}`}
                checked={draft.includes(value)}
                onCheckedChange={() => toggleValue(value)}
                aria-label={displayOf(value)}
                className="tap-zone"
              />
              <span className="truncate" title={displayOf(value)}>
                {displayOf(value)}
              </span>
            </label>
          ))
        )}
      </div>
    </div>
  );
}

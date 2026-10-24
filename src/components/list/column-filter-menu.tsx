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
 */

export function ColumnFilterMenu({
  label,
  options,
  selected,
  onApply,
}: {
  /** Column header text — anchors the funnel button and the popup. */
  label: string;
  /** Unique display-ready values of the column (sorted by the hook). */
  options: readonly string[];
  /** Currently selected values; undefined = no filter (everything shown). */
  selected: readonly string[] | undefined;
  /** Apply the next selection; an empty array resets the column. */
  onApply: (next: readonly string[]) => void;
}) {
  const tList = useTranslations("list");
  const tCommon = useTranslations("common");
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState<readonly string[]>([]);
  const searchRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  const active = selected !== undefined;

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) {
      setQuery("");
      setDraft(selected ?? options);
    }
  };

  const needle = query.trim().toLowerCase();
  const visible = needle === "" ? options : options.filter((value) => value.toLowerCase().includes(needle));
  const visibleSelected = visible.filter((value) => draft.includes(value));
  const allVisibleSelected = visible.length > 0 && visibleSelected.length === visible.length;
  const someVisibleSelected = visibleSelected.length > 0 && !allVisibleSelected;

  const toggleValue = (value: string) => {
    setDraft((prev) => (prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value]));
  };

  const toggleAllVisible = () => {
    setDraft((prev) => (allVisibleSelected ? prev.filter((value) => !visible.includes(value)) : Array.from(new Set([...prev, ...visible]))));
  };

  const apply = () => {
    if (draft.length === 0) return;
    onApply(draft);
    setOpen(false);
  };

  const displayOf = (value: string) => (value === "" ? tList("filterBlank") : value);

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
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
      <PopoverContent
        className="w-60 p-2"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          searchRef.current?.focus();
        }}
      >
        <Input
          ref={searchRef}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              apply();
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
        <div className="mt-1.5 flex items-center justify-end gap-1.5 border-t pt-1.5">
          {active && (
            <Button
              size="sm"
              variant="ghost"
              className="h-7 px-2.5 text-muted-foreground"
              onClick={() => {
                onApply([]);
                setOpen(false);
              }}
            >
              {tList("filterReset")}
            </Button>
          )}
          <Button size="sm" variant="ghost" className="h-7 px-2.5" onClick={() => setOpen(false)}>
            {tCommon("cancel")}
          </Button>
          <Button size="sm" className="h-7 px-3" disabled={draft.length === 0} onClick={apply}>
            {tCommon("ok")}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

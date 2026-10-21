"use client";

import { ListPlus, Minus, Plus, TextCursorInput } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

/**
 * Options editor for list-type userfields (preset-list / preset-checklist —
 * feedback iteration #23): instead of a bare textarea the options are real
 * list items with their own rows — rename inline, remove with «−», add with
 * «+» (or Enter). A mode toggle switches to the plain-text bulk mode for
 * pasting a dozen options at once; the app joins/splits the config lines, so
 * Grocy keeps receiving exactly what it always did (one option per line).
 */

type OptionsMode = "items" | "text";

export function FieldOptionsEditor({
  options,
  onChange,
  disabled,
}: {
  /** Current option list (already split/trimmed by the owner). */
  options: readonly string[];
  onChange: (next: string[]) => void;
  disabled?: boolean | undefined;
}) {
  const t = useTranslations("assets");
  const [mode, setMode] = useState<OptionsMode>(options.length > 3 ? "text" : "items");
  const [draft, setDraft] = useState("");
  const addInput = useRef<HTMLInputElement>(null);

  const commitItem = (): void => {
    const value = draft.trim();
    if (value.length === 0 || disabled) return;
    if (!options.some((option) => option.toLocaleLowerCase() === value.toLocaleLowerCase())) {
      onChange([...options, value]);
    }
    setDraft("");
    addInput.current?.focus();
  };

  const rename = (index: number, value: string): void => {
    const next = [...options];
    const trimmed = value.trim();
    if (trimmed.length === 0) return; // clearing an item is what «−» is for
    next[index] = trimmed;
    onChange(next);
  };

  const remove = (index: number): void => {
    onChange(options.filter((_, position) => position !== index));
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <Label>{t("fieldConfig")}</Label>
        {/* Mode toggle: per-item editing vs plain text for bulk input. */}
        <div className="inline-flex rounded-lg border p-0.5" role="group" aria-label={t("optionsModeLabel")}>
          {(
            [
              { value: "items", icon: ListPlus, label: t("optionsModeItems") },
              { value: "text", icon: TextCursorInput, label: t("optionsModeText") },
            ] as const
          ).map(({ value, icon: Icon, label }) => (
            <button
              key={value}
              type="button"
              aria-pressed={mode === value}
              disabled={disabled}
              onClick={() => setMode(value)}
              className={cn(
                "inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors",
                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                mode === value ? "bg-primary/10 text-primary" : "text-muted-foreground hover:text-foreground",
                disabled && "cursor-not-allowed opacity-60",
              )}
            >
              <Icon className="size-3.5" aria-hidden />
              {label}
            </button>
          ))}
        </div>
      </div>

      {mode === "items" ? (
        <div className="space-y-1.5">
          {options.length === 0 && (
            <p className="rounded-lg border border-dashed px-3 py-2.5 text-sm text-muted-foreground">
              {t("optionsEmpty")}
            </p>
          )}
          <ul className="space-y-1.5">
            {options.map((option, index) => (
              <li key={`${option}-${index}`} className="flex items-center gap-1.5">
                <Input
                  value={option}
                  aria-label={t("optionAria", { option })}
                  disabled={disabled}
                  onChange={(event) => rename(index, event.target.value)}
                  className="h-9"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-9 shrink-0 text-muted-foreground hover:text-destructive"
                  aria-label={t("optionRemove", { option })}
                  disabled={disabled}
                  onClick={() => remove(index)}
                >
                  <Minus className="size-4" aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
          <div className="flex items-center gap-1.5">
            <Input
              ref={addInput}
              value={draft}
              placeholder={t("optionAddPlaceholder")}
              aria-label={t("optionAdd")}
              disabled={disabled}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  commitItem();
                }
              }}
              className="h-9"
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="size-9 shrink-0"
              aria-label={t("optionAdd")}
              disabled={disabled || draft.trim().length === 0}
              onClick={commitItem}
            >
              <Plus className="size-4" aria-hidden />
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-1">
          <Textarea
            value={options.join("\n")}
            aria-label={t("fieldConfig")}
            disabled={disabled}
            onChange={(event) =>
              onChange(
                event.target.value
                  .split(/\r\n|\r|\n/)
                  .map((line) => line.trim())
                  .filter((line) => line.length > 0),
              )
            }
            className="min-h-28"
            placeholder={t("optionsTextPlaceholder")}
          />
          <p className="text-xs text-muted-foreground">{t("optionsTextHint")}</p>
        </div>
      )}
    </div>
  );
}

/** Split a stored config into the editable option list (grocy's own rule). */
export function splitOptions(config: string | null | undefined): string[] {
  if (config === null || config === undefined) return [];
  return config
    .split(/\r\n|\r|\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

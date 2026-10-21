"use client";

import { Check, Eye, Loader2, Paperclip, Plus, Upload, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  USERFIELD_TYPES,
  formatFileValue,
  formatLinkValue,
  isChecklistUserfield,
  isFileUserfield,
  isListUserfield,
  joinChecklistValue,
  parseFileValue,
  parseLinkValue,
  splitChecklistValue,
  userfieldInitialValue,
  userfieldOptions,
  type Userfield,
} from "@/lib/grocy/schemas/custom";
import { putFile } from "@/lib/grocy";
import { translateGrocyError } from "@/lib/grocy/errors";
import { useAddUserfieldListValue } from "./use-custom-data";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

/**
 * Dynamic controls for Grocy userfields (design.md §8.7/§10): the complete
 * native type set of Grocy 4.7.1. Values travel as strings (checkbox "1"/"0",
 * preset-checklist comma-joined) exactly like Grocy stores them. List fields
 * support adding a value on the fly — it is appended to the field's config
 * right from the open form.
 */

export type UserfieldValue = string;

export { userfieldInitialValue };

/** Human labels for the userfield type select (masterData message keys). */
export const userfieldTypeLabels = {
  "text-single-line": "typeTextSingle",
  "text-multi-line": "typeTextMulti",
  "number-integral": "typeNumberInt",
  "number-decimal": "typeNumberDecimal",
  "number-currency": "typeNumberCurrency",
  date: "typeDate",
  datetime: "typeDatetime",
  checkbox: "typeCheckbox",
  "preset-list": "typePresetList",
  "preset-checklist": "typePresetChecklist",
  link: "typeLink",
  "link-with-title": "typeLinkWithTitle",
  file: "typeFile",
  image: "typeImage",
} as const satisfies Record<(typeof USERFIELD_TYPES)[number], string>;

const ADD_VALUE = "__add_value__";

/**
 * Shared inline "new value" row (design.md §10): input + confirm/cancel,
 * Enter commits, Escape cancels. The busy state disables everything while
 * the config update is in flight.
 */
function InlineAddValue({
  onCommit,
  onCancel,
  busy,
}: {
  onCommit: (value: string) => void;
  onCancel: () => void;
  busy: boolean;
}) {
  const t = useTranslations("masterData");
  const tCommon = useTranslations("common");
  const [text, setText] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  return (
    <div className="flex gap-1.5">
      <Input
        ref={inputRef}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            if (text.trim().length > 0 && !busy) onCommit(text);
          } else if (event.key === "Escape") {
            event.preventDefault();
            if (!busy) onCancel();
          }
        }}
        placeholder={t("addValuePlaceholder")}
        aria-label={t("addValue")}
        disabled={busy}
        className="h-9"
      />
      <Button
        type="button"
        size="icon"
        className="size-9 shrink-0"
        aria-label={tCommon("add")}
        disabled={busy || text.trim().length === 0}
        onClick={() => onCommit(text)}
      >
        {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}
      </Button>
      <Button
        type="button"
        size="icon"
        variant="outline"
        className="size-9 shrink-0"
        aria-label={tCommon("cancel")}
        disabled={busy}
        onClick={onCancel}
      >
        <X className="size-4" aria-hidden />
      </Button>
    </div>
  );
}

function useCommitNewOption(field: Userfield) {
  const addValue = useAddUserfieldListValue();

  const commit = (text: string, onDone: (option: string) => void): void => {
    const trimmed = text.trim();
    if (trimmed.length === 0) return;
    addValue.mutate(
      { fieldId: field.id, value: trimmed },
      {
        onSuccess: (option) => {
          if (option.length > 0) onDone(option);
        },
      },
    );
  };

  return { commit, busy: addValue.isPending };
}

/** preset-list (and legacy dropdown-list): select + "add value on the fly". */
function PresetListControl({
  field,
  value,
  onChange,
  disabled,
}: {
  field: Userfield;
  value: UserfieldValue;
  onChange: (value: UserfieldValue) => void;
  disabled?: boolean | undefined;
}) {
  const t = useTranslations("masterData");
  const [adding, setAdding] = useState(false);
  const { commit, busy } = useCommitNewOption(field);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const pendingFocusRef = useRef(false);

  // Keyboard flow: after a successful inline add, land on the select that
  // received the new value — but only once it is enabled again (it is
  // disabled while the config update is in flight).
  useEffect(() => {
    if (pendingFocusRef.current && !busy && !adding) {
      pendingFocusRef.current = false;
      triggerRef.current?.focus();
    }
  }, [busy, adding]);

  // Include the current value even when it is missing from the config
  // (legacy rows, or the moment right after an inline add while the
  // definitions query refetches) — the select must never flash empty.
  const options = useMemo(() => {
    const list = userfieldOptions(field);
    return value.length > 0 && !list.includes(value) ? [...list, value] : list;
  }, [field, value]);

  return (
    <div className="space-y-2">
      <Select
        value={value}
        onValueChange={(next) => {
          if (next === ADD_VALUE) {
            setAdding(true);
            return;
          }
          onChange(next);
        }}
        disabled={disabled || busy}
      >
        <SelectTrigger ref={triggerRef} aria-label={field.caption}>
          <SelectValue placeholder={t("none")} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="">{t("none")}</SelectItem>
          {options.map((option) => (
            <SelectItem key={option} value={option}>
              {option}
            </SelectItem>
          ))}
          <SelectSeparator />
          <SelectItem value={ADD_VALUE} className="text-primary">
            <span className="inline-flex items-center gap-1.5">
              <Plus className="size-3.5" aria-hidden />
              {t("addValue")}
            </span>
          </SelectItem>
        </SelectContent>
      </Select>
      {adding && (
        <InlineAddValue
          busy={busy}
          onCancel={() => setAdding(false)}
          onCommit={(text) =>
            commit(text, (option) => {
              onChange(option);
              setAdding(false);
              pendingFocusRef.current = true;
            })
          }
        />
      )}
    </div>
  );
}

/** preset-checklist: toggle chips (comma-joined value) + inline add. */
function ChecklistControl({
  field,
  value,
  onChange,
  disabled,
}: {
  field: Userfield;
  value: UserfieldValue;
  onChange: (value: UserfieldValue) => void;
  disabled?: boolean | undefined;
}) {
  const t = useTranslations("masterData");
  const [adding, setAdding] = useState(false);
  const { commit, busy } = useCommitNewOption(field);
  const pendingChipRef = useRef<string | null>(null);
  const chipRefs = useRef(new Map<string, HTMLButtonElement>());

  // After an inline add the keyboard lands on the newly added chip (once
  // the chips are interactive again — they are disabled while busy).
  useEffect(() => {
    const target = pendingChipRef.current;
    if (target !== null && !busy && !adding) {
      pendingChipRef.current = null;
      chipRefs.current.get(target)?.focus();
    }
  }, [busy, adding]);

  const selected = useMemo(() => splitChecklistValue(value), [value]);
  const options = useMemo(() => {
    const list = userfieldOptions(field);
    for (const item of selected) {
      if (!list.includes(item)) list.push(item);
    }
    return list;
  }, [field, selected]);

  const toggle = (option: string): void => {
    const next = selected.includes(option)
      ? selected.filter((item) => item !== option)
      : [...selected, option];
    onChange(joinChecklistValue(next));
  };

  return (
    <div className="space-y-2">
      {options.length === 0 && !adding && (
        <p className="text-sm text-muted-foreground">{t("noOptions")}</p>
      )}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={field.caption}>
        {options.map((option) => {
          const active = selected.includes(option);
          return (
            <button
              key={option}
              type="button"
              aria-pressed={active}
              disabled={disabled || busy}
              onClick={() => toggle(option)}
              ref={(el) => {
                if (el !== null) chipRefs.current.set(option, el);
                else chipRefs.current.delete(option);
              }}
              className={cn(
                "inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                active
                  ? "border-primary/30 bg-primary/10 text-primary"
                  : "bg-card text-muted-foreground hover:bg-accent hover:text-foreground",
                (disabled || busy) && "cursor-not-allowed opacity-60",
              )}
            >
              {active && <Check className="mr-1 size-3" aria-hidden />}
              {option}
            </button>
          );
        })}
        {!adding && (
          <button
            type="button"
            disabled={disabled || busy}
            onClick={() => setAdding(true)}
            aria-label={t("addValue")}
            className={cn(
              "inline-flex items-center gap-1 rounded-full border border-dashed px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground",
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
              (disabled || busy) && "cursor-not-allowed opacity-60",
            )}
          >
            <Plus className="size-3" aria-hidden />
            {t("addValueShort")}
          </button>
        )}
      </div>
      {adding && (
        <InlineAddValue
          busy={busy}
          onCancel={() => setAdding(false)}
          onCommit={(text) =>
            commit(text, (option) => {
              onChange(joinChecklistValue([...selected, option]));
              setAdding(false);
              pendingChipRef.current = option;
            })
          }
        />
      )}
    </div>
  );
}

/** link-with-title: two inputs, JSON { title, link } like Grocy stores it. */
function LinkWithTitleControl({
  field,
  value,
  onChange,
  disabled,
}: {
  field: Userfield;
  value: UserfieldValue;
  onChange: (value: UserfieldValue) => void;
  disabled?: boolean | undefined;
}) {
  const t = useTranslations("masterData");
  const [link, setLink] = useState(() => parseLinkValue(value));
  const lastEmitted = useRef(value);

  // External value changes (dialog reset, undo) win over local edits.
  useEffect(() => {
    if (value !== lastEmitted.current) {
      lastEmitted.current = value;
      setLink(parseLinkValue(value));
    }
  }, [value]);

  const emit = (): void => {
    const next = formatLinkValue(link);
    lastEmitted.current = next;
    onChange(next);
  };

  return (
    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <Input
        value={link.title}
        onChange={(event) => setLink((prev) => ({ ...prev, title: event.target.value }))}
        onBlur={emit}
        placeholder={t("linkTitlePlaceholder")}
        aria-label={`${field.caption} — ${t("linkTitlePlaceholder")}`}
        disabled={disabled}
      />
      <Input
        type="url"
        value={link.link}
        onChange={(event) => setLink((prev) => ({ ...prev, link: event.target.value }))}
        onBlur={emit}
        placeholder={t("linkUrlPlaceholder")}
        aria-label={`${field.caption} — ${t("linkUrlPlaceholder")}`}
        disabled={disabled}
      />
    </div>
  );
}

/** File names on disk: random prefix + cleaned extension (Grocy pattern). */
function randomStoredName(displayName: string): string | null {
  const cleaned = displayName
    .replace(/[\\/:"*?<>|]+/g, "")
    .replace(/[\r\n]+/g, " ")
    .trim();
  const dot = cleaned.lastIndexOf(".");
  if (dot <= 0 || dot === cleaned.length - 1) return null;
  const extension = cleaned.slice(dot + 1).replace(/[^a-zA-Z0-9]/g, "").slice(0, 8);
  if (extension.length === 0) return null;
  const random = Math.random().toString(36).slice(2, 10);
  return `${random}.${extension.toLowerCase()}`;
}

/**
 * file/image: upload to /files/userfiles immediately on pick (Grocy's own
 * flow also stores the file before the value). Removing or replacing only
 * clears the value — the old file stays on disk so a cancelled dialog can
 * never lose data (RULES.md 1.8: favor reversibility).
 */
function FileControl({
  field,
  value,
  onChange,
  disabled,
}: {
  field: Userfield;
  value: UserfieldValue;
  onChange: (value: UserfieldValue) => void;
  disabled?: boolean | undefined;
}) {
  const t = useTranslations("masterData");
  const tCommon = useTranslations("common");
  const [uploading, setUploading] = useState(false);
  const inputId = useId();
  const current = value.length > 0 ? parseFileValue(value) : null;
  const isImage = field.type === "image";

  const pick = (file: File | undefined): void => {
    if (file === undefined) return;
    const storedName = randomStoredName(file.name);
    if (storedName === null) {
      toast.error(t("fileBadName"));
      return;
    }
    setUploading(true);
    putFile("userfiles", storedName, file)
      .then(() => {
        onChange(formatFileValue({ storedName, displayName: file.name }));
      })
      .catch((error: unknown) => {
        toast.error(translateGrocyError(error, tCommon));
      })
      .finally(() => {
        setUploading(false);
      });
  };

  const fileHref =
    current !== null
      ? `/api/grocy/files/userfiles/${encodeURIComponent(value)}`
      : null;
  const imageHref =
    isImage && current !== null
      ? `/api/grocy/files/userfiles/${encodeURIComponent(value)}?force_serve_as=picture&best_fit_width=320`
      : null;

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <input
          id={inputId}
          type="file"
          accept={isImage ? "image/*" : undefined}
          className="sr-only"
          disabled={disabled || uploading}
          onChange={(event) => {
            pick(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled || uploading}
          onClick={() => document.getElementById(inputId)?.click()}
        >
          {uploading ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : (
            <Upload className="size-4" aria-hidden />
          )}
          {current === null ? t("filePick") : t("fileReplace")}
        </Button>
        {current !== null && (
          <>
            <a
              href={fileHref ?? "#"}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-w-0 items-center gap-1.5 rounded-md px-1 py-1 text-sm text-primary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <Paperclip className="size-3.5 shrink-0" aria-hidden />
              <span className="truncate">{current.displayName}</span>
              {isImage && <Eye className="size-3.5 shrink-0" aria-hidden />}
            </a>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="size-8 shrink-0 text-muted-foreground hover:text-destructive"
              aria-label={t("fileRemove")}
              disabled={disabled || uploading}
              onClick={() => onChange("")}
            >
              <X className="size-4" aria-hidden />
            </Button>
          </>
        )}
      </div>
      {imageHref !== null && (
        // eslint-disable-next-line @next/next/no-img-element -- BFF-provided user content, no static import
        <img
          src={imageHref}
          alt={current?.displayName ?? field.caption}
          className="max-h-40 rounded-lg border object-contain"
          loading="lazy"
        />
      )}
    </div>
  );
}

export function UserfieldControl({
  field,
  value,
  onChange,
  disabled,
}: {
  field: Userfield;
  value: UserfieldValue;
  onChange: (value: UserfieldValue) => void;
  disabled?: boolean | undefined;
}) {
  const t = useTranslations("masterData");

  if (isChecklistUserfield(field)) {
    return <ChecklistControl field={field} value={value} onChange={onChange} disabled={disabled} />;
  }
  if (isListUserfield(field)) {
    return <PresetListControl field={field} value={value} onChange={onChange} disabled={disabled} />;
  }
  if (isFileUserfield(field)) {
    return <FileControl field={field} value={value} onChange={onChange} disabled={disabled} />;
  }

  switch (field.type) {
    case "text-single-line":
      return (
        <Input
          type="text"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled}
          aria-label={field.caption}
        />
      );
    case "text-multi-line":
      return (
        <Textarea
          value={value}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled}
          aria-label={field.caption}
        />
      );
    case "number-integral":
      return (
        <Input
          type="number"
          step="1"
          inputMode="numeric"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled}
          aria-label={field.caption}
        />
      );
    case "number-decimal":
    case "number-currency":
      return (
        <Input
          type="number"
          step="any"
          inputMode="decimal"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled}
          aria-label={field.caption}
        />
      );
    case "date":
      return (
        <Input
          type="date"
          value={value.length >= 10 ? value.slice(0, 10) : value}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled}
          aria-label={field.caption}
        />
      );
    case "datetime":
      return (
        <Input
          type="datetime-local"
          value={value.replace(" ", "T").slice(0, 16)}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled}
          aria-label={field.caption}
        />
      );
    case "checkbox":
      return (
        <label className="flex min-h-9 items-center gap-2 text-sm">
          <Checkbox
            checked={value === "1"}
            onCheckedChange={(checked) => onChange(checked === true ? "1" : "0")}
            disabled={disabled}
            aria-label={field.caption}
          />
        </label>
      );
    case "link":
      return (
        <Input
          type="url"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="https://…"
          disabled={disabled}
          aria-label={field.caption}
        />
      );
    case "link-with-title":
      return (
        <LinkWithTitleControl field={field} value={value} onChange={onChange} disabled={disabled} />
      );
    default:
      // Unknown types (or data created by other clients) stay editable as
      // plain text — never block saving an object because of a field.
      return (
        <Input
          value={value}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled}
          aria-label={field.caption}
          placeholder={t("unknownTypePlaceholder")}
        />
      );
  }
}

/** Compact read-only rendering of a userfield value (detail dialogs): checklist
 *  shows its selection, link-with-title its title, file/image the name. */
export function formatUserfieldValue(field: Userfield, value: string): string {
  if (value.length === 0) return "";
  switch (field.type) {
    case "preset-checklist":
      return splitChecklistValue(value).join(", ");
    case "link-with-title": {
      const link = parseLinkValue(value);
      return link.title.length > 0 ? link.title : link.link;
    }
    case "file":
    case "image":
      return parseFileValue(value)?.displayName ?? "";
    default:
      return value;
  }
}

/** Framed "custom fields" block for edit forms (product/chore/battery/…):
 *  one control per field, hidden entirely when the entity has none defined.
 *  The controls carry their own aria-labels, so the visible caption is plain. */
export function UserfieldSection({
  fields,
  values,
  onChange,
  disabled,
  label,
}: {
  fields: Userfield[];
  values: Record<string, string>;
  onChange: (name: string, value: string) => void;
  disabled?: boolean | undefined;
  label: string;
}) {
  if (fields.length === 0) return null;
  return (
    <div className="space-y-3 rounded-lg border bg-muted/20 p-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
      {fields.map((field) => (
        <div key={field.id} className="space-y-1.5">
          <p className="text-sm font-medium leading-none">{field.caption}</p>
          <UserfieldControl
            field={field}
            value={values[field.name] ?? ""}
            onChange={(value) => onChange(field.name, value)}
            disabled={disabled}
          />
        </div>
      ))}
    </div>
  );
}

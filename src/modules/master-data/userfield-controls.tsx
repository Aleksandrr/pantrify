"use client";

import { useTranslations } from "next-intl";
import {
  USERFIELD_TYPES,
  isChecklistUserfield,
  isFileUserfield,
  isListUserfield,
  parseFileValue,
  parseLinkValue,
  splitChecklistValue,
  userfieldInitialValue,
  type Userfield,
} from "@/lib/grocy/schemas/custom";
import { PresetListControl, ChecklistControl, LinkWithTitleControl } from "./userfield-basic-controls";
import { FileControl } from "./userfield-file-control";
import { formatPrice } from "@/lib/format";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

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
 *  shows its selection, link-with-title its title, file/image the name.
 *  Iteration #64: `number-currency` renders through Intl currency formatting
 *  (formatPrice) when `options.currency` is supplied — the system_config
 *  currency via useCurrency(). Data paths that pass no options (CSV/XLSX
 *  export, search haystack, record titles) keep the raw stored string. */
export function formatUserfieldValue(
  field: Userfield,
  value: string,
  options?: { currency?: string; locale?: string },
): string {
  if (value.length === 0) return "";
  switch (field.type) {
    case "number-currency": {
      const currency = options?.currency;
      if (currency === undefined) return value;
      // Comma-decimal strings (hand-edited rows) parse too; anything
      // non-numeric falls back to the raw string instead of "NaN ₽".
      const parsed = Number(value.replace(",", "."));
      if (!Number.isFinite(parsed)) return value;
      return formatPrice(parsed, currency, options?.locale ?? "ru");
    }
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

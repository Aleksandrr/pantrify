"use client";

import { useTranslations } from "next-intl";
import { USERFIELD_TYPES, userfieldOptions, type Userfield } from "@/lib/grocy/schemas/custom";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

/**
 * Dynamic control for a Grocy userfield (design.md §8.7): maps the field
 * type to the matching input. Values travel as strings (checkbox: "1"/"0")
 * exactly like Grocy stores them.
 */

export type UserfieldValue = string;

export function userfieldInitialValue(field: Userfield, current: string | undefined): string {
  if (current !== undefined) return current;
  if (field.type === "checkbox") return "0";
  if (field.default_value !== null && field.default_value.length > 0) return field.default_value;
  return "";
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
  disabled?: boolean;
}) {
  const t = useTranslations("masterData");

  switch (field.type) {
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
    case "dropdown-list":
    case "preset-list": {
      const options = userfieldOptions(field);
      const selectValue = options.includes(value) || value.length === 0 ? value : "__other";
      return (
        <Select value={selectValue} onValueChange={onChange} disabled={disabled}>
          <SelectTrigger aria-label={field.caption}>
            <SelectValue placeholder={t("none")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="">{t("none")}</SelectItem>
            {options.map((option) => (
              <SelectItem key={option} value={option}>
                {option}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      );
    }
    default:
      return (
        <Input
          value={value}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled}
          aria-label={field.caption}
        />
      );
  }
}

/** Human labels for the userfield type select (masterData message keys). */
export const userfieldTypeLabels = {
  "text-single-line": "typeTextSingle",
  "text-multi-line": "typeTextMulti",
  "number-integral": "typeNumberInt",
  "number-decimal": "typeNumberDecimal",
  date: "typeDate",
  datetime: "typeDatetime",
  checkbox: "typeCheckbox",
  "dropdown-list": "typeDropdown",
  "preset-list": "typePreset",
} as const satisfies Record<(typeof USERFIELD_TYPES)[number], string>;

"use client";

import { Eye, Loader2, Paperclip, Upload, X } from "lucide-react";
import { useId, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  formatFileValue,
  parseFileValue,
  type Userfield,
} from "@/lib/grocy/schemas/custom";
import { putFile } from "@/lib/grocy";
import { translateGrocyError } from "@/lib/grocy/errors";
import { type UserfieldValue } from "./userfield-controls";
import { Button } from "@/components/ui/button";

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
export function FileControl({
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


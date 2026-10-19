"use client";

import { ImageIcon, Trash2, Upload } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import type { PictureChange, PictureGroup } from "@/lib/grocy/pictures";
import { buildPictureFileName } from "@/lib/grocy/pictures";
import { grocyPictureUrl } from "@/lib/grocy/file-url";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Picture picker for product/recipe forms (design.md §11): preview + upload +
 * remove. Nothing touches the server here — the file is uploaded by the save
 * flow AFTER the row itself is saved (Grocy semantics, cancel-safe).
 */
export function PictureField({
  group,
  currentFileName,
  change,
  onPick,
  disabled,
  alt,
}: {
  group: PictureGroup;
  currentFileName: string | null;
  change: PictureChange;
  onPick: (change: PictureChange) => void;
  disabled?: boolean | undefined;
  alt: string;
}) {
  const t = useTranslations("masterData");
  const [inputKey, setInputKey] = useState(0);

  const pickedFile = change.mode === "replace" ? change.file : null;
  // Object URL lives in a memo with an effect-managed revoke — no setState in effects.
  const objectUrl = useMemo(() => (pickedFile !== null ? URL.createObjectURL(pickedFile) : null), [pickedFile]);
  useEffect(
    () => () => {
      if (objectUrl !== null) URL.revokeObjectURL(objectUrl);
    },
    [objectUrl],
  );

  const previewSrc = useMemo(() => {
    if (objectUrl !== null) return objectUrl;
    if (currentFileName !== null && currentFileName.length > 0 && change.mode !== "remove") {
      return grocyPictureUrl(group, currentFileName, 200);
    }
    return null;
  }, [objectUrl, currentFileName, change.mode, group]);

  const onFile = (file: File | null): void => {
    if (file === null) return;
    const oldFileName = currentFileName ?? null;
    onPick({ mode: "replace", file, fileName: buildPictureFileName(file.name), oldFileName });
    // Allow re-picking the same file after a change of mind.
    setInputKey((value) => value + 1);
  };

  const remove = (): void => {
    if (change.mode === "replace") {
      // Nothing was uploaded yet — dropping the pick just goes back to keep.
      onPick({ mode: "keep" });
    } else {
      onPick({ mode: "remove", oldFileName: currentFileName ?? null });
    }
    setInputKey((value) => value + 1);
  };

  const hasPicture = previewSrc !== null;

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium leading-none">{t("pictureLabel")}</p>
      <div className="flex items-start gap-3">
        <div
          className={cn(
            "flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border bg-muted/30",
            !hasPicture && "text-muted-foreground",
          )}
        >
          {previewSrc !== null ? (
            // BFF-served pictures may 404 for stale rows — degrade to the icon.
            <img
              src={previewSrc}
              alt={alt}
              className="size-full object-cover"
              onError={(event) => {
                event.currentTarget.style.display = "none";
              }}
            />
          ) : (
            <ImageIcon className="size-8" aria-hidden />
          )}
        </div>
        <div className="flex flex-col gap-2">
          <Button type="button" variant="outline" size="sm" disabled={disabled} asChild>
            <label htmlFor={`picture-${group}`}>
              <Upload className="size-4" aria-hidden />
              {change.mode === "replace" ? t("pictureReplace") : t("pictureUpload")}
            </label>
          </Button>
          <input
            key={inputKey}
            id={`picture-${group}`}
            type="file"
            accept="image/*"
            className="sr-only"
            disabled={disabled}
            onChange={(event) => onFile(event.target.files?.[0] ?? null)}
          />
          {hasPicture && (
            <Button type="button" variant="ghost" size="sm" className="text-muted-foreground hover:text-destructive" disabled={disabled} onClick={remove}>
              <Trash2 className="size-4" aria-hidden />
              {t("pictureRemove")}
            </Button>
          )}
          {change.mode === "remove" && <p className="text-xs text-muted-foreground">{t("pictureRemoveHint")}</p>}
        </div>
      </div>
    </div>
  );
}

"use client";

import { Pencil, Plus, Search, Trash2, Wrench } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { EquipmentFormDialog } from "./household-dialogs";
import { UserfieldFacts } from "./household-ui";
import { useDeleteEquipment, useEquipment } from "./use-household";
import { grocyFileUrl } from "@/lib/grocy/file-url";
import type { Equipment } from "@/lib/grocy/schemas/household";
import { translateGrocyError } from "@/lib/grocy/errors";
import { DeleteConfirmDialog } from "@/modules/master-data/master-data-dialogs";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { RichText } from "./rich-text";

/** One-line preview: strip HTML tags from the description. */
function descriptionPreview(value: string | null): string {
  if (value === null || value.trim().length === 0) return "";
  return value
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

/** Equipment details: full description + manual file link. */
function EquipmentDetailDialog({ item, onClose, onEdit }: { item: Equipment; onClose: () => void; onEdit: () => void }) {
  const t = useTranslations("household");
  const tCommon = useTranslations("common");
  const manualUrl =
    item.instruction_manual_file_name !== null && item.instruction_manual_file_name.length > 0
      ? grocyFileUrl("equipmentmanuals", item.instruction_manual_file_name)
      : null;
  return (
    <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="pr-6">{item.name}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <RichText value={item.description} />
          <UserfieldFacts entityKey="equipment" values={item.userfields} />
          {manualUrl !== null ? (
            <Button asChild variant="outline" size="sm">
              <a href={manualUrl} target="_blank" rel="noopener noreferrer">
                {t("openManual")}
              </a>
            </Button>
          ) : (
            <p className="text-xs text-muted-foreground">{t("manualNone")}</p>
          )}
          <div className="flex justify-end border-t pt-3">
            <Button size="sm" variant="outline" onClick={onEdit}>
              {tCommon("edit")}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Equipment tab: reference cards with descriptions and manuals (plans/005). */
export function EquipmentTab() {
  const t = useTranslations("household");
  const tCommon = useTranslations("common");
  const { data: equipment, isLoading, isError, error, refetch } = useEquipment();
  const remove = useDeleteEquipment();

  const [search, setSearch] = useState("");
  const [detail, setDetail] = useState<Equipment | null>(null);
  const [formTarget, setFormTarget] = useState<Equipment | null | undefined>(undefined);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);

  const needle = search.trim().toLowerCase();
  const visible = useMemo(() => {
    const rows = [...(equipment ?? [])].sort((a, b) => a.name.localeCompare(b.name, "ru"));
    if (needle.length === 0) return rows;
    return rows.filter((row) => {
      const haystack = `${row.name} ${descriptionPreview(row.description)}`.toLowerCase();
      return haystack.includes(needle);
    });
  }, [equipment, needle]);

  if (isError) {
    return (
      <Alert variant="destructive" className="mt-4">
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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-44 flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t("searchEquipment")}
            className="pl-9"
            aria-label={t("searchEquipment")}
            type="search"
          />
        </div>
        <Button size="sm" onClick={() => setFormTarget(null)}>
          <Plus className="size-4" aria-hidden />
          {t("addEquipment")}
        </Button>
      </div>

      {isLoading ? (
        <div className="space-y-2" aria-busy="true">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-16 w-full rounded-xl" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="space-y-3 rounded-xl border border-dashed py-10 text-center">
          <p className="text-sm font-medium">
            {equipment === undefined || equipment.length === 0 ? t("emptyEquipment") : tCommon("empty")}
          </p>
        </div>
      ) : (
        <ul className="divide-y overflow-hidden rounded-xl border bg-card">
          {visible.map((row) => {
            const preview = descriptionPreview(row.description);
            const hasManual = row.instruction_manual_file_name !== null && row.instruction_manual_file_name.length > 0;
            return (
              <li key={row.id} className="group flex items-center gap-3 px-3.5 py-3 transition-colors hover:bg-muted/30">
                <Wrench className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => setDetail(row)}
                    className="flex w-full items-center gap-1 text-left text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    <span className="truncate">{row.name}</span>
                  </button>
                  {preview.length > 0 && <p className="mt-0.5 truncate text-xs text-muted-foreground">{preview}</p>}
                </div>
                {hasManual && (
                  <span className="hidden shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary sm:inline">
                    {t("manualLabel")}
                  </span>
                )}
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-8 rounded-lg text-muted-foreground hover:text-foreground md:opacity-0 md:transition-opacity md:group-hover:opacity-100 md:focus-visible:opacity-100"
                    onClick={() => setFormTarget(row)}
                    aria-label={`${tCommon("edit")} — ${row.name}`}
                  >
                    <Pencil className="size-4" aria-hidden />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-8 rounded-lg text-muted-foreground hover:text-destructive md:opacity-0 md:transition-opacity md:group-hover:opacity-100 md:focus-visible:opacity-100"
                    onClick={() => setDeleteTarget({ id: row.id, name: row.name })}
                    aria-label={`${tCommon("remove")} — ${row.name}`}
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {detail !== null && (
        <EquipmentDetailDialog
          item={detail}
          onClose={() => setDetail(null)}
          onEdit={() => {
            setDetail(null);
            setFormTarget(detail);
          }}
        />
      )}
      {formTarget !== undefined && (
        <EquipmentFormDialog equipment={formTarget} onClose={() => setFormTarget(undefined)} />
      )}
      {deleteTarget !== null && (
        <DeleteConfirmDialog
          name={deleteTarget.name}
          busy={remove.isPending}
          onConfirm={() => {
            remove.mutate(deleteTarget.id, { onSettled: () => setDeleteTarget(null) });
          }}
          onClose={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}

"use client";

import { ListPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  useEntityUserfields,
  useSaveUserentity,
  useUserentities,
  useUserobjects,
} from "@/modules/master-data/use-custom-data";
import {
  useCreateSectionLifecycle,
  useDeleteJournal,
  useEnableJournal,
} from "./use-lifecycle";
import { IconPicker } from "./icon-picker";
import { autoSlug } from "@/lib/slug";
import { journalEntityName, userentityFieldKey, type Userentity } from "@/lib/grocy/schemas/custom";
import { translateGrocyError } from "@/lib/grocy/errors";
import { DeleteConfirmDialog } from "@/modules/master-data/master-data-dialogs";
// Same-family dialog: section fields manager opened right from the section
// editor (iteration #38). The mutual import with asset-dialogs.tsx (which
// re-exports this dialog) is safe — both symbols are hoisted function
// declarations used only at render time.
import { SectionFieldsDialog } from "./asset-dialogs";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

/**
 * Section editor (moved out of asset-dialogs, iteration #14): caption /
 * icon / description / sidebar visibility plus the lifecycle journal —
 * a "keep a journal" checkbox when creating (creates the field kit and the
 * hidden journal entity) and the same control as a toggle when editing
 * (enable = ensure kit parts; disable = confirmed journal deletion).
 */

export function UserentityDialog({
  entity,
  onClose,
}: {
  entity: Userentity | null;
  onClose: () => void;
}) {
  const t = useTranslations("assets");
  const tCommon = useTranslations("common");
  const save = useSaveUserentity();
  const createLifecycle = useCreateSectionLifecycle();
  const enableJournal = useEnableJournal();
  const deleteJournal = useDeleteJournal();
  const { data: entities } = useUserentities();
  const { data: objects } = useUserobjects();
  const { data: fields } = useEntityUserfields(entity !== null ? userentityFieldKey(entity.name) : "");

  const [caption, setCaption] = useState(entity?.caption ?? "");
  const [description, setDescription] = useState(entity?.description ?? "");
  const [iconCssClass, setIconCssClass] = useState(entity?.icon_css_class ?? "");
  const [showInSidebar, setShowInSidebar] = useState<boolean>(entity?.show_in_sidebar_menu ?? true);
  const [keepJournal, setKeepJournal] = useState(true);
  const [disableJournalOpen, setDisableJournalOpen] = useState(false);
  const [fieldsManagerOpen, setFieldsManagerOpen] = useState(false);
  const [touched, setTouched] = useState(false);

  const journal =
    entity !== null
      ? (entities ?? []).find((item) => item.name === journalEntityName(entity.id)) ?? null
      : null;
  const journalRowCount =
    journal !== null ? (objects ?? []).filter((row) => row.userentity_id === journal.id).length : 0;

  const captionInvalid = touched && caption.trim().length === 0;
  const busy =
    save.isPending ||
    createLifecycle.isPending ||
    enableJournal.isPending ||
    deleteJournal.isPending;

  const submit = (): void => {
    const trimmed = caption.trim();
    if (trimmed.length === 0) {
      setTouched(true);
      return;
    }
    const name = entity?.name ?? autoSlug(trimmed, "razdel");
    const iconClass = iconCssClass.trim().length > 0 ? iconCssClass.trim() : null;
    save.mutate(
      {
        id: entity?.id ?? null,
        // Technical name: transliterated caption for new sections, immutable after that.
        name,
        caption: trimmed,
        description: description.trim(),
        showInSidebar,
        iconCssClass: iconClass,
      },
      {
        onSuccess: (createdId: number | null) => {
          if (entity !== null || createdId === null || !keepJournal) {
            onClose();
            return;
          }
          const section: Userentity = {
            id: createdId,
            name,
            caption: trimmed,
            description: description.trim().length > 0 ? description.trim() : null,
            show_in_sidebar_menu: showInSidebar,
            icon_css_class: iconClass,
            row_created_timestamp: new Date().toISOString(),
          };
          // The section row exists already — a kit failure only means the
          // journal toggle stays off; the section itself is saved.
          createLifecycle.mutate(section, { onSettled: onClose });
        },
      },
    );
  };

  return (
    <>
      <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
        <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {entity === null ? t("newEntity") : `${tCommon("edit")} · ${entity.caption}`}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="userentity-name">{t("entityCaption")}</Label>
            <Input
              id="userentity-name"
              value={caption}
              onChange={(event) => setCaption(event.target.value)}
              onBlur={() => setTouched(true)}
              autoFocus
            />
            {captionInvalid && (
              <p className="text-sm text-destructive" role="alert">
                {t("entityCaptionRequired")}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label>{t("entityIcon")}</Label>
            <IconPicker
              value={iconCssClass.length > 0 ? iconCssClass : null}
              onChange={(next) => setIconCssClass(next ?? "")}
              disabled={busy}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="userentity-desc">{t("entityDescription")}</Label>
            <Textarea
              id="userentity-desc"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              className="min-h-20"
            />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={showInSidebar} onCheckedChange={(checked) => setShowInSidebar(checked === true)} />
            {t("entityShowInSidebar")}
          </label>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={entity === null ? keepJournal : journal !== null}
              onCheckedChange={(checked) => {
                if (entity === null) {
                  setKeepJournal(checked === true);
                  return;
                }
                if (checked) enableJournal.mutate(entity);
                else setDisableJournalOpen(true);
              }}
              disabled={busy}
            />
            {t("journalToggle")}
          </label>
          {/* Section fields (iteration #38): the editor used to manage the
              section's shape only through the page's chip — now the fields
              manager is one click away while editing. New sections get the
              button AFTER they exist (nothing to manage yet). */}
          {entity !== null && (
            <div className="flex items-center justify-between gap-2 rounded-lg border bg-muted/40 px-3 py-2">
              <span className="min-w-0 truncate text-sm text-muted-foreground">
                {t("manageFieldsCount", { count: (fields ?? []).length })}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="shrink-0"
                onClick={() => setFieldsManagerOpen(true)}
              >
                <ListPlus className="size-4" aria-hidden />
                {t("manageFields")}
              </Button>
            </div>
          )}
          {save.isError && (
            <p className="text-sm text-destructive" role="alert">
              {translateGrocyError(save.error, tCommon)}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
            {tCommon("cancel")}
          </Button>
          <Button type="button" onClick={submit} disabled={busy}>
            {tCommon("save")}
          </Button>
        </DialogFooter>
        </DialogContent>
      </Dialog>

      {disableJournalOpen && journal !== null && entity !== null && (
        <DeleteConfirmDialog
          name={entity.caption}
          title={t("journalDisableTitle")}
          hint={t("journalDisableHint", { count: journalRowCount })}
          busy={deleteJournal.isPending}
          onClose={() => setDisableJournalOpen(false)}
          onConfirm={() => deleteJournal.mutate(journal, { onSettled: () => setDisableJournalOpen(false) })}
        />
      )}

      {fieldsManagerOpen && entity !== null && (
        <SectionFieldsDialog
          entity={entity}
          fields={fields ?? []}
          onClose={() => setFieldsManagerOpen(false)}
        />
      )}
    </>
  );
}

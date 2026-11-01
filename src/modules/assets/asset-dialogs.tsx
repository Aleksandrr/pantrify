"use client";

import { Pencil, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useEntityUserfieldValues, useEntityUserfields } from "@/modules/master-data/use-custom-data";
import { useJournalEntity, useSaveUserobjectWithJournal } from "./use-lifecycle";
import { UserfieldControl } from "@/modules/master-data/userfield-controls";
import { useCurrentUser, userDisplayName } from "@/modules/user/use-current-user";
import { userentityFieldKey, type Userentity, type Userfield, type UserobjectRow } from "@/lib/grocy/schemas/custom";
import { translateGrocyError } from "@/lib/grocy/errors";
import { AssetDeleteDialog, UserfieldDialog } from "./userfield-dialogs";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";

/**
 * Asset dialogs (moved from master data, iteration #10; iteration #11 — no
 * technical fields): the entity editor (caption / icon picker / sidebar
 * visibility), the section FIELDS editor (list + order, iteration #22) and
 * the record editor. The technical names (latin slugs) are auto-generated
 * from the captions via transliteration — the user never types an
 * identifier. Forms stay dialogs — details are full pages (asset-view).
 *
 * Iteration #42: the field editors and the delete confirmation moved to
 * userfield-dialogs.tsx (500-line limit, RULES.md 1.11); re-exports keep
 * the old import paths working. This file keeps the RECORD editor.
 *
 * Iteration #59: the «Поля · N» header button (fields manager shortcut,
 * #38) is GONE from the record dialog — the user called it unnecessary
 * here (the fields live in the section view), and its shrink-0 width
 * overflowed the dialog card on narrow screens (the "кривая форма"
 * report). The per-field pencil/trash (#39/#40) stay. The header keeps
 * min-w-0 so a long «Изменить · <caption>» truncates instead of
 * overflowing the card.
 */

export { UserentityDialog } from "./entity-dialog";
export { AssetDeleteDialog, SectionFieldsDialog, UserfieldDialog, type AssetDeleteTarget } from "./userfield-dialogs";

export function UserobjectDialog({
  entity,
  object,
  canManageFields = false,
  onClose,
}: {
  entity: Userentity;
  object: UserobjectRow | null;
  /** Gates the per-field pencil / trash in the form (MASTER_DATA_EDIT).
   *  The «Поля · N» fields-manager shortcut was removed from this dialog
   *  in iteration #59 — the manager opens from the section view. */
  canManageFields?: boolean;
  onClose: () => void;
}) {
  const t = useTranslations("assets");
  const tCommon = useTranslations("common");
  // Iteration #40: the save goes through the journaling hook — when the
  // section keeps a journal, every changed field lands in the history too
  // (best-effort after the record PUT, exactly like status transitions).
  const save = useSaveUserobjectWithJournal();
  const entityKey = userentityFieldKey(entity.name);
  const journal = useJournalEntity(entity);
  const { data: user } = useCurrentUser();
  // Back-filled values (use-custom-data): when the field definitions arrive
  // after the dialog mounts, stored values are not wiped on save (gotchas №32).
  const [values, setValue] = useEntityUserfieldValues(entityKey, object?.values ?? null);
  const { data: fields } = useEntityUserfields(entityKey);
  // Iteration #39: the per-field pencil opens the field editor directly —
  // renaming/retyping one field no longer requires the full fields manager.
  // undefined — closed; a field — editing it.
  const [editingField, setEditingField] = useState<Userfield | null | undefined>(undefined);
  // Iteration #40: the trash beside the pencil deletes the field definition
  // (confirmed) — the row disappears from the form once the query refetches.
  const [deleteFieldTarget, setDeleteFieldTarget] = useState<Userfield | null>(null);

  const submit = (): void => {
    save.mutate(
      {
        section: entity,
        recordId: object?.id ?? null,
        values,
        previous: object?.values ?? {},
        fields: fields ?? [],
        journal,
        author: user !== null && user !== undefined ? userDisplayName(user) : "",
      },
      { onSuccess: onClose },
    );
  };

  return (
    <>
      <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            {/* min-w-0 (iteration #59): a grid item of the dialog's scroll
                region defaults to min-width:auto — a long caption plus the
                (removed) header button pushed this row 58–84px past the
                card edge. Now the title simply truncates. */}
            <div className="flex min-w-0 items-center justify-between gap-2 sm:pr-8">
              <DialogTitle className="min-w-0 truncate">
                {object === null
                  ? `${t("newRecord")} · ${entity.caption}`
                  : `${tCommon("edit")} · ${entity.caption}`}
              </DialogTitle>
            </div>
          </DialogHeader>
        {/* min-w-0 (итерация #60): второй grid-item области прокрутки — как
            заголовок в #59, тело формы обязано уметь сжиматься ниже
            min-content'а своих строк, иначе длинные подписи полей («Очень
            длинное название поля…») распирают auto-трек на сотни пикселей:
            на мобиле появляются ОБЕ полосы прокрутки — ровно симптом
            «контент не влазит и не растягивает модалку». Подписи внутри
            уже с min-w-0 truncate — ужимаются до карточки. */}
        <div className="min-w-0 space-y-4">
          {(fields ?? []).length === 0 && (
            <p className="text-sm text-muted-foreground">{t("fieldsEmpty")}</p>
          )}
          {(fields ?? []).map((field) => (
            <div key={field.id} className="space-y-2">
              {/* Iteration #39/#40: the label line carries a pencil (edit
                  this exact field) and a trash (delete the definition) —
                  gated by MASTER_DATA_EDIT, same as the «Поля · N» button. */}
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor={`uf-${field.name}`} className="min-w-0 truncate">
                  {field.caption}
                </Label>
                {canManageFields && (
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-7 rounded-md text-muted-foreground hover:text-foreground"
                      aria-label={`${tCommon("edit")} — ${field.caption}`}
                      title={t("editFieldHint")}
                      disabled={save.isPending}
                      onClick={() => setEditingField(field)}
                    >
                      <Pencil className="size-3.5" aria-hidden />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-7 rounded-md text-muted-foreground hover:text-destructive"
                      aria-label={`${tCommon("remove")} — ${field.caption}`}
                      title={t("deleteFieldActionHint")}
                      disabled={save.isPending}
                      onClick={() => setDeleteFieldTarget(field)}
                    >
                      <Trash2 className="size-3.5" aria-hidden />
                    </Button>
                  </div>
                )}
              </div>
              <UserfieldControl
                field={field}
                value={values[field.name] ?? ""}
                onChange={(value) => setValue(field.name, value)}
                disabled={save.isPending}
              />
            </div>
          ))}
          {save.isError && (
            <p className="text-sm text-destructive" role="alert">
              {translateGrocyError(save.error, tCommon)}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>
            {tCommon("cancel")}
          </Button>
          <Button type="button" onClick={submit} disabled={save.isPending}>
            {tCommon("save")}
          </Button>
        </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Per-field editor (iteration #39): same live-refresh contract as the
          manager — the field definition query is invalidated on save, the
          form re-renders with the new caption/type, values survive. */}
      {editingField !== undefined && (
        <UserfieldDialog
          entityKey={entityKey}
          field={editingField}
          onClose={() => setEditingField(undefined)}
        />
      )}

      {/* Per-field delete (iteration #40): confirmed, same as the fields
          manager's trash — the form drops the row on refetch. */}
      {deleteFieldTarget !== null && (
        <AssetDeleteDialog
          target={{ kind: "field", id: deleteFieldTarget.id, name: deleteFieldTarget.caption }}
          onClose={() => setDeleteFieldTarget(null)}
        />
      )}
    </>
  );
}

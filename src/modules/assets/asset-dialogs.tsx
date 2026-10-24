"use client";

import { ArrowDown, ArrowUp, ListPlus, Pencil, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  useDeleteUserfieldDefinition,
  useEntityUserfieldValues,
  useSaveUserfieldDefinition,
  useEntityUserfields,
  useSetUserfieldOrder,
} from "@/modules/master-data/use-custom-data";
import { useDeleteAssetRecord, useDeleteSection, useJournalEntity, useSaveUserobjectWithJournal } from "./use-lifecycle";
import { UserfieldControl, userfieldTypeLabels } from "@/modules/master-data/userfield-controls";
import { useCurrentUser, userDisplayName } from "@/modules/user/use-current-user";
import { autoSlug } from "@/lib/slug";
import {
  USERFIELD_TYPES,
  sortUserfields,
  userentityFieldKey,
  type Userentity,
  type Userfield,
  type UserfieldType,
  type UserobjectRow,
} from "@/lib/grocy/schemas/custom";
import { FieldOptionsEditor, splitOptions } from "./options-editor";
import { translateGrocyError } from "@/lib/grocy/errors";
import { DeleteConfirmDialog } from "@/modules/master-data/master-data-dialogs";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/**
 * Asset dialogs (moved from master data, iteration #10; iteration #11 — no
 * technical fields): the entity editor (caption / icon picker / sidebar
 * visibility), the section FIELDS editor (list + order, iteration #22) and
 * the record editor. The technical names (latin slugs) are auto-generated
 * from the captions via transliteration — the user never types an
 * identifier. Forms stay dialogs — details are full pages (asset-view).
 */

export { UserentityDialog } from "./entity-dialog";

export function UserfieldDialog({
  entityKey,
  field,
  createSortNumber,
  onClose,
}: {
  /** The entity the field belongs to: a standard registry ("products",
   *  "chores"…) or a custom section ("userentity-<name>"). */
  entityKey: string;
  field: Userfield | null;
  /** Explicit sort_number for a NEW field so it lands below the existing
   *  ones (sortUserfields orders NULLs first). */
  createSortNumber?: number | undefined;
  onClose: () => void;
}) {
  const t = useTranslations("assets");
  const tMaster = useTranslations("masterData");
  const tCommon = useTranslations("common");
  const save = useSaveUserfieldDefinition();
  const [caption, setCaption] = useState(field?.caption ?? "");
  const [type, setType] = useState<string>(field?.type ?? "text-single-line");
  // List options live as real items (iteration #23): the dialog edits an
  // array; the config string is joined only on save (grocy: one per line).
  const [options, setOptions] = useState<string[]>(() => splitOptions(field?.config));
  const [showAsColumn, setShowAsColumn] = useState(field?.show_as_column_in_tables === true);
  const [inputRequired, setInputRequired] = useState(field?.input_required === true);
  const [touched, setTouched] = useState(false);
  // Native list types (config = one option per line). "dropdown-list" keeps
  // working for definitions created by older app releases.
  const needsOptions =
    type === "preset-list" || type === "preset-checklist" || type === "dropdown-list";

  const submit = (): void => {
    const trimmed = caption.trim();
    if (trimmed.length === 0) {
      setTouched(true);
      return;
    }
    save.mutate(
      {
        id: field?.id ?? null,
        entity: entityKey,
        // Technical name: transliterated caption for new fields, immutable after that.
        name: field?.name ?? autoSlug(trimmed, "pole"),
        caption: trimmed,
        type,
        config: needsOptions ? options.join("\n") : "",
        showAsColumn,
        inputRequired,
        ...(field === null && createSortNumber !== undefined ? { sortNumber: createSortNumber } : {}),
      },
      { onSuccess: onClose },
    );
  };

  return (
    <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {field === null ? t("newField") : `${tCommon("edit")} · ${field.caption}`}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="userfield-caption">{t("fieldCaption")}</Label>
            <Input
              id="userfield-caption"
              value={caption}
              onChange={(event) => setCaption(event.target.value)}
              onBlur={() => setTouched(true)}
              autoFocus
            />
            {touched && caption.trim().length === 0 && (
              <p className="text-sm text-destructive" role="alert">
                {t("entityCaptionRequired")}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="userfield-type">{t("fieldType")}</Label>
            <Select value={type} onValueChange={setType}>
              <SelectTrigger id="userfield-type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {USERFIELD_TYPES.map((typeOption) => (
                  <SelectItem key={typeOption} value={typeOption}>
                    {tMaster(userfieldTypeLabels[typeOption])}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {needsOptions && (
            <FieldOptionsEditor options={options} onChange={setOptions} disabled={save.isPending} />
          )}
          {/* Two behavior flags side by side (iteration #36): same rhythm,
              same height — no more checkbox dangling next to the type
              select at the label line. */}
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            <label htmlFor="userfield-required" className="flex h-8 items-center gap-2 text-sm">
              <Checkbox
                id="userfield-required"
                checked={inputRequired}
                onCheckedChange={(checked) => setInputRequired(checked === true)}
              />
              {t("fieldRequired")}
            </label>
            <label htmlFor="userfield-column" className="flex h-8 items-center gap-2 text-sm">
              <Checkbox
                id="userfield-column"
                checked={showAsColumn}
                onCheckedChange={(checked) => setShowAsColumn(checked === true)}
              />
              {t("fieldColumn")}
            </label>
          </div>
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
  );
}

/** Label for a field type in the fields list; legacy non-native types
 *  ("dropdown-list" from old seeds) fall back to the raw value. */
function fieldTypeName(type: string, tMaster: ReturnType<typeof useTranslations>): string {
  const known = (USERFIELD_TYPES as readonly string[]).includes(type);
  return known ? tMaster(userfieldTypeLabels[type as UserfieldType]) : type;
}

/**
 * Section fields editor (iteration #22 — restores the full-field-list modal
 * that degraded into scattered "add field" chips): every field of the
 * section in one list — rename/retype (the field dialog), delete (confirmed),
 * add, and manual ORDER via up/down (sort_number, Grocy's native column).
 */
export function SectionFieldsDialog({
  entity,
  fields,
  onClose,
}: {
  entity: Userentity;
  fields: Userfield[];
  onClose: () => void;
}) {
  const t = useTranslations("assets");
  const tCommon = useTranslations("common");
  const tMaster = useTranslations("masterData");
  const reorder = useSetUserfieldOrder();
  const deleteField = useDeleteUserfieldDefinition();
  // undefined — nested editor closed; null — creating; a field — editing it.
  const [editing, setEditing] = useState<Userfield | null | undefined>(undefined);
  const [deleteTarget, setDeleteTarget] = useState<Userfield | null>(null);

  const entityKey = userentityFieldKey(entity.name);
  const sorted = sortUserfields(fields);
  const busy = reorder.isPending || deleteField.isPending;
  // A new field lands below everything: NULLs sort first, so an explicit
  // number beyond the current maximum always puts it last.
  const nextSortNumber = sorted.reduce((max, field) => Math.max(max, field.sort_number ?? 0), 0) + 1;

  const move = (index: number, direction: -1 | 1): void => {
    const target = index + direction;
    if (target < 0 || target >= sorted.length || reorder.isPending) return;
    const moved = sorted[index]?.id;
    if (moved === undefined) return;
    const ids = sorted.filter((_, position) => position !== index).map((field) => field.id);
    ids.splice(target, 0, moved);
    reorder.mutate(ids);
  };

  return (
    <>
      <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("fieldsManagerTitle", { section: entity.caption })}</DialogTitle>
          </DialogHeader>
          {sorted.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("fieldsEmpty")}</p>
          ) : (
            /* min-w-0: the list is a grid child of the dialog scroll zone —
               without it min-width:auto sizes the rows by their nowrap
               min-content and pushes the row actions off-screen (measured:
               trash right=426 at viewport 390). */
            <ul className="min-w-0 space-y-1.5">
              {sorted.map((field, index) => (
                <li key={field.id} className="flex items-center gap-2 rounded-lg border bg-card p-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{field.caption}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {fieldTypeName(field.type, tMaster)}
                      {field.input_required === true && ` · ${t("fieldRequiredBadge")}`}
                      {field.show_as_column_in_tables === true && ` · ${t("fieldColumnBadge")}`}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      className="size-11 rounded-lg"
                      aria-label={t("fieldMoveUp")}
                      disabled={index === 0 || busy}
                      onClick={() => move(index, -1)}
                    >
                      <ArrowUp className="size-4" aria-hidden />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      className="size-11 rounded-lg"
                      aria-label={t("fieldMoveDown")}
                      disabled={index === sorted.length - 1 || busy}
                      onClick={() => move(index, 1)}
                    >
                      <ArrowDown className="size-4" aria-hidden />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      className="size-11 rounded-lg"
                      aria-label={`${tCommon("edit")} — ${field.caption}`}
                      disabled={busy}
                      onClick={() => setEditing(field)}
                    >
                      <Pencil className="size-4" aria-hidden />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      className="size-11 rounded-lg text-muted-foreground hover:text-destructive"
                      aria-label={`${tCommon("remove")} — ${field.caption}`}
                      disabled={busy}
                      onClick={() => setDeleteTarget(field)}
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setEditing(null)} disabled={busy}>
              <Plus className="size-4" aria-hidden />
              {t("newField")}
            </Button>
            <Button type="button" onClick={onClose}>{tCommon("close")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {editing !== undefined && (
        <UserfieldDialog
          entityKey={entityKey}
          field={editing}
          createSortNumber={editing === null ? nextSortNumber : undefined}
          onClose={() => setEditing(undefined)}
        />
      )}
      {deleteTarget !== null && (
        <AssetDeleteDialog
          target={{ kind: "field", id: deleteTarget.id, name: deleteTarget.caption }}
          onClose={() => setDeleteTarget(null)}
        />
      )}
    </>
  );
}

export function UserobjectDialog({
  entity,
  object,
  canManageFields = false,
  onClose,
}: {
  entity: Userentity;
  object: UserobjectRow | null;
  /** Iteration #38: shows the «Поля · N» button that opens the section
   *  fields manager right from the record form — add a missing field or fix
   *  a caption without leaving the dialog. Gated by MASTER_DATA_EDIT. */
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
  const [fieldsManagerOpen, setFieldsManagerOpen] = useState(false);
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
            {/* sm:pr-8 keeps the button clear of the dialog's absolute close X. */}
            <div className="flex items-center justify-between gap-2 sm:pr-8">
              <DialogTitle className="min-w-0 truncate">
                {object === null
                  ? `${t("newRecord")} · ${entity.caption}`
                  : `${tCommon("edit")} · ${entity.caption}`}
              </DialogTitle>
              {canManageFields && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 shrink-0 gap-1 px-2.5 text-xs"
                  onClick={() => setFieldsManagerOpen(true)}
                >
                  <ListPlus className="size-3.5" aria-hidden />
                  {t("manageFieldsCount", { count: (fields ?? []).length })}
                </Button>
              )}
            </div>
          </DialogHeader>
        <div className="space-y-4">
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

      {/* Nested fields manager (iteration #38): mutations invalidate the
          userfields query, so the record form's field list refreshes in place
          — typed values survive (keyed by the immutable technical names). */}
      {fieldsManagerOpen && canManageFields && (
        <SectionFieldsDialog
          entity={entity}
          fields={fields ?? []}
          onClose={() => setFieldsManagerOpen(false)}
        />
      )}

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

export type AssetDeleteTarget =
  | { kind: "entity"; id: number; name: string; entity: Userentity; hasJournal: boolean }
  | { kind: "field"; id: number; name: string }
  | { kind: "object"; id: number; name: string; journal: Userentity | null };

/** Delete confirmation for entity / field / record (destructive, aria-labelled).
 *  Entity deletion cascades explicitly — the server deletes nothing on its
 *  own (gotcha №40): records, field definitions and the journal go first. */
export function AssetDeleteDialog({
  target,
  onClose,
}: {
  target: AssetDeleteTarget;
  onClose: () => void;
}) {
  const t = useTranslations("assets");
  const deleteSection = useDeleteSection();
  const deleteField = useDeleteUserfieldDefinition();
  const deleteRecord = useDeleteAssetRecord();
  const busy =
    target.kind === "entity" ? deleteSection.isPending : target.kind === "field" ? deleteField.isPending : deleteRecord.isPending;

  return (
    <DeleteConfirmDialog
      name={target.name}
      title={target.kind === "entity" ? t("deleteEntityTitle", { name: target.name }) : undefined}
      hint={
        target.kind === "entity"
          ? target.hasJournal
            ? t("deleteEntityHintJournal")
            : t("deleteEntityHint")
          : target.kind === "field"
            ? t("deleteFieldHint")
            : undefined
      }
      busy={busy}
      onClose={onClose}
      onConfirm={() => {
        if (target.kind === "entity") {
          deleteSection.mutate(target.entity, { onSettled: onClose });
        } else if (target.kind === "field") {
          deleteField.mutate(target.id, { onSettled: onClose });
        } else {
          deleteRecord.mutate({ recordId: target.id, journal: target.journal }, { onSettled: onClose });
        }
      }}
    />
  );
}

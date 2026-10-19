"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  useDeleteUserentity,
  useDeleteUserfieldDefinition,
  useDeleteUserobject,
  useEntityUserfieldValues,
  useSaveUserentity,
  useSaveUserfieldDefinition,
  useSaveUserobject,
  useEntityUserfields,
} from "@/modules/master-data/use-custom-data";
import { UserfieldControl, userfieldTypeLabels } from "@/modules/master-data/userfield-controls";
import { IconPicker } from "./icon-picker";
import { autoSlug } from "@/lib/slug";
import {
  USERFIELD_TYPES,
  userentityFieldKey,
  type Userentity,
  type Userfield,
  type UserobjectRow,
} from "@/lib/grocy/schemas/custom";
import { translateGrocyError } from "@/lib/grocy/errors";
import { DeleteConfirmDialog } from "@/modules/master-data/master-data-dialogs";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

/**
 * Asset dialogs (moved from master data, iteration #10; iteration #11 — no
 * technical fields): the entity editor (caption / icon picker / sidebar
 * visibility), the field editor and the record editor. The technical names
 * (latin slugs) are auto-generated from the captions via transliteration —
 * the user never types an identifier. Forms stay dialogs — details are full
 * pages (asset-view).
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
  const [caption, setCaption] = useState(entity?.caption ?? "");
  const [description, setDescription] = useState(entity?.description ?? "");
  const [iconCssClass, setIconCssClass] = useState(entity?.icon_css_class ?? "");
  const [showInSidebar, setShowInSidebar] = useState<boolean>(entity?.show_in_sidebar_menu ?? true);
  const [touched, setTouched] = useState(false);

  const captionInvalid = touched && caption.trim().length === 0;

  const submit = (): void => {
    const trimmed = caption.trim();
    if (trimmed.length === 0) {
      setTouched(true);
      return;
    }
    save.mutate(
      {
        id: entity?.id ?? null,
        // Technical name: transliterated caption for new sections, immutable after that.
        name: entity?.name ?? autoSlug(trimmed, "razdel"),
        caption: trimmed,
        description: description.trim(),
        showInSidebar,
        iconCssClass: iconCssClass.trim().length > 0 ? iconCssClass.trim() : null,
      },
      { onSuccess: onClose },
    );
  };

  return (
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
              disabled={save.isPending}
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

export function UserfieldDialog({
  entityKey,
  field,
  onClose,
}: {
  /** The entity the field belongs to: a standard registry ("products",
   *  "chores"…) or a custom section ("userentity-<name>"). */
  entityKey: string;
  field: Userfield | null;
  onClose: () => void;
}) {
  const t = useTranslations("assets");
  const tMaster = useTranslations("masterData");
  const tCommon = useTranslations("common");
  const save = useSaveUserfieldDefinition();
  const [caption, setCaption] = useState(field?.caption ?? "");
  const [type, setType] = useState<string>(field?.type ?? "text-single-line");
  const [config, setConfig] = useState(field?.config ?? "");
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
        config: needsOptions ? config : "",
        showAsColumn,
        inputRequired,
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
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="userfield-type">{t("fieldType")}</Label>
              <Select value={type} onValueChange={setType} disabled={field !== null}>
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
            <div className="space-y-2">
              <Label htmlFor="userfield-required" className="sr-only">
                {t("fieldRequired")}
              </Label>
              <label className="flex h-9.5 items-center gap-2 text-sm">
                <Checkbox
                  id="userfield-required"
                  checked={inputRequired}
                  onCheckedChange={(checked) => setInputRequired(checked === true)}
                />
                {t("fieldRequired")}
              </label>
            </div>
          </div>
          {needsOptions && (
            <div className="space-y-2">
              <Label htmlFor="userfield-config">{t("fieldConfig")}</Label>
              <Textarea
                id="userfield-config"
                value={config}
                onChange={(event) => setConfig(event.target.value)}
                className="min-h-20"
              />
            </div>
          )}
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={showAsColumn} onCheckedChange={(checked) => setShowAsColumn(checked === true)} />
            {t("fieldColumn")}
          </label>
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

export function UserobjectDialog({
  entity,
  object,
  onClose,
}: {
  entity: Userentity;
  object: UserobjectRow | null;
  onClose: () => void;
}) {
  const t = useTranslations("assets");
  const tCommon = useTranslations("common");
  const save = useSaveUserobject();
  const entityKey = userentityFieldKey(entity.name);
  // Back-filled values (use-custom-data): when the field definitions arrive
  // after the dialog mounts, stored values are not wiped on save (gotchas №32).
  const [values, setValue] = useEntityUserfieldValues(entityKey, object?.values ?? null);
  const { data: fields } = useEntityUserfields(entityKey);

  const submit = (): void => {
    save.mutate(
      {
        id: object?.id ?? null,
        userentityId: entity.id,
        userentityName: entity.name,
        values,
      },
      { onSuccess: onClose },
    );
  };

  return (
    <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {object === null
              ? `${t("newRecord")} · ${entity.caption}`
              : `${tCommon("edit")} · ${entity.caption}`}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          {(fields ?? []).length === 0 && (
            <p className="text-sm text-muted-foreground">{t("fieldsEmpty")}</p>
          )}
          {(fields ?? []).map((field) => (
            <div key={field.id} className="space-y-2">
              <Label htmlFor={`uf-${field.name}`}>{field.caption}</Label>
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
  );
}

export type AssetDeleteTarget =
  | { kind: "entity"; id: number; name: string }
  | { kind: "field"; id: number; name: string }
  | { kind: "object"; id: number; name: string };

/** Delete confirmation for entity / field / record (destructive, aria-labelled). */
export function AssetDeleteDialog({
  target,
  onClose,
}: {
  target: AssetDeleteTarget;
  onClose: () => void;
}) {
  const t = useTranslations("assets");
  const deleteEntity = useDeleteUserentity();
  const deleteField = useDeleteUserfieldDefinition();
  const deleteObject = useDeleteUserobject();
  const busy = target.kind === "entity" ? deleteEntity.isPending : target.kind === "field" ? deleteField.isPending : deleteObject.isPending;
  const mutation = target.kind === "entity" ? deleteEntity : target.kind === "field" ? deleteField : deleteObject;

  return (
    <DeleteConfirmDialog
      name={target.name}
      title={target.kind === "entity" ? t("deleteEntityTitle") : undefined}
      hint={target.kind === "entity" ? t("deleteEntityHint") : target.kind === "field" ? t("deleteFieldHint") : undefined}
      busy={busy}
      onClose={onClose}
      onConfirm={() => mutation.mutate(target.id, { onSettled: onClose })}
    />
  );
}

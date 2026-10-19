"use client";

import { Pencil, Plus, Settings2, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { DeleteConfirmDialog } from "./master-data-dialogs";
import {
  useDeleteUserentity,
  useDeleteUserfieldDefinition,
  useDeleteUserobject,
  useSaveUserentity,
  useSaveUserfieldDefinition,
  useSaveUserobject,
  useUserentities,
  useUserobjectRows,
} from "./use-custom-data";
import { useEntityUserfields } from "./use-custom-data";
import { UserfieldControl, userfieldInitialValue, userfieldTypeLabels } from "./userfield-controls";
import {
  USERFIELD_TYPES,
  parseFileValue,
  parseLinkValue,
  splitChecklistValue,
  userentityFieldKey,
  type Userentity,
  type Userfield,
  type UserobjectRow,
} from "@/lib/grocy/schemas/custom";
import { translateGrocyError } from "@/lib/grocy/errors";
import { formatShortDate } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

/**
 * «Своё» tab (design.md §8.7): Grocy custom entities ("активы") with
 * userfield definitions and row CRUD — everything the user created on the
 * Grocy side becomes editable in the frontend too.
 */

type DeleteTarget =
  | { kind: "entity"; id: number; name: string }
  | { kind: "field"; id: number; name: string }
  | { kind: "object"; id: number; name: string }
  | null;

interface FieldDialogState {
  entity: Userentity;
  field: Userfield | null;
}

interface ObjectDialogState {
  entity: Userentity;
  object: UserobjectRow | null;
}

function slugValid(value: string): boolean {
  return /^[a-z][a-z0-9-]*$/.test(value);
}

/** Compact value rendering for the record list (design.md §10): checklist
 *  shows its selection, link-with-title its title, file/image the name. */
function formatUserfieldValue(field: Userfield, value: string): string {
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

function UserentityDialog({
  entity,
  onClose,
}: {
  entity: Userentity | null;
  onClose: () => void;
}) {
  const t = useTranslations("masterData");
  const tCommon = useTranslations("common");
  const save = useSaveUserentity();
  const [name, setName] = useState(entity?.name ?? "");
  const [caption, setCaption] = useState(entity?.caption ?? "");
  const [description, setDescription] = useState(entity?.description ?? "");
  const [touched, setTouched] = useState(false);

  const nameInvalid = touched && !slugValid(name);

  const submit = (): void => {
    if (!slugValid(name) || caption.trim().length === 0) {
      setTouched(true);
      return;
    }
    save.mutate(
      {
        id: entity?.id ?? null,
        name: name.trim(),
        caption: caption.trim(),
        description: description.trim(),
      },
      { onSuccess: onClose },
    );
  };

  return (
    <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {entity === null ? t("customNewEntity") : `${tCommon("edit")} · ${entity.caption}`}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="userentity-name">{t("customEntityCaption")}</Label>
            <Input
              id="userentity-name"
              value={caption}
              onChange={(event) => setCaption(event.target.value)}
              autoFocus
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="userentity-tech">{t("customEntityName")}</Label>
            <Input
              id="userentity-tech"
              value={name}
              onChange={(event) => setName(event.target.value.toLowerCase())}
              onBlur={() => setTouched(true)}
              className="font-mono text-sm"
              disabled={entity !== null}
            />
            {nameInvalid && (
              <p className="text-sm text-destructive" role="alert">
                {t("invalidEntityName")}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="userentity-desc">{t("customEntityDescription")}</Label>
            <Textarea
              id="userentity-desc"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              className="min-h-20"
            />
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

function UserfieldDialog({
  entity,
  field,
  onClose,
}: {
  entity: Userentity;
  field: Userfield | null;
  onClose: () => void;
}) {
  const t = useTranslations("masterData");
  const tCommon = useTranslations("common");
  const save = useSaveUserfieldDefinition();
  const [caption, setCaption] = useState(field?.caption ?? "");
  const [name, setName] = useState(field?.name ?? "");
  const [type, setType] = useState<string>(field?.type ?? "text-single-line");
  const [config, setConfig] = useState(field?.config ?? "");
  const [showAsColumn, setShowAsColumn] = useState(field?.show_as_column_in_tables === true);
  const [inputRequired, setInputRequired] = useState(field?.input_required === true);
  const [touched, setTouched] = useState(false);

  const entityKey = userentityFieldKey(entity.name);
  // Native list types (config = one option per line). "dropdown-list" keeps
  // working for definitions created by older app releases.
  const needsOptions =
    type === "preset-list" || type === "preset-checklist" || type === "dropdown-list";

  const submit = (): void => {
    if (caption.trim().length === 0 || !slugValid(name)) {
      setTouched(true);
      return;
    }
    save.mutate(
      {
        id: field?.id ?? null,
        entity: entityKey,
        name: name.trim(),
        caption: caption.trim(),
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
            {field === null ? t("customNewField") : `${tCommon("edit")} · ${field.caption}`}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="userfield-caption">{t("customFieldCaption")}</Label>
            <Input
              id="userfield-caption"
              value={caption}
              onChange={(event) => setCaption(event.target.value)}
              autoFocus
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="userfield-name">{t("customFieldName")}</Label>
              <Input
                id="userfield-name"
                value={name}
                onChange={(event) => setName(event.target.value.toLowerCase())}
                onBlur={() => setTouched(true)}
                className="font-mono text-sm"
                disabled={field !== null}
              />
              {touched && !slugValid(name) && (
                <p className="text-sm text-destructive" role="alert">
                  {t("invalidEntityName")}
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="userfield-type">{t("customFieldType")}</Label>
              <Select value={type} onValueChange={setType} disabled={field !== null}>
                <SelectTrigger id="userfield-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {USERFIELD_TYPES.map((typeOption) => (
                    <SelectItem key={typeOption} value={typeOption}>
                      {t(userfieldTypeLabels[typeOption])}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          {needsOptions && (
            <div className="space-y-2">
              <Label htmlFor="userfield-config">{t("customFieldConfig")}</Label>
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
            {t("customFieldColumn")}
          </label>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={inputRequired} onCheckedChange={(checked) => setInputRequired(checked === true)} />
            {t("customFieldRequired")}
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

function UserobjectDialog({ entity, object, onClose }: ObjectDialogState & { onClose: () => void }) {
  const t = useTranslations("masterData");
  const tCommon = useTranslations("common");
  const save = useSaveUserobject();
  const { data: fields } = useEntityUserfields(userentityFieldKey(entity.name));

  const [values, setValues] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    for (const field of fields ?? []) {
      const current = object?.values[field.name];
      initial[field.name] = userfieldInitialValue(field, current);
    }
    return initial;
  });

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
              ? `${t("customNewRecord")} · ${entity.caption}`
              : `${tCommon("edit")} · ${entity.caption}`}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          {(fields ?? []).length === 0 && (
            <p className="text-sm text-muted-foreground">{t("customFieldsEmpty")}</p>
          )}
          {(fields ?? []).map((field) => (
            <div key={field.id} className="space-y-2">
              <Label htmlFor={`uf-${field.name}`}>{field.caption}</Label>
              <UserfieldControl
                field={field}
                value={values[field.name] ?? ""}
                onChange={(value) => setValues((prev) => ({ ...prev, [field.name]: value }))}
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

export function CustomDataTab() {
  const t = useTranslations("masterData");
  const tCommon = useTranslations("common");

  const { data: entities, isLoading: entitiesLoading, isError, error, refetch } = useUserentities();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const selected = useMemo(
    () => (entities ?? []).find((entity) => entity.id === selectedId) ?? entities?.[0] ?? null,
    [entities, selectedId],
  );

  const { data: rows, isLoading: rowsLoading } = useUserobjectRows(selected);
  const { data: fields } = useEntityUserfields(selected !== null ? userentityFieldKey(selected.name) : "");

  const [entityDialog, setEntityDialog] = useState<Userentity | null | undefined>(undefined);
  const [fieldDialog, setFieldDialog] = useState<FieldDialogState | null>(null);
  const [objectDialog, setObjectDialog] = useState<ObjectDialogState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget>(null);

  const deleteEntity = useDeleteUserentity();
  const deleteField = useDeleteUserfieldDefinition();
  const deleteObject = useDeleteUserobject();

  const columns = useMemo(
    () => (fields ?? []).filter((field) => field.show_as_column_in_tables === true).slice(0, 4),
    [fields],
  );

  if (isError) {
    return (
      <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm">
        <p className="font-medium text-destructive">{tCommon("error")}</p>
        <p className="mt-1 text-muted-foreground">{translateGrocyError(error, tCommon)}</p>
        <Button size="sm" variant="outline" className="mt-3" onClick={() => void refetch()}>
          {tCommon("retry")}
        </Button>
      </div>
    );
  }

  const rowTitle = (row: UserobjectRow): string => {
    const first = columns[0];
    if (first !== undefined && first.type !== "checkbox") {
      const rendered = formatUserfieldValue(first, row.values[first.name] ?? "");
      if (rendered.length > 0) return rendered;
    }
    return `${t("customRecord")} ${row.id}`;
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground" role="status">
          {t("customEntityCount", { count: (entities ?? []).length })}
        </p>
        <Button size="sm" onClick={() => setEntityDialog(null)}>
          <Plus className="size-4" aria-hidden />
          {t("customNewEntity")}
        </Button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
        <section aria-label={t("customEntities")} className="space-y-2">
          {entitiesLoading ? (
            <div className="space-y-2" aria-busy="true">
              {Array.from({ length: 3 }, (_, index) => (
                <Skeleton key={index} className="h-14 w-full rounded-xl" />
              ))}
            </div>
          ) : (entities ?? []).length === 0 ? (
            <div className="rounded-xl border border-dashed py-10 text-center">
              <p className="text-sm font-medium">{t("customEntitiesEmpty")}</p>
              <Button size="sm" variant="outline" className="mt-3" onClick={() => setEntityDialog(null)}>
                <Plus className="size-4" aria-hidden />
                {t("customNewEntity")}
              </Button>
            </div>
          ) : (
            <ul className="divide-y overflow-hidden rounded-xl border bg-card">
              {(entities ?? []).map((entity) => {
                const count = (rows !== undefined && selected?.id === entity.id ? rows : []).length;
                const active = selected?.id === entity.id;
                return (
                  <li key={entity.id} className={cn("group", active && "bg-muted/40")}>
                    <div className="flex items-center gap-2 px-3 py-2.5">
                      <button
                        type="button"
                        onClick={() => setSelectedId(entity.id)}
                        aria-current={active ? "true" : undefined}
                        className={cn(
                          "min-w-0 flex-1 text-left",
                          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                        )}
                      >
                        <p className={cn("truncate text-sm font-medium", active && "text-primary")}>
                          {entity.caption}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {t("customRecordCount", { count })}
                        </p>
                      </button>
                      <div className="flex shrink-0 items-center gap-0.5 md:opacity-0 md:transition-opacity md:group-hover:opacity-100 md:focus-within:opacity-100">
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-8 rounded-lg text-muted-foreground hover:text-foreground"
                          aria-label={tCommon("edit")}
                          onClick={() => setEntityDialog(entity)}
                        >
                          <Pencil className="size-4" aria-hidden />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-8 rounded-lg text-muted-foreground hover:text-destructive"
                          aria-label={tCommon("remove")}
                          onClick={() =>
                            setDeleteTarget({ kind: "entity", id: entity.id, name: entity.caption })
                          }
                        >
                          <Trash2 className="size-4" aria-hidden />
                        </Button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section aria-label={t("customRecords")} className="min-w-0 space-y-2">
          {selected === null ? null : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">{selected.caption}</h3>
                <div className="flex gap-1.5">
                  <Button size="sm" variant="outline" onClick={() => setFieldDialog({ entity: selected, field: null })}>
                    <Settings2 className="size-4" aria-hidden />
                    {t("customNewField")}
                  </Button>
                  <Button size="sm" onClick={() => setObjectDialog({ entity: selected, object: null })}>
                    <Plus className="size-4" aria-hidden />
                    {t("customNewRecord")}
                  </Button>
                </div>
              </div>

              {(fields ?? []).length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {(fields ?? []).map((field) => (
                    <button
                      key={field.id}
                      type="button"
                      onClick={() => setFieldDialog({ entity: selected, field })}
                      className="inline-flex items-center gap-1.5 rounded-full border bg-card px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                    >
                      {field.caption}
                      <Pencil className="size-3" aria-hidden />
                    </button>
                  ))}
                </div>
              )}

              {rowsLoading ? (
                <div className="space-y-2" aria-busy="true">
                  {Array.from({ length: 3 }, (_, index) => (
                    <Skeleton key={index} className="h-12 w-full rounded-lg" />
                  ))}
                </div>
              ) : (rows ?? []).length === 0 ? (
                <div className="rounded-xl border border-dashed py-10 text-center">
                  <p className="text-sm font-medium">{t("customObjectsEmpty")}</p>
                  <Button size="sm" variant="outline" className="mt-3" onClick={() => setObjectDialog({ entity: selected, object: null })}>
                    <Plus className="size-4" aria-hidden />
                    {t("customNewRecord")}
                  </Button>
                </div>
              ) : (
                <ul className="divide-y overflow-hidden rounded-xl border bg-card">
                  {(rows ?? []).map((row) => (
                    <li key={row.id} className="group flex items-center gap-3 px-3.5 py-2.5 transition-colors hover:bg-muted/30">
                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => setObjectDialog({ entity: selected, object: row })}
                          aria-label={`${tCommon("edit")} — ${rowTitle(row)}`}
                          className="w-full text-left text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                        >
                          <span className="truncate">{rowTitle(row)}</span>
                        </button>
                        {columns.length > 0 && (
                          <p className="truncate text-xs text-muted-foreground">
                            {columns
                              .slice(1)
                              .map((field) => {
                                const value = row.values[field.name] ?? "";
                                if (field.type === "checkbox") {
                                  return value === "1" ? field.caption : null;
                                }
                                const rendered = formatUserfieldValue(field, value);
                                return rendered.length > 0 ? `${field.caption}: ${rendered}` : null;
                              })
                              .filter((part): part is string => part !== null)
                              .join(" · ") || formatShortDate(row.row_created_timestamp)}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-0.5 md:opacity-0 md:transition-opacity md:group-hover:opacity-100 md:focus-within:opacity-100">
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-8 rounded-lg text-muted-foreground hover:text-foreground"
                          aria-label={`${tCommon("edit")} — ${rowTitle(row)}`}
                          onClick={() => setObjectDialog({ entity: selected, object: row })}
                        >
                          <Pencil className="size-4" aria-hidden />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-8 rounded-lg text-muted-foreground hover:text-destructive"
                          aria-label={`${tCommon("remove")} — ${rowTitle(row)}`}
                          onClick={() => setDeleteTarget({ kind: "object", id: row.id, name: rowTitle(row) })}
                        >
                          <Trash2 className="size-4" aria-hidden />
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </section>
      </div>

      {entityDialog !== undefined && (
        <UserentityDialog entity={entityDialog} onClose={() => setEntityDialog(undefined)} />
      )}
      {fieldDialog !== null && (
        <UserfieldDialog
          entity={fieldDialog.entity}
          field={fieldDialog.field}
          onClose={() => setFieldDialog(null)}
        />
      )}
      {objectDialog !== null && (
        <UserobjectDialog
          entity={objectDialog.entity}
          object={objectDialog.object}
          onClose={() => setObjectDialog(null)}
        />
      )}
      {deleteTarget !== null && (
        <DeleteConfirmDialog
          name={deleteTarget.name}
          busy={
            deleteTarget.kind === "entity"
              ? deleteEntity.isPending
              : deleteTarget.kind === "field"
                ? deleteField.isPending
                : deleteObject.isPending
          }
          onClose={() => setDeleteTarget(null)}
          onConfirm={() => {
            const target = deleteTarget;
            const mutation =
              target.kind === "entity" ? deleteEntity : target.kind === "field" ? deleteField : deleteObject;
            mutation.mutate(target.id, {
              onSettled: () => setDeleteTarget(null),
            });
          }}
        />
      )}
    </div>
  );
}

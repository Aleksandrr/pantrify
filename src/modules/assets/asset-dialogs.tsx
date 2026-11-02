"use client";

import { useTranslations } from "next-intl";
import { useEntityUserfieldValues, useEntityUserfields } from "@/modules/master-data/use-custom-data";
import { useJournalEntity, useSaveUserobjectWithJournal } from "./use-lifecycle";
import { UserfieldControl } from "@/modules/master-data/userfield-controls";
import { useCurrency } from "@/modules/stock/use-stock";
import { useCurrentUser, userDisplayName } from "@/modules/user/use-current-user";
import { userentityFieldKey, type Userentity, type UserobjectRow } from "@/lib/grocy/schemas/custom";
import { translateGrocyError } from "@/lib/grocy/errors";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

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
 * report). The header keeps min-w-0 so a long «Изменить · <caption>»
 * truncates instead of overflowing the card.
 *
 * Iteration #62 (the user's call — «стрёмная модалка»): the per-field
 * pencil/trash (#39/#40) left the record dialog too — editing or deleting
 * a FIELD definition from inside a data-entry form is structural noise;
 * the fields manager («Поля раздела» in the section view) is the only
 * place for that now. And the form itself became a two-column grid
 * (sm:max-w-2xl): long sections no longer stack into one cramped column;
 * textarea / file / image controls span both columns, mobile keeps the
 * single-column bottom sheet.
 */

export { UserentityDialog } from "./entity-dialog";
export { AssetDeleteDialog, SectionFieldsDialog, UserfieldDialog, type AssetDeleteTarget } from "./userfield-dialogs";

/** Field types whose controls want the full two-column width (iteration #62):
 *  a textarea, a file row with the picked name, an image with its preview. */
const WIDE_FIELD_TYPES = new Set(["text-multi-line", "file", "image"]);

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
  // Iteration #64: money fields carry the currency in their caption — the
  // stock-module label pattern («Цена, USD») — so the bare number input is
  // unambiguous about what is being typed.
  const currency = useCurrency();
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
    <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-2xl">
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
        {/* Две колонки (итерация #62): карточка расширена до sm:max-w-2xl,
            поля текут сеткой в два столбца; «широкие» контролы (многострочный
            текст, файл/картинка) занимают всю строку, мобайл — одна колонка. */}
        <div className="grid min-w-0 gap-4 sm:grid-cols-2">
          {(fields ?? []).length === 0 && (
            <p className="text-sm text-muted-foreground sm:col-span-2">{t("fieldsEmpty")}</p>
          )}
          {(fields ?? []).map((field) => (
            <div
              key={field.id}
              className={cn("min-w-0 space-y-2", WIDE_FIELD_TYPES.has(field.type) && "sm:col-span-2")}
            >
              <Label htmlFor={`uf-${field.name}`} className="min-w-0 truncate">
                {field.type === "number-currency" ? `${field.caption}, ${currency}` : field.caption}
              </Label>
              <UserfieldControl
                field={field}
                value={values[field.name] ?? ""}
                onChange={(value) => setValue(field.name, value)}
                disabled={save.isPending}
              />
            </div>
          ))}
          {save.isError && (
            <p className="text-sm text-destructive sm:col-span-2" role="alert">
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

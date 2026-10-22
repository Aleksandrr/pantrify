"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { FileUp } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { type EquipmentFormValues, useSaveEquipment } from "./use-household";
import type { Equipment } from "@/lib/grocy/schemas/household";
import { useEntityUserfields, useEntityUserfieldValues } from "@/modules/master-data/use-custom-data";
import { UserfieldSection } from "@/modules/master-data/userfield-controls";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { SaveRow } from "./household-ui";

// ─── Equipment form ─────────────────────────────────────────────────────────

// ─── Equipment form ─────────────────────────────────────────────────────────

const equipmentFormSchema = z.object({
  name: z.string().min(1, "validationName"),
  description: z.string(),
});
type EquipmentForm = z.infer<typeof equipmentFormSchema>;

export function EquipmentFormDialog({ equipment, onClose }: { equipment: Equipment | null; onClose: () => void }) {
  const t = useTranslations("household");
  const tCommon = useTranslations("common");
  const save = useSaveEquipment();
  const { data: userfields } = useEntityUserfields("equipment");
  const [userfieldValues, setUserfieldValue] = useEntityUserfieldValues("equipment", equipment?.userfields);
  // Instruction manual (iteration #13): pick a file, it uploads to the
  // equipmentmanuals group on save; "remove" clears the reference.
  const [manual, setManual] = useState<File | null>(null);
  const [manualRemove, setManualRemove] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const hasManual = equipment?.instruction_manual_file_name !== null && equipment?.instruction_manual_file_name !== undefined;

  const form = useForm<EquipmentForm>({
    resolver: zodResolver(equipmentFormSchema),
    defaultValues: {
      name: equipment?.name ?? "",
      description: equipment?.description ?? "",
    },
  });

  const onSubmit = (values: EquipmentForm): void => {
    const payload: EquipmentFormValues = {
      id: equipment?.id ?? null,
      name: values.name.trim(),
      description: values.description,
      userfieldValues: (userfields ?? []).length > 0 ? userfieldValues : null,
      manual: manual !== null ? { mode: "replace", file: manual } : manualRemove ? { mode: "remove" } : null,
      oldManualFileName: equipment?.instruction_manual_file_name ?? null,
    };
    save.mutate(payload, { onSuccess: onClose });
  };

  return (
    <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {equipment === null ? tCommon("add") : tCommon("edit")} · {t("equipmentFormTitle")}
          </DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("nameLabel")}</FormLabel>
                  <FormControl>
                    <Input {...field} autoFocus />
                  </FormControl>
                  <FormMessage>{form.formState.errors.name?.message === "validationName" ? t("validationName") : undefined}</FormMessage>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("descriptionLabel")}</FormLabel>
                  <FormControl>
                    <Textarea {...field} rows={5} />
                  </FormControl>
                </FormItem>
              )}
            />
            <div className="space-y-2">
              <Label>{t("manualFieldLabel")}</Label>
              <input
                ref={fileInput}
                type="file"
                accept="application/pdf"
                className="sr-only"
                aria-label={t("manualFileInput")}
                onChange={(event) => {
                  setManual(event.target.files?.[0] ?? null);
                  setManualRemove(false);
                  event.target.value = "";
                }}
              />
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" size="sm" variant="outline" disabled={save.isPending} onClick={() => fileInput.current?.click()}>
                  <FileUp className="size-4" aria-hidden />
                  {hasManual && manual === null && !manualRemove ? t("manualReplace") : t("manualUpload")}
                </Button>
                {manual !== null ? (
                  <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">{manual.name}</span>
                ) : hasManual && !manualRemove ? (
                  <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
                    {equipment?.instruction_manual_file_name}
                  </span>
                ) : null}
                {(manual !== null || (hasManual && !manualRemove)) && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="text-destructive hover:text-destructive"
                    disabled={save.isPending}
                    onClick={() => {
                      setManual(null);
                      setManualRemove(true);
                    }}
                  >
                    {t("manualRemove")}
                  </Button>
                )}
              </div>
            </div>
            <UserfieldSection
              fields={userfields ?? []}
              values={userfieldValues}
              onChange={setUserfieldValue}
              disabled={save.isPending}
              label={t("userfieldsLabel")}
            />
            <SaveRow busy={save.isPending} error={save.error} onCancel={onClose} />
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

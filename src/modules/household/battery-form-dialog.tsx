"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { type BatteryFormValues } from "./household-logic";
import { useSaveBattery } from "./use-household";
import type { BatteryObject } from "@/lib/grocy/schemas/household";
import { useEntityUserfields, useEntityUserfieldValues } from "@/modules/master-data/use-custom-data";
import { UserfieldSection } from "@/modules/master-data/userfield-controls";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Textarea } from "@/components/ui/textarea";
import { SaveRow } from "./household-ui";

// ─── Battery form ───────────────────────────────────────────────────────────

// ─── Battery form ───────────────────────────────────────────────────────────

const batteryFormSchema = z.object({
  name: z.string().min(1, "validationName"),
  description: z.string(),
  usedIn: z.string(),
  chargeIntervalDays: z.number().int().min(0).max(3650),
  active: z.boolean(),
});
type BatteryForm = z.infer<typeof batteryFormSchema>;

export function BatteryFormDialog({ battery, onClose }: { battery: BatteryObject | null; onClose: () => void }) {
  const t = useTranslations("household");
  const tCommon = useTranslations("common");
  const save = useSaveBattery();
  const { data: userfields } = useEntityUserfields("batteries");
  const [userfieldValues, setUserfieldValue] = useEntityUserfieldValues("batteries", battery?.userfields);

  const form = useForm<BatteryForm>({
    resolver: zodResolver(batteryFormSchema),
    defaultValues: {
      name: battery?.name ?? "",
      description: battery?.description ?? "",
      usedIn: battery?.used_in ?? "",
      chargeIntervalDays: battery?.charge_interval_days ?? 0,
      active: battery?.active ?? true,
    },
  });

  const onSubmit = (values: BatteryForm): void => {
    const payload: BatteryFormValues = {
      id: battery?.id ?? null,
      name: values.name.trim(),
      description: values.description,
      usedIn: values.usedIn.trim(),
      chargeIntervalDays: values.chargeIntervalDays,
      active: values.active,
      userfieldValues: (userfields ?? []).length > 0 ? userfieldValues : null,
    };
    save.mutate(payload, { onSuccess: onClose });
  };

  return (
    <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {battery === null ? tCommon("add") : tCommon("edit")} · {t("batteryFormTitle")}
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
              name="usedIn"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("usedIn")}</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder={t("usedIn")} />
                  </FormControl>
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
                    <Textarea {...field} rows={2} />
                  </FormControl>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="chargeIntervalDays"
              render={({ field }) => (
                <FormItem className="max-w-48">
                  <FormLabel>{t("chargeIntervalLabel")}</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      inputMode="numeric"
                      min="0"
                      max="3650"
                      {...field}
                      onChange={(event) => field.onChange(Number(event.target.value))}
                    />
                  </FormControl>
                  <p className="text-xs text-muted-foreground">{t("chargeIntervalHint")}</p>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="active"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center gap-2">
                  <FormControl>
                    <Checkbox checked={field.value} onCheckedChange={(checked) => field.onChange(checked === true)} />
                  </FormControl>
                  <FormLabel className="!mt-0 font-normal">{t("activeLabel")}</FormLabel>
                </FormItem>
              )}
            />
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

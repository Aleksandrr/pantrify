"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import {
  choreObjectToForm,
  type ChoreFormValues,
  type PeriodType,
  type AssignmentType,
  parseAssignmentConfig,
} from "./household-logic";
import { useSaveChore, useUsers } from "./use-household";
import type { ChoreObject } from "@/lib/grocy/schemas/household";
import { useProducts } from "@/modules/stock/use-stock";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { SaveRow, useWeekdayNames, WEEKDAY_NUMBERS } from "./household-ui";
import { choreFormSchema, type ChoreForm } from "./chore-form-schema";
import { ChoreAssignmentSection } from "./chore-assignment-fields";

// ─── Chore form ─────────────────────────────────────────────────────────────

export function ChoreFormDialog({ chore, onClose }: { chore: ChoreObject | null; onClose: () => void }) {
  const t = useTranslations("household");
  const tCommon = useTranslations("common");
  const save = useSaveChore();
  const { data: products } = useProducts();
  const { data: users } = useUsers();
  const weekdayNames = useWeekdayNames();
  const { data: userfields } = useEntityUserfields("chores");
  const [userfieldValues, setUserfieldValue] = useEntityUserfieldValues("chores", chore?.userfields);

  const form = useForm<ChoreForm>({
    resolver: zodResolver(choreFormSchema),
    defaultValues: {
      name: chore?.name ?? "",
      description: chore?.description ?? "",
      periodType: (chore?.period_type as PeriodType | undefined) ?? "weekly",
      periodInterval: Math.max(1, chore?.period_interval ?? 1),
      weeklyDays: chore !== null ? choreObjectToForm(chore).weeklyDays : [1],
      monthlyDay: chore?.period_days ?? 1,
      trackDateOnly: chore?.track_date_only ?? true,
      rollover: chore?.rollover ?? false,
      active: chore?.active ?? true,
      startDate: chore?.start_date?.slice(0, 10) ?? "",
      consumeProduct: chore?.consume_product_on_execution ?? false,
      productId: chore?.product_id !== null && chore?.product_id !== undefined ? String(chore.product_id) : "none",
      productAmount: chore?.product_amount ?? 1,
      assignmentType: (chore?.assignment_type as AssignmentType | undefined) ?? "no-assignment",
      assignmentUserIds: parseAssignmentConfig(chore?.assignment_config ?? null),
    },
  });

  const periodType = form.watch("periodType");
  const consumeProduct = form.watch("consumeProduct");
  const assignmentType = form.watch("assignmentType");
  const activeProducts = (products ?? []).filter((product) => product.active);
  const scheduled = periodType !== "manually" && periodType !== "adaptive";

  const onSubmit = (values: ChoreForm): void => {
    const payload: ChoreFormValues = {
      id: chore?.id ?? null,
      name: values.name.trim(),
      description: values.description,
      periodType: values.periodType,
      periodInterval: values.periodInterval,
      weeklyDays: values.weeklyDays,
      monthlyDay: values.monthlyDay,
      trackDateOnly: values.trackDateOnly,
      rollover: values.rollover,
      active: values.active,
      startDate: values.startDate,
      consumeProduct: values.consumeProduct,
      productId: values.productId,
      productAmount: values.productAmount,
      assignmentType: values.assignmentType,
      assignmentUserIds: values.assignmentUserIds,
      userfieldValues: (userfields ?? []).length > 0 ? userfieldValues : null,
    };
    save.mutate(payload, { onSuccess: onClose });
  };

  return (
    <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {chore === null ? tCommon("add") : tCommon("edit")} · {t("choreFormTitle")}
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
                    <Textarea {...field} rows={2} />
                  </FormControl>
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="periodType"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("periodTypeLabel")}</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="manually">{t("periodOptionManually")}</SelectItem>
                      <SelectItem value="hourly">{t("periodOptionHourly")}</SelectItem>
                      <SelectItem value="daily">{t("periodOptionDaily")}</SelectItem>
                      <SelectItem value="weekly">{t("periodOptionWeekly")}</SelectItem>
                      <SelectItem value="monthly">{t("periodOptionMonthly")}</SelectItem>
                      <SelectItem value="yearly">{t("periodOptionYearly")}</SelectItem>
                      <SelectItem value="adaptive">{t("periodOptionAdaptive")}</SelectItem>
                    </SelectContent>
                  </Select>
                </FormItem>
              )}
            />

            {scheduled && (
              <div className="grid grid-cols-2 gap-3">
                <FormField
                  control={form.control}
                  name="periodInterval"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("periodIntervalLabel")}</FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          inputMode="numeric"
                          min="1"
                          max="999"
                          {...field}
                          onChange={(event) => field.onChange(Number(event.target.value))}
                        />
                      </FormControl>
                      <FormMessage>
                        {form.formState.errors.periodInterval?.message === "validationInterval" ? t("validationInterval") : undefined}
                      </FormMessage>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="startDate"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("startDateLabel")}</FormLabel>
                      <FormControl>
                        <Input type="date" {...field} />
                      </FormControl>
                    </FormItem>
                  )}
                />
              </div>
            )}

            {periodType === "weekly" && (
              <FormField
                control={form.control}
                name="weeklyDays"
                render={({ field }) => {
                  const toggle = (day: number): void => {
                    const next = field.value.includes(day)
                      ? field.value.filter((value) => value !== day)
                      : [...field.value, day].sort((a, b) => a - b);
                    field.onChange(next);
                  };
                  return (
                    <FormItem>
                      <FormLabel>{t("periodWeeklyDays")}</FormLabel>
                      <div className="flex gap-1 overflow-x-auto" role="group" aria-label={t("periodWeeklyDays")}>
                        {WEEKDAY_NUMBERS.map((day, index) => {
                          const selected = field.value.includes(day);
                          return (
                            <button
                              key={day}
                              type="button"
                              onClick={() => toggle(day)}
                              aria-pressed={selected}
                              className={cn(
                                "h-10 min-w-10 shrink-0 rounded-lg border px-1.5 text-xs font-medium transition-colors",
                                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                                selected
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "bg-background text-muted-foreground hover:bg-muted/60",
                              )}
                            >
                              {weekdayNames[index]}
                            </button>
                          );
                        })}
                      </div>
                      <FormMessage>
                        {form.formState.errors.weeklyDays?.message === "validationWeeklyDays" ? t("validationWeeklyDays") : undefined}
                      </FormMessage>
                    </FormItem>
                  );
                }}
              />
            )}

            {periodType === "monthly" && (
              <FormField
                control={form.control}
                name="monthlyDay"
                render={({ field }) => (
                  <FormItem className="max-w-40">
                    <FormLabel>{t("periodMonthlyDay")}</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        inputMode="numeric"
                        min="1"
                        max="31"
                        {...field}
                        onChange={(event) => field.onChange(Number(event.target.value))}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="trackDateOnly"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center gap-2">
                    <FormControl>
                      <Checkbox checked={field.value} onCheckedChange={(checked) => field.onChange(checked === true)} />
                    </FormControl>
                    <FormLabel className="!mt-0 font-normal">{t("trackDateOnlyLabel")}</FormLabel>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="rollover"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center gap-2">
                    <FormControl>
                      <Checkbox checked={field.value} onCheckedChange={(checked) => field.onChange(checked === true)} />
                    </FormControl>
                    <FormLabel className="!mt-0 font-normal">{t("rolloverLabel")}</FormLabel>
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
            </div>

            <div className="space-y-2 rounded-lg border border-dashed p-3">
              <FormField
                control={form.control}
                name="consumeProduct"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center gap-2">
                    <FormControl>
                      <Checkbox checked={field.value} onCheckedChange={(checked) => field.onChange(checked === true)} />
                    </FormControl>
                    <FormLabel className="!mt-0 font-normal">{t("consumeProductLabel")}</FormLabel>
                  </FormItem>
                )}
              />
              {consumeProduct && (
                <div className="grid grid-cols-2 gap-3">
                  <FormField
                    control={form.control}
                    name="productId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("productLabel")}</FormLabel>
                        <Select value={field.value} onValueChange={field.onChange}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="none">{t("noProduct")}</SelectItem>
                            {activeProducts.map((product) => (
                              <SelectItem key={product.id} value={String(product.id)}>
                                {product.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormMessage>
                          {form.formState.errors.productId?.message === "validationProduct" ? t("validationProduct") : undefined}
                        </FormMessage>
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="productAmount"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("amountLabel")}</FormLabel>
                        <FormControl>
                          <Input
                            type="number"
                            step="any"
                            inputMode="decimal"
                            min="0"
                            {...field}
                            onChange={(event) => field.onChange(Number(event.target.value))}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              )}
              <p className="text-xs text-muted-foreground">{t("consumeProductHint")}</p>
            </div>

            <ChoreAssignmentSection
              control={form.control}
              assignmentType={assignmentType}
              users={users ?? []}
              error={form.formState.errors.assignmentUserIds?.message}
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

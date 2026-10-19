"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useRef, useState } from "react";
import { FileUp } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  choreObjectToForm,
  type BatteryFormValues,
  type ChoreFormValues,
  type PeriodType,
} from "./household-logic";
import {
  useSaveBattery,
  useSaveChore,
  useSaveEquipment,
  useSaveTask,
  useSaveTaskCategory,
  type EquipmentFormValues,
  type TaskFormValues,
} from "./use-household";
import type {
  BatteryObject,
  ChoreObject,
  Equipment,
  TaskCategory,
  TaskObject,
} from "@/lib/grocy/schemas/household";
import type { User } from "@/lib/grocy/schemas/misc";
import { useProducts } from "@/modules/stock/use-stock";
import { useEntityUserfieldValues, useEntityUserfields } from "@/modules/master-data/use-custom-data";
import { UserfieldSection } from "@/modules/master-data/userfield-controls";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  ASSIGNMENT_TYPES,
  type AssignmentType,
  parseAssignmentConfig,
  rescheduleDateToValue,
} from "./household-logic";
import { useMergeChores, useRescheduleChore, useUsers } from "./use-household";
import { Alert, AlertDescription } from "@/components/ui/alert";

/** Forms for household reference data (master-data dialog conventions). */

const WEEKDAY_NUMBERS = [1, 2, 3, 4, 5, 6, 7] as const;

function useWeekdayNames(): string[] {
  const locale = useLocale();
  return useMemo(() => {
    const formatter = new Intl.DateTimeFormat(locale, { weekday: "short" });
    return WEEKDAY_NUMBERS.map((day) => formatter.format(new Date(Date.UTC(2026, 9, 4 + day))).replace(".", ""));
  }, [locale]);
}

function SaveRow({ busy, error, onCancel }: { busy: boolean; error: unknown; onCancel: () => void }) {
  const tCommon = useTranslations("common");
  return (
    <>
      {error !== null && error !== undefined && (
        <p className="text-sm text-destructive" role="alert">
          {error instanceof Error && error.message.length > 0 ? error.message : tCommon("error")}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel} disabled={busy}>
          {tCommon("cancel")}
        </Button>
        <Button type="submit" disabled={busy}>
          {tCommon("save")}
        </Button>
      </DialogFooter>
    </>
  );
}

// ─── Chore form ─────────────────────────────────────────────────────────────

const choreFormSchema = z
  .object({
    name: z.string().min(1, "validationName"),
    description: z.string(),
    periodType: z.enum([
      "manually",
      "hourly",
      "daily",
      "weekly",
      "monthly",
      "yearly",
      "adaptive",
    ]),
    periodInterval: z.number().int().min(1).max(999),
    weeklyDays: z.array(z.number().int().min(1).max(7)),
    monthlyDay: z.number().int().min(1).max(31),
    trackDateOnly: z.boolean(),
    rollover: z.boolean(),
    active: z.boolean(),
    startDate: z.string(),
    consumeProduct: z.boolean(),
    productId: z.string(),
    productAmount: z.number().positive(),
    assignmentType: z.enum(ASSIGNMENT_TYPES),
    assignmentUserIds: z.array(z.number().int().positive()),
  })
  .superRefine((values, ctx) => {
    if (values.periodType === "weekly" && values.weeklyDays.length === 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["weeklyDays"], message: "validationWeeklyDays" });
    }
    if (values.consumeProduct && values.productId === "none") {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["productId"], message: "validationProduct" });
    }
    if (values.assignmentType !== "no-assignment" && values.assignmentUserIds.length === 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["assignmentUserIds"], message: "validationAssignmentUsers" });
    }
  });
type ChoreForm = z.infer<typeof choreFormSchema>;

/** Mechanic explanation per assignment type (literal keys for typed t()). */
function AssignmentHint({ type }: { type: AssignmentType }) {
  const t = useTranslations("household");
  switch (type) {
    case "random":
      return <p className="text-xs text-muted-foreground">{t("assignmentHintRandom")}</p>;
    case "in-alphabetical-order":
      return <p className="text-xs text-muted-foreground">{t("assignmentHintAlphabetical")}</p>;
    case "who-least-did-first":
      return <p className="text-xs text-muted-foreground">{t("assignmentHintLeastDid")}</p>;
    default:
      return <p className="text-xs text-muted-foreground">{t("assignmentHintNone")}</p>;
  }
}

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
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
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
                      <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("periodWeeklyDays")}>
                        {WEEKDAY_NUMBERS.map((day, index) => {
                          const selected = field.value.includes(day);
                          return (
                            <button
                              key={day}
                              type="button"
                              onClick={() => toggle(day)}
                              aria-pressed={selected}
                              className={cn(
                                "h-8 min-w-9 rounded-lg border px-2 text-xs font-medium transition-colors",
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

            <div className="space-y-2 rounded-lg border border-dashed p-3">
              <FormField
                control={form.control}
                name="assignmentType"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("assignmentSectionLabel")}</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="no-assignment">{t("assignmentOptionNone")}</SelectItem>
                        <SelectItem value="random">{t("assignmentOptionRandom")}</SelectItem>
                        <SelectItem value="in-alphabetical-order">{t("assignmentOptionAlphabetical")}</SelectItem>
                        <SelectItem value="who-least-did-first">{t("assignmentOptionLeastDid")}</SelectItem>
                      </SelectContent>
                    </Select>
                    <AssignmentHint type={assignmentType} />
                  </FormItem>
                )}
              />
              {assignmentType !== "no-assignment" && (
                <FormField
                  control={form.control}
                  name="assignmentUserIds"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("assignmentUsersLabel")}</FormLabel>
                      <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("assignmentUsersLabel")}>
                        {(users ?? []).map((user) => {
                          const selected = field.value.includes(user.id);
                          return (
                            <button
                              key={user.id}
                              type="button"
                              onClick={() => {
                                const next = selected
                                  ? field.value.filter((value) => value !== user.id)
                                  : [...field.value, user.id];
                                field.onChange(next);
                              }}
                              aria-pressed={selected}
                              className={cn(
                                "h-8 rounded-full border px-3 text-xs font-medium transition-colors",
                                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                                selected
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "bg-background text-muted-foreground hover:bg-muted/60",
                              )}
                            >
                              {user.display_name ?? user.username}
                            </button>
                          );
                        })}
                        {(users ?? []).length === 0 && (
                          <p className="text-xs text-muted-foreground">{t("assignmentNoUsers")}</p>
                        )}
                      </div>
                      <FormMessage>
                        {form.formState.errors.assignmentUserIds?.message === "validationAssignmentUsers"
                          ? t("validationAssignmentUsers")
                          : undefined}
                      </FormMessage>
                    </FormItem>
                  )}
                />
              )}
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

// ─── Chore reschedule / merge (plans/009) ───────────────────────────────────

/** Datetime column value → input value (date or datetime-local). */
function dbToInputValue(value: string, trackDateOnly: boolean): string {
  if (trackDateOnly) return value.slice(0, 10);
  return value.replace(" ", "T").slice(0, 16);
}

export function RescheduleChoreDialog({
  chore,
  nextExecution,
  onClose,
}: {
  chore: ChoreObject;
  /** Server-calculated next execution (prefill before any override). */
  nextExecution: string | null;
  onClose: () => void;
}) {
  const t = useTranslations("household");
  const tCommon = useTranslations("common");
  const { data: users } = useUsers();
  const save = useRescheduleChore();

  const prefill =
    chore.rescheduled_date !== null
      ? chore.rescheduled_date
      : nextExecution !== null
        ? nextExecution
        : "";
  const [value, setValue] = useState(dbToInputValue(prefill, chore.track_date_only));
  const [userId, setUserId] = useState(
    chore.rescheduled_next_execution_assigned_to_user_id !== null
      ? String(chore.rescheduled_next_execution_assigned_to_user_id)
      : "none",
  );

  const submit = (): void => {
    const dateValue = rescheduleDateToValue(value, chore.track_date_only);
    if (dateValue === null) return;
    save.mutate(
      { choreId: chore.id, dateValue, userId: userId === "none" ? null : Number(userId) },
      { onSuccess: onClose },
    );
  };

  return (
    <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>
            {t("rescheduleTitle")} · {chore.name}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="chore-reschedule-when">{t("rescheduleWhenLabel")}</Label>
            <Input
              id="chore-reschedule-when"
              type={chore.track_date_only ? "date" : "datetime-local"}
              value={value}
              onChange={(event) => setValue(event.target.value)}
              autoFocus
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="chore-reschedule-user">{t("rescheduleUserLabel")}</Label>
            <Select value={userId} onValueChange={setUserId}>
              <SelectTrigger id="chore-reschedule-user" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">{t("assignmentOptionNone")}</SelectItem>
                {(users ?? []).map((user) => (
                  <SelectItem key={user.id} value={String(user.id)}>
                    {user.display_name ?? user.username}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <p className="text-xs text-muted-foreground">{t("rescheduleHint")}</p>
          {save.error !== null && save.error !== undefined && (
            <p className="text-sm text-destructive" role="alert">
              {save.error instanceof Error && save.error.message.length > 0 ? save.error.message : tCommon("error")}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>
              {tCommon("cancel")}
            </Button>
            <Button type="button" onClick={submit} disabled={save.isPending || value.trim().length === 0}>
              {tCommon("save")}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function MergeChoresDialog({
  keep,
  others,
  onClose,
}: {
  keep: ChoreObject;
  /** Candidate chores to absorb (all except the kept one). */
  others: ChoreObject[];
  onClose: () => void;
}) {
  const t = useTranslations("household");
  const tCommon = useTranslations("common");
  const merge = useMergeChores();
  const [removeId, setRemoveId] = useState("none");

  const submit = (): void => {
    if (removeId === "none") return;
    merge.mutate(
      { choreIdToKeep: keep.id, choreIdToRemove: Number(removeId) },
      { onSuccess: onClose },
    );
  };

  return (
    <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>
            {t("mergeTitle")} · {keep.name}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="chore-merge-remove">{t("mergeRemoveLabel")}</Label>
            <Select value={removeId} onValueChange={setRemoveId}>
              <SelectTrigger id="chore-merge-remove" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">{t("mergePickNone")}</SelectItem>
                {others.map((other) => (
                  <SelectItem key={other.id} value={String(other.id)}>
                    {other.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Alert>
            <AlertDescription>{t("mergeHint")}</AlertDescription>
          </Alert>
          {others.length === 0 && <p className="text-sm text-muted-foreground">{t("mergeNoOthers")}</p>}
          {merge.error !== null && merge.error !== undefined && (
            <p className="text-sm text-destructive" role="alert">
              {merge.error instanceof Error && merge.error.message.length > 0 ? merge.error.message : tCommon("error")}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={merge.isPending}>
              {tCommon("cancel")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={submit}
              disabled={merge.isPending || removeId === "none" || others.length === 0}
            >
              {t("mergeConfirm")}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}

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
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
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
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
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

// ─── Task form ──────────────────────────────────────────────────────────────

const taskFormSchema = z.object({
  name: z.string().min(1, "validationName"),
  description: z.string(),
  dueDate: z.string(),
  categoryId: z.string(),
  assignedToUserId: z.string(),
});
type TaskForm = z.infer<typeof taskFormSchema>;

export function TaskFormDialog({
  task,
  categories,
  users,
  onClose,
}: {
  task: TaskObject | null;
  categories: TaskCategory[];
  users: User[];
  onClose: () => void;
}) {
  const t = useTranslations("household");
  const tCommon = useTranslations("common");
  const save = useSaveTask();
  const { data: userfields } = useEntityUserfields("tasks");
  const [userfieldValues, setUserfieldValue] = useEntityUserfieldValues("tasks", task?.userfields);

  const form = useForm<TaskForm>({
    resolver: zodResolver(taskFormSchema),
    defaultValues: {
      name: task?.name ?? "",
      description: task?.description ?? "",
      dueDate: task?.due_date?.slice(0, 10) ?? "",
      categoryId:
        task?.category_id !== null && task?.category_id !== undefined ? String(task.category_id) : "none",
      assignedToUserId:
        task?.assigned_to_user_id !== null && task?.assigned_to_user_id !== undefined
          ? String(task.assigned_to_user_id)
          : "none",
    },
  });

  const onSubmit = (values: TaskForm): void => {
    const payload: TaskFormValues = {
      id: task?.id ?? null,
      name: values.name.trim(),
      description: values.description,
      dueDate: values.dueDate,
      categoryId: values.categoryId,
      assignedToUserId: values.assignedToUserId,
      userfieldValues: (userfields ?? []).length > 0 ? userfieldValues : null,
    };
    save.mutate(payload, { onSuccess: onClose });
  };

  return (
    <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {task === null ? tCommon("add") : tCommon("edit")} · {t("taskFormTitle")}
          </DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("taskNameLabel")}</FormLabel>
                  <FormControl>
                    <Input {...field} autoFocus />
                  </FormControl>
                  <FormMessage>{form.formState.errors.name?.message === "validationName" ? t("validationName") : undefined}</FormMessage>
                </FormItem>
              )}
            />
            <div className="grid grid-cols-2 gap-3">
              <FormField
                control={form.control}
                name="dueDate"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("dueDateLabel")}</FormLabel>
                    <FormControl>
                      <Input type="date" {...field} />
                    </FormControl>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="categoryId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("categoryLabel")}</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="none">{t("anyCategory")}</SelectItem>
                        {categories.map((category) => (
                          <SelectItem key={category.id} value={String(category.id)}>
                            {category.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormItem>
                )}
              />
            </div>
            <FormField
              control={form.control}
              name="assignedToUserId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("assigneeLabel")}</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="none">{t("anyUser")}</SelectItem>
                      {users.map((user) => (
                        <SelectItem key={user.id} value={String(user.id)}>
                          {user.display_name ?? user.username}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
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

// ─── Task category form (simple) ────────────────────────────────────────────

export function TaskCategoryDialog({
  category,
  onClose,
}: {
  category: TaskCategory | null;
  onClose: () => void;
}) {
  const t = useTranslations("household");
  const tCommon = useTranslations("common");
  const save = useSaveTaskCategory();
  const [name, setName] = useState(category?.name ?? "");

  return (
    <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>
            {category === null ? tCommon("add") : tCommon("edit")} · {t("categoryLabel")}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="task-category-name">{t("nameLabel")}</Label>
            <Input
              id="task-category-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoFocus
            />
          </div>
          {save.isError && (
            <p className="text-sm text-destructive" role="alert">
              {save.error instanceof Error ? save.error.message : tCommon("error")}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>
              {tCommon("cancel")}
            </Button>
            <Button
              type="button"
              disabled={save.isPending || name.trim().length === 0}
              onClick={() => save.mutate({ id: category?.id ?? null, name: name.trim() }, { onSuccess: onClose })}
            >
              {tCommon("save")}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}

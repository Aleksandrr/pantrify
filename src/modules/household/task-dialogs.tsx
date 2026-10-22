"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  type TaskFormValues,
  useSaveTask,
  useSaveTaskCategory,
} from "./use-household";
import type { TaskCategory, TaskObject } from "@/lib/grocy/schemas/household";
import type { User } from "@/lib/grocy/schemas/misc";
import { useEntityUserfields, useEntityUserfieldValues } from "@/modules/master-data/use-custom-data";
import { UserfieldSection } from "@/modules/master-data/userfield-controls";
import { Button } from "@/components/ui/button";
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
import { SaveRow } from "./household-ui";

// ─── Task form ──────────────────────────────────────────────────────────────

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
      <DialogContent className="sm:max-w-md">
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

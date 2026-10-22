"use client";

import { useTranslations } from "next-intl";
import type { Control } from "react-hook-form";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import type { AssignmentType } from "./household-logic";
import type { User } from "@/lib/grocy/schemas/misc";
import type { ChoreForm } from "./chore-form-schema";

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

/** Assignment type select + assignee chips (chore form section). */
export function ChoreAssignmentSection({
  control,
  assignmentType,
  users,
  error,
}: {
  control: Control<ChoreForm>;
  assignmentType: AssignmentType;
  users: User[];
  error: string | undefined;
}) {
  const t = useTranslations("household");
  return (
    <div className="space-y-2 rounded-lg border border-dashed p-3">
      <FormField
        control={control}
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
          control={control}
          name="assignmentUserIds"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t("assignmentUsersLabel")}</FormLabel>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("assignmentUsersLabel")}>
                {users.map((user) => {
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
                {users.length === 0 && (
                  <p className="text-xs text-muted-foreground">{t("assignmentNoUsers")}</p>
                )}
              </div>
              <FormMessage>
                {error === "validationAssignmentUsers" ? t("validationAssignmentUsers") : undefined}
              </FormMessage>
            </FormItem>
          )}
        />
      )}
    </div>
  );
}

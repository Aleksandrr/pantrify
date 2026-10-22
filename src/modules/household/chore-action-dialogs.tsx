"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { rescheduleDateToValue } from "./household-logic";
import { useMergeChores, useRescheduleChore, useUsers } from "./use-household";
import type { ChoreObject } from "@/lib/grocy/schemas/household";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

// ─── Chore reschedule / merge (plans/009) ───────────────────────────────────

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

"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useMemo } from "react";
import { toast } from "sonner";
import {
  appendJournalEntry,
  cleanupJournalEntriesForAsset,
  deleteJournal,
  deleteSectionCascade,
  ensureJournalEntity,
  ensureJournalFieldColumn,
  saveUserobject,
  setUserfieldValues,
  type JournalFieldLabels,
} from "@/lib/grocy";
import {
  deleteUserobject,
} from "@/lib/grocy";
import { translateGrocyError } from "@/lib/grocy/errors";
import {
  journalEntityName,
  userentityFieldKey,
  type Userentity,
  type Userfield,
} from "@/lib/grocy/schemas/custom";
import { useUserentities, useUserobjectRows } from "@/modules/master-data/use-custom-data";
import { diffRecordValues, journalEntriesForAsset } from "./lifecycle-logic";

/**
 * Lifecycle hooks (iteration #14; kit removed in #16 per the user's call):
 * journal on/off, status transitions (status first, journal best-effort)
 * and cascading deletes. NO section fields are ever created automatically —
 * the user defines their own fields; the status UI appears by convention
 * when a matching field exists (findStatusField). Everything invalidates the
 * whole grocy query tree — the same broad invalidation the rest of the
 * custom-data module uses.
 */

function useInvalidateGrocy() {
  const queryClient = useQueryClient();
  return () => void queryClient.invalidateQueries({ queryKey: ["grocy"] });
}

/** The hidden journal entity of a section, from cache (null when off). */
export function useJournalEntity(section: Userentity | null): Userentity | null {
  const { data: entities } = useUserentities();
  return useMemo(() => {
    if (section === null || entities === undefined) return null;
    return entities.find((entity) => entity.name === journalEntityName(section.id)) ?? null;
  }, [entities, section]);
}

/** Journal rows of one asset (values merged), newest first. */
export function useJournalEntries(
  journal: Userentity | null,
  assetId: number | null,
): UserobjectRows {
  const { data: rows } = useUserobjectRows(journal);
  return useMemo(() => {
    if (journal === null || assetId === null || rows === undefined) return [];
    return journalEntriesForAsset(rows, assetId);
  }, [journal, assetId, rows]);
}

type UserobjectRows = ReturnType<typeof journalEntriesForAsset>;

function journalFieldLabels(t: ReturnType<typeof useTranslations>): JournalFieldLabels {
  return {
    assetId: t("journalFieldAsset"),
    field: t("journalFieldField"),
    from: t("journalFieldFrom"),
    to: t("journalFieldTo"),
    comment: t("journalFieldComment"),
    author: t("journalFieldAuthor"),
  };
}

/** Creation checkbox: the hidden journal entity for a fresh section — and
 *  nothing else (no auto fields; iteration #16 removed the field kit after
 *  the user called it an unwanted restriction). Idempotent. */
export function useCreateSectionLifecycle() {
  const t = useTranslations("assets");
  const tCommon = useTranslations("common");
  const invalidate = useInvalidateGrocy();
  return useMutation({
    mutationFn: async (section: Userentity) => {
      await ensureJournalEntity(section, t("journalEntityCaption", { name: section.caption }), journalFieldLabels(t));
    },
    onSuccess: () => invalidate(),
    onError: (error: unknown) => toast.error(translateGrocyError(error, tCommon)),
  });
}

/** Toggle on for an existing section: the journal entity only — the section's
 *  fields stay exactly what the user made them. */
export function useEnableJournal() {
  const t = useTranslations("assets");
  const tCommon = useTranslations("common");
  const invalidate = useInvalidateGrocy();
  return useMutation({
    mutationFn: async (section: Userentity) => {
      await ensureJournalEntity(section, t("journalEntityCaption", { name: section.caption }), journalFieldLabels(t));
    },
    onSuccess: () => {
      invalidate();
      toast.success(t("journalEnabled"));
    },
    onError: (error: unknown) => toast.error(translateGrocyError(error, tCommon)),
  });
}

/** Toggle off: delete the journal (rows + fields + entity). */
export function useDeleteJournal() {
  const t = useTranslations("assets");
  const tCommon = useTranslations("common");
  const invalidate = useInvalidateGrocy();
  return useMutation({
    mutationFn: (journal: Userentity) => deleteJournal(journal),
    onSuccess: () => {
      invalidate();
      toast.success(t("journalDisabled"));
    },
    onError: (error: unknown) => toast.error(translateGrocyError(error, tCommon)),
  });
}

export interface TransitionInput {
  section: Userentity;
  statusFieldName: string;
  recordId: number;
  current: string;
  next: string;
  comment: string;
  author: string;
  journal: Userentity | null;
}

/** Status transition: the status PUT is the source of truth (single-key
 *  merge, gotcha №39); the journal row is best-effort afterwards. */
export function useTransitionStatus() {
  const t = useTranslations("assets");
  const tCommon = useTranslations("common");
  const invalidate = useInvalidateGrocy();
  return useMutation({
    mutationFn: async (input: TransitionInput): Promise<boolean> => {
      await setUserfieldValues(userentityFieldKey(input.section.name), input.recordId, {
        [input.statusFieldName]: input.next,
      });
      if (input.journal === null) return true;
      try {
        await appendJournalEntry(input.journal, {
          assetId: input.recordId,
          from: input.current,
          to: input.next,
          comment: input.comment,
          author: input.author,
        });
        return true;
      } catch {
        return false;
      }
    },
    onSuccess: (journalWritten: boolean) => {
      invalidate();
      if (!journalWritten) toast.warning(t("journalWriteFailed"));
    },
    onError: (error: unknown) => toast.error(translateGrocyError(error, tCommon)),
  });
}

/** Section deletion with the full cascade (records, fields, journal — №40). */
export function useDeleteSection() {
  const tCommon = useTranslations("common");
  const invalidate = useInvalidateGrocy();
  return useMutation({
    mutationFn: (section: Userentity) => deleteSectionCascade(section),
    onSuccess: () => invalidate(),
    onError: (error: unknown) => toast.error(translateGrocyError(error, tCommon)),
  });
}

export interface JournaledRecordInput {
  section: Userentity;
  /** null — creating a record; the fresh id comes back from the save. */
  recordId: number | null;
  /** Submitted form values (may carry keys of fields deleted mid-session —
   *  they are filtered out to live definitions before the PUT). */
  values: Record<string, string>;
  /** Stored values of the record (empty object on create). */
  previous: Record<string, string>;
  /** Current field definitions of the section. */
  fields: readonly Userfield[];
  journal: Userentity | null;
  author: string;
}

/**
 * Record save + journal (iteration #40): the record PUT is the source of
 * truth; every changed field is then appended to the section's journal
 * (best-effort, same contract as status transitions — a failed append never
 * blocks the save, it only warns). This closes the hole where edits made
 * through the record dialog never reached the history.
 */
export function useSaveUserobjectWithJournal() {
  const t = useTranslations("assets");
  const tCommon = useTranslations("common");
  const invalidate = useInvalidateGrocy();
  return useMutation({
    mutationFn: async (input: JournaledRecordInput): Promise<boolean> => {
      // Only keys with a live definition are sent: a field deleted from the
      // section while the dialog was open must not resurrect its value.
      const submitted: Record<string, string> = {};
      for (const field of input.fields) {
        submitted[field.name] = input.values[field.name] ?? "";
      }
      const recordId = await saveUserobject({
        id: input.recordId,
        userentityId: input.section.id,
        userentityName: input.section.name,
        values: submitted,
      });
      const changes = diffRecordValues(input.fields, input.previous, submitted);
      if (input.journal === null || changes.length === 0) return true;
      try {
        // Journals created by earlier releases predate the «field» column.
        await ensureJournalFieldColumn(input.journal, t("journalFieldField"));
        for (const change of changes) {
          await appendJournalEntry(input.journal, {
            assetId: recordId,
            field: change.field.caption,
            from: change.from,
            to: change.to,
            comment: "",
            author: input.author,
          });
        }
        return true;
      } catch {
        return false;
      }
    },
    onSuccess: (journalWritten: boolean) => {
      invalidate();
      if (!journalWritten) toast.warning(t("journalRecordWriteFailed"));
    },
    onError: (error: unknown) => toast.error(translateGrocyError(error, tCommon)),
  });
}

/** Record deletion + best-effort cleanup of its journal rows. */
export function useDeleteAssetRecord() {
  const tCommon = useTranslations("common");
  const invalidate = useInvalidateGrocy();
  return useMutation({
    mutationFn: async (input: { recordId: number; journal: Userentity | null }) => {
      await deleteUserobject(input.recordId);
      if (input.journal !== null) {
        try {
          await cleanupJournalEntriesForAsset(input.journal, input.recordId);
        } catch {
          // Best-effort hygiene: orphan journal rows are harmless garbage.
        }
      }
    },
    onSuccess: () => invalidate(),
    onError: (error: unknown) => toast.error(translateGrocyError(error, tCommon)),
  });
}

/** Row count of one journal (for the "disable journal" confirmation). */
export function useJournalRowCount(journal: Userentity | null): number {
  const { data: rows } = useUserobjectRows(journal);
  return journal === null ? 0 : (rows?.length ?? 0);
}

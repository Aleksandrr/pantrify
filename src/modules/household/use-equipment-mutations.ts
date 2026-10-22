"use client";

/**
 * Мутации оборудования (разрез use-household.ts, итерация #27): CRUD с
 * инструкцией (файловая группа equipmentmanuals) и юзерфилдами.
 */

import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { createEquipment, deleteFile, deleteObject, putFile, updateEquipment } from "@/lib/grocy";
import { translateGrocyError } from "@/lib/grocy/errors";
import { setUserfieldValues } from "@/lib/grocy";
import { useInvalidation } from "./household-mutation-base";

export interface EquipmentFormValues {
  id: number | null;
  name: string;
  description: string;
  userfieldValues: Record<string, string> | null;
  /** Instruction manual change (iteration #13): null = keep as-is. */
  manual: { mode: "replace"; file: File } | { mode: "remove" } | null;
  /** The manual file name currently referenced by the row (for replacement). */
  oldManualFileName: string | null;
}

export function useSaveEquipment() {
  const invalidate = useInvalidation();
  const tCommon = useTranslations("common");
  return useMutation({
    mutationFn: async (values: EquipmentFormValues): Promise<number> => {
      const body: Record<string, unknown> = {
        name: values.name,
        description: values.description.trim().length > 0 ? values.description : null,
      };
      // Row first — Grocy's own order (the file column is written after the
      // row exists, mirroring the avatar flow).
      let equipmentId = values.id;
      if (values.id === null) {
        const created = await createEquipment(body);
        equipmentId = created.created_object_id;
      } else {
        await updateEquipment(values.id, body);
      }
      // Instruction manual bytes → the equipmentmanuals file group. PUT fails
      // with 400 when the file exists (fopen 'xb'), so a replacement deletes
      // the superseded file first; failures to delete are swallowed (orphan
      // files are harmless).
      if (values.manual !== null) {
        const fileName = values.manual.mode === "replace" ? buildManualFileName(values.manual.file) : null;
        if (equipmentId !== null) {
          await updateEquipment(equipmentId, { instruction_manual_file_name: fileName });
        }
        if (values.manual.mode === "replace") {
          const oldName = values.oldManualFileName;
          if (oldName !== null && oldName.length > 0) {
            await deleteFile("equipmentmanuals", oldName).catch(() => undefined);
          }
          await putFile("equipmentmanuals", fileName as string, await values.manual.file.arrayBuffer());
        }
      }
      if (values.userfieldValues !== null && equipmentId !== null) {
        await setUserfieldValues("equipment", equipmentId, values.userfieldValues);
      }
      return equipmentId as number;
    },
    onSuccess: () => invalidate(),
    onError: (error: unknown) => toast.error(translateGrocyError(error, tCommon)),
  });
}

/** Stored file name for a newly picked manual (slugified, keeps .pdf). */
function buildManualFileName(file: File): string {
  const base = file.name
    .replace(/\.[^.]+$/, "")
    .toLowerCase()
    .replace(/[^a-z0-9а-яё]+/gi, "-")
    .replace(/^-+|-+$/g, "");
  const safeBase = base.length > 0 ? base : "manual";
  return `${safeBase}.pdf`;
}

export function useDeleteEquipment() {
  const invalidate = useInvalidation();
  const tCommon = useTranslations("common");
  return useMutation({
    mutationFn: (equipmentId: number) => deleteObject("equipment", equipmentId),
    onSuccess: () => invalidate(),
    onError: (error: unknown) => toast.error(translateGrocyError(error, tCommon)),
  });
}

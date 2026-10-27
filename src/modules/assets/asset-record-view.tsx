"use client";

import { useTranslations } from "next-intl";
import { UserobjectDialog } from "./asset-dialogs";
import { RecordDetail } from "./asset-record";
import type { Userentity, Userfield, UserobjectRow } from "@/lib/grocy/schemas/custom";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Record detail branch of the section view — split out of asset-view.tsx in
 * iteration #48 to respect the 500-line file budget (RULES.md 1.11; the same
 * leaf-module move as userfield-dialogs.tsx in the 0.26.0 release ritual).
 * Rendering only: every piece of state stays with the parent section view.
 */
export function AssetRecordView({
  entity,
  recordId,
  rows,
  rowsLoading,
  fields,
  journal,
  canEdit,
  onOpenRecord,
  objectDialog,
  setObjectDialog,
}: {
  entity: Userentity;
  recordId: number;
  rows: UserobjectRow[] | undefined;
  rowsLoading: boolean;
  fields: Userfield[];
  journal: Userentity | null;
  canEdit: boolean;
  onOpenRecord: (recordId: number | null) => void;
  objectDialog: { entity: Userentity; object: UserobjectRow | null } | null;
  setObjectDialog: (target: { entity: Userentity; object: UserobjectRow | null } | null) => void;
}) {
  const t = useTranslations("assets");
  const row = (rows ?? []).find((item) => item.id === recordId) ?? null;

  if (rowsLoading || row === null) {
    if (row === null && !rowsLoading) {
      return (
        <div className="space-y-3 rounded-xl border border-dashed py-12 text-center">
          <p className="text-sm font-medium">{t("recordNotFound")}</p>
          <Button size="sm" variant="outline" onClick={() => onOpenRecord(null)}>
            {t("backToList", { entity: entity.caption })}
          </Button>
        </div>
      );
    }
    return (
      <div className="space-y-3" aria-busy="true">
        <Skeleton className="h-8 w-40 rounded-lg" />
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-48 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <>
      <RecordDetail
        entity={entity}
        row={row}
        fields={fields}
        journal={journal}
        onBack={() => onOpenRecord(null)}
        onEdit={() => setObjectDialog({ entity, object: row })}
      />
      {objectDialog !== null && (
        <UserobjectDialog
          entity={objectDialog.entity}
          object={objectDialog.object}
          canManageFields={canEdit}
          onClose={() => setObjectDialog(null)}
        />
      )}
    </>
  );
}

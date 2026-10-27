"use client";

import { Check, Plus, Search, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { TaskFormDialog } from "./household-dialogs";
import { useCompleteTask, useDeleteTask, useSaveTask, useTasks, useUndoTask, useUsers } from "./use-household";
import { useTaskCategories } from "./use-household";
import { splitTasks, taskCounts } from "./household-logic";
import { taskColumns, TaskRowContent } from "./task-columns";
import { TasksDoneSection } from "./tasks-done-list";
import type { TaskCategory, TaskObject } from "@/lib/grocy/schemas/household";
import { translateGrocyError } from "@/lib/grocy/errors";
import { usePermissions } from "@/modules/user/use-permissions";
import { downloadXlsx } from "@/lib/xlsx";
import { QrBatchDialog, QrBulkButton, type QrBatchLabel } from "@/components/qr/qr-batch-dialog";
import { useBuildQrPayload } from "@/components/qr/use-qr-payload";
import { ListDisplayMenu, ListPagination, useListPrefs, usePagedItems } from "@/components/list/list-prefs";
import { ListView, useColumnFilters } from "@/components/list/list-views";
import { useListSort } from "@/components/list/list-sorting";
import { BulkActionBar, useListSelection } from "@/components/list/list-selection";
import { LabeledSelect } from "@/components/list/list-filters";
import { StatusChips } from "@/components/list/status-chips";
import { DeleteConfirmDialog } from "@/modules/master-data/master-data-dialogs";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";

/** Tasks tab: quick capture, one-tap complete, collapsible done section
 *  (plans/005); three display layouts + pagination since iteration #11. */
export function TasksTab({
  focusTaskId = null,
  onFocusHandled,
}: {
  /** Open this task's form once data arrives (QR deep-links since #50 —
   *  the tasks table has no detail dialog, the form is its record view). */
  focusTaskId?: number | null;
  onFocusHandled?: () => void;
}) {
  const t = useTranslations("household");
  const tCommon = useTranslations("common");
  const tList = useTranslations("list");
  const { data: tasks, isLoading, isError, error, refetch } = useTasks();
  const { data: categories } = useTaskCategories();
  const { data: users } = useUsers();
  const complete = useCompleteTask();
  const undo = useUndoTask();
  const remove = useDeleteTask();
  const save = useSaveTask();
  const { can } = usePermissions();

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "overdue" | "today">("all");
  const [quickName, setQuickName] = useState("");
  const [formTarget, setFormTarget] = useState<TaskObject | null | undefined>(undefined);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);
  const [bulkDelete, setBulkDelete] = useState(false);
  const [qrBatch, setQrBatch] = useState(false);

  // QR deep link (#50): the focused task's form is DERIVED from the row list
  // (same pattern as the chores/batteries focus) — it appears once data
  // arrives and the shared close handler clears the URL focus. focusRow's
  // null (not found / no focus) folds into undefined (closed); formTarget's
  // null keeps meaning «create new» — hence the explicit mapping.
  const focusRow = focusTaskId !== null ? (tasks ?? []).find((row) => row.id === focusTaskId) ?? null : null;
  const activeFormTarget: TaskObject | null | undefined = formTarget !== undefined ? formTarget : focusRow ?? undefined;
  const closeForm = (): void => {
    setFormTarget(undefined);
    if (focusRow !== null) onFocusHandled?.();
  };

  const prefs = useListPrefs("tasks");
  const selection = useListSelection<TaskObject>((row) => row.id, `${search}|${categoryFilter}|${statusFilter}`);
  const canComplete = can("TASKS_MARK_COMPLETED");
  const canUndo = can("TASKS_UNDO_EXECUTION");
  const canEdit = can("MASTER_DATA_EDIT");

  const now = useMemo(() => new Date(), []);
  const categoryById = useMemo(() => {
    const map = new Map<number, TaskCategory>();
    for (const category of categories ?? []) map.set(category.id, category);
    return map;
  }, [categories]);
  const userNameById = useMemo(() => {
    const map = new Map<number, string>();
    for (const user of users ?? []) map.set(user.id, user.display_name ?? user.username);
    return map;
  }, [users]);

  const needle = search.trim().toLowerCase();
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const matchesFilters = (row: TaskObject): boolean => {
    if (needle.length > 0 && !row.name.toLowerCase().includes(needle)) return false;
    if (categoryFilter === "none" && row.category_id !== null) return false;
    if (categoryFilter !== "all" && categoryFilter !== "none" && row.category_id !== Number(categoryFilter)) return false;
    if (statusFilter === "overdue" && !(row.due_date !== null && row.due_date < todayIso)) return false;
    if (statusFilter === "today" && row.due_date !== todayIso) return false;
    return true;
  };

  const { open, done } = useMemo(() => splitTasks(tasks ?? [], now), [tasks, now]);
  const visibleOpen = open.filter(matchesFilters);
  const visibleDone = done.filter(matchesFilters);
  const counts = taskCounts(tasks ?? [], now);

  // Column filters (iteration #23): inputs live under the table headers;
  // the card/compact modes keep the search box above.
  const columns = useMemo(
    () =>
      taskColumns({
        t,
        tCommon,
        categoryById,
        userNameById,
        now,
        canComplete,
        canEdit,
        onComplete: (row) => complete.mutate({ taskId: row.id, taskName: row.name }),
        onEdit: (row) => setFormTarget(row),
        onDelete: (row) => setDeleteTarget({ id: row.id, name: row.name }),
        isPending: complete.isPending,
      }),
    [t, tCommon, categoryById, userNameById, now, canComplete, canEdit, complete, setFormTarget, setDeleteTarget],
  );
  const { filtered, filters } = useColumnFilters(visibleOpen, columns);
  // Click-to-sort (iteration #37): filters first, sort second — the header
  // clicks reorder exactly what's visible. Sorting keeps the selection but
  // re-pages.
  const { sorted, sort, toggle: toggleSort, sortKey } = useListSort(filtered, columns);
  const paged = usePagedItems(
    sorted,
    prefs.pageSize,
    `${search}|${categoryFilter}|${statusFilter}|${JSON.stringify(filters.values)}|${sortKey}`,
  );

  // Batch QR labels (#50): the checked rows as printable labels. Declared
  // BEFORE the early isError return — hooks must run on every render.
  const bulkDeleteIds = visibleOpen.filter((row) => selection.isSelected(row)).map((row) => ({ id: row.id, name: row.name }));
  const qrPayload = useBuildQrPayload();
  const qrBatchItems: QrBatchLabel[] = useMemo(
    () =>
      bulkDeleteIds.map((row) => ({
        key: row.id,
        title: row.name,
        subtitle: t("tabTasks"),
        payload: qrPayload({ kind: "task", id: row.id }),
      })),
    [bulkDeleteIds, t, qrPayload],
  );

  if (isError) {
    return (
      <Alert variant="destructive" className="mt-4">
        <AlertTitle>{tCommon("error")}</AlertTitle>
        <AlertDescription className="flex items-center gap-3">
          <span>{translateGrocyError(error, tCommon)}</span>
          <Button size="sm" variant="outline" onClick={() => void refetch()}>
            {tCommon("retry")}
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  const onQuickAdd = (): void => {
    const name = quickName.trim();
    if (name.length === 0) return;
    setQuickName("");
    save.mutate(
      { id: null, name, description: "", dueDate: "", categoryId: "none", assignedToUserId: "none", userfieldValues: null },
      {
        onError: () => setQuickName(name),
      },
    );
  };

  // Bulk actions over the checked rows (iteration #12).
  const bulkComplete = (): void => {
    for (const row of visibleOpen) {
      if (selection.isSelected(row)) {
        complete.mutate({ taskId: row.id, taskName: row.name });
      }
    }
    selection.clear();
  };

  return (
    <div className="space-y-4">
      {canEdit && (
      <form
        className="flex items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          onQuickAdd();
        }}
      >
        <div className="relative min-w-0 flex-1">
          <Plus
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            value={quickName}
            onChange={(event) => setQuickName(event.target.value)}
            placeholder={t("newTaskPlaceholder")}
            className="pl-9"
            aria-label={t("newTaskPlaceholder")}
          />
        </div>
        <Button type="submit" size="sm" variant="outline" disabled={quickName.trim().length === 0 || save.isPending}>
          {tCommon("add")}
        </Button>
      </form>
      )}

      <div className="flex flex-wrap items-end gap-2">
        <div className="relative min-w-44 flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t("searchTask")}
            className="pl-9"
            aria-label={t("searchTask")}
            type="search"
          />
        </div>
        <LabeledSelect
          label={t("filterCategory")}
          value={categoryFilter}
          onChange={setCategoryFilter}
          options={[
            { value: "none", label: t("anyCategory") },
            ...(categories ?? []).map((category) => ({ value: String(category.id), label: category.name })),
          ]}
          allLabel={t("filterAll")}
          className="w-36"
        />
        <ListDisplayMenu mode={prefs.mode} onModeChange={prefs.setMode} />
        {canEdit && (
          <Button size="sm" onClick={() => setFormTarget(null)}>
            <Plus className="size-4" aria-hidden />
            {t("addTask")}
          </Button>
        )}
      </div>

      <StatusChips
        label={t("filterStatusLabel")}
        value={statusFilter}
        onChange={(value) => setStatusFilter(value as typeof statusFilter)}
        chips={[
          { value: "all", label: t("filterAll"), count: counts.total },
          { value: "overdue", label: t("filterOverdue"), count: counts.overdue },
          { value: "today", label: t("filterToday"), count: counts.dueToday },
        ]}
      />

      <BulkActionBar
        count={selection.count}
        onClear={selection.clear}
        onExport={() => {
          const rows = visibleOpen.filter((row) => selection.isSelected(row));
          void downloadXlsx(
            [
              {
                name: t("title"),
                rows: [
                  [t("taskNameLabel"), t("dueDateLabel"), t("categoryLabel"), t("assigneeLabel")],
                  ...rows.map((row) => [
                    row.name,
                    row.due_date ?? "",
                    row.category_id !== null ? (categoryById.get(row.category_id)?.name ?? "") : "",
                    row.assigned_to_user_id !== null ? (userNameById.get(row.assigned_to_user_id) ?? "") : "",
                  ]),
                ],
              },
            ],
            `${t("title")} ${new Date().toISOString().slice(0, 10)}`,
          );
        }}
      >
        {canComplete && (
          <Button type="button" size="sm" disabled={complete.isPending} onClick={bulkComplete}>
            <Check className="size-4" aria-hidden />
            {tList("bulkComplete")}
          </Button>
        )}
        <QrBulkButton count={selection.count} onClick={() => setQrBatch(true)} />
        {canEdit && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="text-destructive hover:text-destructive"
            disabled={remove.isPending || selection.count === 0}
            onClick={() => setBulkDelete(true)}
          >
            <Trash2 className="size-4" aria-hidden />
            {tList("bulkDelete")}
          </Button>
        )}
      </BulkActionBar>

      {isLoading ? (
        <div className="space-y-2" aria-busy="true">
          {Array.from({ length: 5 }, (_, index) => (
            <Skeleton key={index} className="h-16 w-full rounded-xl" />
          ))}
        </div>
      ) : visibleOpen.length === 0 && visibleDone.length === 0 ? (
        <div className="space-y-3 rounded-xl border border-dashed py-10 text-center">
          <p className="text-sm font-medium">{tasks === undefined || tasks.length === 0 ? t("emptyTasks") : tCommon("empty")}</p>
        </div>
      ) : (
        <>
          {visibleOpen.length > 0 && (
            <div className="space-y-3">
              <ListView
                mode={prefs.mode}
                items={paged.pageItems}
                keyOf={(row) => row.id}
                ariaLabel={t("title")}
                sort={sort}
                onSortToggle={toggleSort}
                selectionAdapter={{
                  selection,
                  pageItems: paged.pageItems,
                  rowLabel: (row) => row.name,
                  selectAllLabel: tList("selectAll"),
                }}
                columns={columns}
                columnFilters={filters}
                renderCard={(row) => (
                  <TaskRowContent
                    row={row}
                    variant="card"
                    categoryById={categoryById}
                    userNameById={userNameById}
                    now={now}
                    canComplete={canComplete}
                    canEdit={canEdit}
                    onComplete={() => complete.mutate({ taskId: row.id, taskName: row.name })}
                    onEdit={() => setFormTarget(row)}
                    onDelete={() => setDeleteTarget({ id: row.id, name: row.name })}
                  />
                )}
                renderCompact={(row) => (
                  <TaskRowContent
                    row={row}
                    variant="compact"
                    categoryById={categoryById}
                    userNameById={userNameById}
                    now={now}
                    canComplete={canComplete}
                    canEdit={canEdit}
                    onComplete={() => complete.mutate({ taskId: row.id, taskName: row.name })}
                    onEdit={() => setFormTarget(row)}
                    onDelete={() => setDeleteTarget({ id: row.id, name: row.name })}
                  />
                )}
              />
              <ListPagination
                page={paged.page}
                pageCount={paged.pageCount}
                total={paged.total}
                from={paged.from}
                to={paged.to}
                onPage={paged.setPage}
                pageSize={prefs.pageSize}
                onPageSizeChange={prefs.setPageSize}
              />
            </div>
          )}

          <TasksDoneSection
            rows={visibleDone}
            categoryById={categoryById}
            canUndo={canUndo}
            undoPending={undo.isPending}
            onUndo={(row) => undo.mutate({ taskId: row.id, taskName: row.name })}
            onDelete={(row) => setDeleteTarget({ id: row.id, name: row.name })}
          />
        </>
      )}

      {activeFormTarget !== undefined && (
        <TaskFormDialog
          task={activeFormTarget}
          categories={categories ?? []}
          users={users ?? []}
          onClose={closeForm}
        />
      )}
      {qrBatch && qrBatchItems.length > 0 && (
        <QrBatchDialog items={qrBatchItems} onClose={() => setQrBatch(false)} />
      )}
      {deleteTarget !== null && (
        <DeleteConfirmDialog
          name={deleteTarget.name}
          busy={remove.isPending}
          onConfirm={() => {
            remove.mutate(deleteTarget.id, { onSettled: () => setDeleteTarget(null) });
          }}
          onClose={() => setDeleteTarget(null)}
        />
      )}
      {bulkDelete && bulkDeleteIds.length > 0 && (
        <DeleteConfirmDialog
          name={bulkDeleteIds.map((row) => row.name).join(", ")}
          busy={remove.isPending}
          onConfirm={() => {
            for (const row of bulkDeleteIds) {
              remove.mutate(row.id);
            }
            selection.clear();
            setBulkDelete(false);
          }}
          onClose={() => setBulkDelete(false)}
        />
      )}
    </div>
  );
}

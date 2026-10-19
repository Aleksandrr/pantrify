"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  addUserfieldListValue,
  deleteUserentity,
  deleteUserfieldDefinition,
  deleteUserobject,
  getUserentities,
  getUserfieldDefinitions,
  getUserobjectRows,
  getUserobjects,
  saveUserentity,
  saveUserfieldDefinition,
  saveUserobject,
  type UserentityInput,
  type UserfieldInput,
  type UserobjectInput,
} from "@/lib/grocy";
import { grocyKeys } from "@/lib/grocy/query-keys";
import { translateGrocyError } from "@/lib/grocy/errors";
import { userentityFieldKey, type Userentity } from "@/lib/grocy/schemas/custom";

/**
 * Hooks for Grocy customization data (design.md §8.7): userfield
 * definitions, custom entities ("активы") and their rows. Online-only
 * like the rest of master data — reference edits are rare and atomic.
 */

function useCustomInvalidation() {
  const queryClient = useQueryClient();
  return () => void queryClient.invalidateQueries({ queryKey: ["grocy"] });
}

/** All userfield definitions (all entities). */
export function useUserfieldDefinitions() {
  return useQuery({
    queryKey: grocyKeys.userfieldDefinitions,
    queryFn: getUserfieldDefinitions,
    staleTime: 60_000,
  });
}

/** Definitions filtered to one entity key (built-in or userentity-*). */
export function useEntityUserfields(entityKey: string) {
  const { data, ...rest } = useUserfieldDefinitions();
  return { ...rest, data: (data ?? []).filter((field) => field.entity === entityKey) };
}

export function useUserentities() {
  return useQuery({ queryKey: grocyKeys.userentities, queryFn: getUserentities, staleTime: 60_000 });
}

export function useUserobjects() {
  return useQuery({ queryKey: grocyKeys.userobjects, queryFn: getUserobjects });
}

/** Rows of one custom entity with field values merged (one GET per row —
 *  values are not embedded in /objects/userobjects, verified live). */
export function useUserobjectRows(userentity: Userentity | null) {
  const { data: objects } = useUserobjects();
  const entityKey = userentity !== null ? userentityFieldKey(userentity.name) : "";
  const rows = userentity !== null ? (objects ?? []).filter((o) => o.userentity_id === userentity.id) : [];
  return useQuery({
    queryKey: [...grocyKeys.userobjectValues(entityKey), rows.map((row) => row.id)],
    queryFn: () => {
      if (userentity === null) return Promise.resolve([]);
      return getUserobjectRows(userentity.name, rows);
    },
    enabled: userentity !== null && objects !== undefined,
    staleTime: 30_000,
  });
}

export function useSaveUserfieldDefinition() {
  const tCommon = useTranslations("common");
  const invalidate = useCustomInvalidation();
  return useMutation({
    mutationFn: (input: UserfieldInput) => saveUserfieldDefinition(input),
    onSuccess: () => invalidate(),
    onError: (error: unknown) => toast.error(translateGrocyError(error, tCommon)),
  });
}

export function useDeleteUserfieldDefinition() {
  const tCommon = useTranslations("common");
  const invalidate = useCustomInvalidation();
  return useMutation({
    mutationFn: (id: number) => deleteUserfieldDefinition(id),
    onSuccess: () => invalidate(),
    onError: (error: unknown) => toast.error(translateGrocyError(error, tCommon)),
  });
}

/** Inline "add value on the fly" for list userfields (design.md §10):
 *  appends to the field's config; resolves to the effective option so the
 *  caller selects it in the open form. */
export function useAddUserfieldListValue() {
  const tCommon = useTranslations("common");
  const invalidate = useCustomInvalidation();
  return useMutation({
    mutationFn: (input: { fieldId: number; value: string }) =>
      addUserfieldListValue(input.fieldId, input.value),
    onSuccess: () => invalidate(),
    onError: (error: unknown) => toast.error(translateGrocyError(error, tCommon)),
  });
}

export function useSaveUserentity() {
  const tCommon = useTranslations("common");
  const invalidate = useCustomInvalidation();
  return useMutation({
    mutationFn: (input: UserentityInput) => saveUserentity(input),
    onSuccess: () => invalidate(),
    onError: (error: unknown) => toast.error(translateGrocyError(error, tCommon)),
  });
}

export function useDeleteUserentity() {
  const tCommon = useTranslations("common");
  const invalidate = useCustomInvalidation();
  return useMutation({
    mutationFn: (id: number) => deleteUserentity(id),
    onSuccess: () => invalidate(),
    onError: (error: unknown) => toast.error(translateGrocyError(error, tCommon)),
  });
}

export function useSaveUserobject() {
  const tCommon = useTranslations("common");
  const invalidate = useCustomInvalidation();
  return useMutation({
    mutationFn: (input: UserobjectInput) => saveUserobject(input),
    onSuccess: () => invalidate(),
    onError: (error: unknown) => toast.error(translateGrocyError(error, tCommon)),
  });
}

export function useDeleteUserobject() {
  const tCommon = useTranslations("common");
  const invalidate = useCustomInvalidation();
  return useMutation({
    mutationFn: (id: number) => deleteUserobject(id),
    onSuccess: () => invalidate(),
    onError: (error: unknown) => toast.error(translateGrocyError(error, tCommon)),
  });
}

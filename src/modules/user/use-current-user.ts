"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  buildPictureFileName,
  pictureColumnValue,
  syncUserPictureFile,
  type PictureChange,
} from "@/lib/grocy/pictures";
import { getCurrentUser, updateUserPicture } from "@/lib/grocy/endpoints/users";
import { normalizeCurrentUser, type User } from "@/lib/grocy/schemas/misc";
import { grocyKeys } from "@/lib/grocy/query-keys";
import { translateGrocyError } from "@/lib/grocy/errors";
import { useConnectionStatus } from "@/modules/connection/use-connection";

/** Current Grocy user (GET /user — demo instances return an array, normalized). */
export function useCurrentUser() {
  const { data: connection } = useConnectionStatus();
  return useQuery({
    queryKey: grocyKeys.currentUser,
    queryFn: async () => normalizeCurrentUser(await getCurrentUser()),
    enabled: connection?.connected === true,
    staleTime: 5 * 60_000,
  });
}

/** Initials for the avatar fallback: first letters of up to two words. */
export function userInitials(displayName: string): string {
  const words = displayName.trim().split(/\s+/).filter((word) => word.length > 0);
  if (words.length === 0) return "?";
  const first = words[0]?.[0] ?? "";
  const second = words.length > 1 ? (words[1]?.[0] ?? "") : "";
  return (first + second).toUpperCase();
}

/** Best display name: display_name (first + last when set), else username. */
export function userDisplayName(user: User): string {
  return user.display_name ?? user.username;
}

/**
 * Avatar upload/remove (iteration #10, verified live):
 *  1. PUT /users/{id} with the new picture_file_name (row first — Grocy's order);
 *  2. upload the bytes to the userpictures group;
 *  3. delete the superseded file (failures swallowed — orphan is harmless).
 */
export function useSaveAvatar() {
  const tCommon = useTranslations("common");
  const tSettings = useTranslations("settings");
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ user, change }: { user: User; change: PictureChange }) => {
      const columnValue = pictureColumnValue(change);
      if (columnValue !== undefined) {
        await updateUserPicture(user, columnValue);
        await syncUserPictureFile(change);
      }
      return user.id;
    },
    onSuccess: (userId) => {
      void queryClient.invalidateQueries({ queryKey: grocyKeys.currentUser });
      void queryClient.invalidateQueries({ queryKey: ["grocy"] });
      toast.success(tSettings("avatarSaved"));
      return userId;
    },
    onError: (error: unknown) => toast.error(translateGrocyError(error, tCommon)),
  });
}

/** Stored file name for a newly picked avatar file. */
export function avatarFileName(file: File): string {
  return buildPictureFileName(file.name);
}

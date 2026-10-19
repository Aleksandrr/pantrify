"use client";

import { useState } from "react";
import { UserRound } from "lucide-react";
import { grocyAvatarUrl } from "@/lib/grocy/file-url";
import { cn } from "@/lib/utils";
import { userDisplayName, userInitials } from "./use-current-user";
import type { User } from "@/lib/grocy/schemas/misc";

/** Avatar sizes: sm — sidebar rail / mobile header, md — sidebar header, lg — profile settings. */
const SIZE_CLASS = {
  sm: "size-7 text-[11px]",
  md: "size-9 text-sm",
  lg: "size-20 text-2xl",
} as const;

const ICON_CLASS = {
  sm: "size-4",
  md: "size-4.5",
  lg: "size-9",
} as const;

/**
 * User avatar: Grocy picture (userpictures group via BFF) with graceful
 * fallbacks — broken/missing file falls back to initials, unknown user to a
 * generic person icon (the menu stays usable offline).
 */
export function UserAvatar({
  user,
  size = "md",
  className,
}: {
  user: User | null | undefined;
  size?: keyof typeof SIZE_CLASS;
  className?: string;
}) {
  const [broken, setBroken] = useState(false);
  const pictureUrl = user?.picture_file_name !== null && user?.picture_file_name !== undefined && !broken
    ? grocyAvatarUrl(user.picture_file_name)
    : null;

  if (user === null || user === undefined) {
    return (
      <span
        aria-hidden
        className={cn(
          "flex shrink-0 items-center justify-center rounded-full border border-dashed text-muted-foreground",
          SIZE_CLASS[size],
          className,
        )}
      >
        <UserRound className={ICON_CLASS[size]} />
      </span>
    );
  }

  if (pictureUrl !== null) {
    return (
      <img
        src={pictureUrl}
        alt=""
        onError={() => setBroken(true)}
        className={cn("shrink-0 rounded-full object-cover", SIZE_CLASS[size], className)}
      />
    );
  }

  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full bg-primary/15 font-semibold text-primary",
        SIZE_CLASS[size],
        className,
      )}
    >
      {userInitials(userDisplayName(user))}
    </span>
  );
}

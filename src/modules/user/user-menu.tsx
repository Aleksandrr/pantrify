"use client";

import { FileSpreadsheet, History, Monitor, MoonStar, Settings2, Sun } from "lucide-react";
import { useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";
import { UserAvatar } from "./user-avatar";
import { useCurrentUser, userDisplayName } from "./use-current-user";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

/**
 * Account menu (iteration #12): the avatar with the user's name lives in
 * the header, top-right — "like normal systems". Theme switching, the
 * operations journal and the settings entry all live here; the sidebar keeps
 * only navigation. The menu stays usable offline: the identity degrades to a
 * generic avatar, theme, journal and settings remain local features.
 */
export function UserMenuButton({
  compact = false,
  onNavigateSettings,
  onNavigateJournal,
  onOpenReports,
}: {
  compact?: boolean;
  onNavigateSettings: () => void;
  onNavigateJournal: () => void;
  onOpenReports?: () => void;
}) {
  const tNav = useTranslations("nav");
  const tSettings = useTranslations("settings");
  const { theme, setTheme } = useTheme();
  const { data: user } = useCurrentUser();
  // next-themes: avoid hydration mismatch — the stored theme is only trusted
  // after mount (SSR snapshot is "system", same as the server-rendered value).
  const mounted = useSyncExternalStore(
    () => () => undefined,
    () => true,
    () => false,
  );

  const name = user !== null && user !== undefined ? userDisplayName(user) : null;
  const login = user?.username ?? null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          "group flex items-center rounded-full text-left transition-colors",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
          compact ? "gap-2 px-1.5 py-1 hover:bg-accent" : "gap-2.5 px-2 py-1.5 hover:bg-accent",
          "data-[state=open]:bg-accent",
        )}
        aria-label={tSettings("accountMenu")}
      >
        <UserAvatar user={user} size={compact ? "sm" : "md"} />
        {compact ? (
          // Header: avatar + first/last name, hidden on phones to keep the
          // bar uncluttered (the menu itself always shows the name).
          <span className="hidden max-w-40 truncate text-sm font-semibold leading-tight md:block">{name ?? tSettings("accountGuest")}</span>
        ) : (
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block truncate text-sm font-semibold">{name ?? tSettings("accountGuest")}</span>
            {login !== null && name !== null && login !== name && (
              <span className="block truncate text-xs text-muted-foreground">{login}</span>
            )}
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        {name !== null && (
          <>
            <DropdownMenuLabel className="truncate text-xs font-semibold text-foreground normal-case">
              {name}
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuRadioGroup
          value={mounted ? theme ?? "system" : "system"}
          onValueChange={(value) => setTheme(value)}
          aria-label={tSettings("theme")}
        >
          <DropdownMenuRadioItem value="system">
            <Monitor className="size-4" aria-hidden />
            {tSettings("themeSystem")}
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="light">
            <Sun className="size-4" aria-hidden />
            {tSettings("themeLight")}
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="dark">
            <MoonStar className="size-4" aria-hidden />
            {tSettings("themeDark")}
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={onNavigateJournal}>
          <History className="size-4" aria-hidden />
          {tNav("transactions")}
        </DropdownMenuItem>
        {onOpenReports !== undefined && (
          <DropdownMenuItem onSelect={onOpenReports}>
            <FileSpreadsheet className="size-4" aria-hidden />
            {tSettings("reportsTitle")}
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={onNavigateSettings}>
          <Settings2 className="size-4" aria-hidden />
          {tNav("settings")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

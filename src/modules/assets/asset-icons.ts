import {
  Baby,
  Battery,
  Bike,
  BookOpen,
  Boxes,
  Briefcase,
  Camera,
  Car,
  Clock,
  Coffee,
  Coins,
  Dog,
  Dumbbell,
  Film,
  Folder,
  Gamepad2,
  Gift,
  Heart,
  House,
  Key,
  Laptop,
  Leaf,
  Lightbulb,
  type LucideIcon,
  Music,
  Package,
  PawPrint,
  Plane,
  Printer,
  Shirt,
  Smartphone,
  Smile,
  Star,
  Tag,
  Tv,
  Utensils,
  Wine,
  Wrench,
} from "lucide-react";

/**
 * Grocy stores a Font Awesome CSS class on each userentity (free text, e.g.
 * "fa-solid fa-smile", placeholder of its userentity form). This app uses
 * lucide icons — the last fa-name segment is mapped to the closest lucide
 * glyph; unknown names fall back to the generic asset icon.
 */

export const FA_TO_LUCIDE: Record<string, LucideIcon> = {
  archive: Boxes,
  baby: Baby,
  battery: Battery,
  bike: Bike,
  book: BookOpen,
  books: BookOpen,
  box: Boxes,
  boxes: Boxes,
  briefcase: Briefcase,
  camera: Camera,
  car: Car,
  clock: Clock,
  coffee: Coffee,
  coin: Coins,
  coins: Coins,
  dog: Dog,
  dumbbell: Dumbbell,
  film: Film,
  folder: Folder,
  folderopen: Folder,
  gamepad: Gamepad2,
  gift: Gift,
  heart: Heart,
  home: House,
  house: House,
  key: Key,
  laptop: Laptop,
  leaf: Leaf,
  lightbulb: Lightbulb,
  music: Music,
  package: Package,
  paw: PawPrint,
  plane: Plane,
  printer: Printer,
  shirt: Shirt,
  smartphone: Smartphone,
  smile: Smile,
  star: Star,
  tag: Tag,
  tools: Wrench,
  tv: Tv,
  utensils: Utensils,
  wine: Wine,
  wrench: Wrench,
};

/** Fallback icon for entities without (or with unknown) icon_css_class. */
export const DEFAULT_ASSET_ICON: LucideIcon = Boxes;

/** Font Awesome name (last fa- segment) for a css class, null when unknown. */
export function assetIconName(iconCssClass: string | null | undefined): string | null {
  if (iconCssClass === null || iconCssClass === undefined) return null;
  const segments = iconCssClass
    .toLowerCase()
    .split(/\s+/)
    .filter((segment) => segment.length > 0)
    .reverse();
  for (const segment of segments) {
    const name = segment.replace(/^fa[srbld]?-/, "").replace(/-/g, "");
    if (name in FA_TO_LUCIDE) return name;
  }
  return null;
}

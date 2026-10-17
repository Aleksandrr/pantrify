import { cn } from "@/lib/utils";

/**
 * Pantrify custom illustration set — hand-drawn SVGs in the app's visual
 * language: 5px rounded strokes over `currentColor`, emerald accents via
 * `.text-primary` groups, soft backdrop blobs with low fill-opacity. They
 * inherit the theme automatically (light/dark) because everything is
 * currentColor-based.
 */

export interface IllustrationProps {
  className?: string | undefined;
  /** When set, the illustration is exposed to assistive tech as a titled image. */
  title?: string | undefined;
}

function Frame({ className, title, children }: IllustrationProps & { children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 240 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("h-32 w-48 text-foreground/75", className)}
      aria-hidden={title === undefined ? true : undefined}
      role={title !== undefined ? "img" : undefined}
    >
      {title !== undefined && <title>{title}</title>}
      {children}
    </svg>
  );
}

/** Empty stock — a pantry shelf waiting to be filled. */
export function EmptyPantryIllustration({ className, title }: IllustrationProps) {
  return (
    <Frame className={className} title={title}>
      <circle cx="120" cy="88" r="58" fill="currentColor" fillOpacity="0.05" />
      <circle cx="196" cy="36" r="5" fill="currentColor" fillOpacity="0.12" />
      <circle cx="42" cy="52" r="3" fill="currentColor" fillOpacity="0.12" />
      {/* shelf */}
      <path d="M36 110 H204" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
      <path d="M52 124 H188" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeOpacity="0.4" />
      {/* jar */}
      <rect x="64" y="74" width="30" height="36" rx="7" stroke="currentColor" strokeWidth="4" />
      <path d="M70 66 h18" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
      <path d="M70 92 h18" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeOpacity="0.5" />
      {/* tilted box */}
      <g className="text-primary" transform="rotate(8 148 92)">
        <rect x="130" y="70" width="36" height="40" rx="4" stroke="currentColor" strokeWidth="4" />
        <path d="M130 84 h36" stroke="currentColor" strokeWidth="3" strokeOpacity="0.6" />
      </g>
      {/* leaf accent */}
      <g className="text-primary">
        <path
          d="M174 58c14-12 32-16 44-10-2 14-14 26-30 26-8 0-13-6-14-16Z"
          stroke="currentColor"
          strokeWidth="4"
          strokeLinejoin="round"
        />
        <path d="M180 62c10-8 24-12 32-10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      </g>
    </Frame>
  );
}

/** Empty shopping list — a basket with a fresh note tucked in. */
export function EmptyListIllustration({ className, title }: IllustrationProps) {
  return (
    <Frame className={className} title={title}>
      <circle cx="120" cy="86" r="58" fill="currentColor" fillOpacity="0.05" />
      <circle cx="46" cy="118" r="4" fill="currentColor" fillOpacity="0.12" />
      {/* note */}
      <g className="text-primary">
        <rect x="94" y="38" width="52" height="40" rx="6" stroke="currentColor" strokeWidth="4" transform="rotate(-6 120 58)" />
        <path d="M104 54 h32M104 64 h20" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeOpacity="0.6" />
      </g>
      {/* basket */}
      <path
        d="M62 84 H178 L166 128 a14 14 0 0 1 -13 10 H87 a14 14 0 0 1 -13 -10 Z"
        stroke="currentColor"
        strokeWidth="5"
        strokeLinejoin="round"
      />
      <path d="M88 84 L98 128M120 84 V138M152 84 L142 128" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeOpacity="0.45" />
      <path d="M92 84 C92 56 148 56 148 84" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
      {/* check dot */}
      <g className="text-primary">
        <circle cx="186" cy="112" r="12" stroke="currentColor" strokeWidth="4" />
        <path d="M181 112 l3.5 3.5 7-7" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </Frame>
  );
}

/** Empty history — a blank journal page. */
export function EmptyJournalIllustration({ className, title }: IllustrationProps) {
  return (
    <Frame className={className} title={title}>
      <circle cx="120" cy="84" r="58" fill="currentColor" fillOpacity="0.05" />
      <circle cx="192" cy="122" r="4" fill="currentColor" fillOpacity="0.12" />
      {/* page */}
      <path
        d="M84 34 h60 a10 10 0 0 1 10 10 v72 a10 10 0 0 1 -10 10 H84 a10 10 0 0 1 -10 -10 V44 a10 10 0 0 1 10 -10 Z"
        stroke="currentColor"
        strokeWidth="5"
        strokeLinejoin="round"
      />
      <path d="M96 58 h36M96 74 h36M96 90 h24" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeOpacity="0.45" />
      {/* clip */}
      <rect x="104" y="26" width="20" height="14" rx="5" stroke="currentColor" strokeWidth="4" />
      {/* pen accent */}
      <g className="text-primary">
        <path d="M158 46 l16 -16 10 10 -16 16 -12 2 Z" stroke="currentColor" strokeWidth="4" strokeLinejoin="round" />
        <path d="M156 60 l-8 8" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      </g>
    </Frame>
  );
}

/** Offline — the cloud is unreachable. */
export function OfflineIllustration({ className, title }: IllustrationProps) {
  return (
    <Frame className={className} title={title}>
      <circle cx="120" cy="84" r="58" fill="currentColor" fillOpacity="0.05" />
      {/* device */}
      <rect x="88" y="92" width="64" height="42" rx="8" stroke="currentColor" strokeWidth="5" />
      <path d="M108 128 h24" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
      {/* cloud */}
      <g className="text-primary">
        <path
          d="M92 74 a16 16 0 0 1 6 -31 a22 22 0 0 1 42 -4 a15 15 0 0 1 8 27"
          stroke="currentColor"
          strokeWidth="5"
          strokeLinejoin="round"
          strokeLinecap="round"
          transform="translate(0 6)"
        />
      </g>
      {/* slash */}
      <path d="M74 118 L166 42" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
    </Frame>
  );
}

/** No connection — plug and socket with a gap. */
export function UnpluggedIllustration({ className, title }: IllustrationProps) {
  return (
    <Frame className={className} title={title}>
      <circle cx="120" cy="84" r="58" fill="currentColor" fillOpacity="0.05" />
      {/* server */}
      <rect x="40" y="58" width="52" height="72" rx="10" stroke="currentColor" strokeWidth="5" />
      <path d="M40 82 h52" stroke="currentColor" strokeWidth="3" strokeOpacity="0.4" />
      <circle cx="54" cy="70" r="3" fill="currentColor" />
      <path d="M52 96 h12M52 108 h20" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeOpacity="0.45" />
      {/* spark gap */}
      <g className="text-primary">
        <path d="M108 74 l6 10 -6 10 8 -4" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M112 62 l4 6" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      </g>
      {/* plug + cable */}
      <path d="M138 84 c14 0 14 -26 34 -26" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeOpacity="0.5" />
      <rect x="138" y="72" width="26" height="24" rx="6" stroke="currentColor" strokeWidth="5" />
      <path d="M164 78 h10M164 90 h10" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
    </Frame>
  );
}

/** Empty master data — an open catalog drawer with cards. */
export function EmptyCatalogIllustration({ className, title }: IllustrationProps) {
  return (
    <Frame className={className} title={title}>
      <circle cx="120" cy="84" r="58" fill="currentColor" fillOpacity="0.05" />
      <circle cx="190" cy="42" r="4" fill="currentColor" fillOpacity="0.12" />
      {/* drawer */}
      <rect x="58" y="64" width="124" height="76" rx="10" stroke="currentColor" strokeWidth="5" />
      <path d="M70 92 h100M70 110 h64" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeOpacity="0.45" />
      {/* handle */}
      <path d="M100 140 v12 h40 v-12" stroke="currentColor" strokeWidth="4" strokeLinejoin="round" />
      {/* card stack accent */}
      <g className="text-primary">
        <rect x="150" y="52" width="46" height="58" rx="8" stroke="currentColor" strokeWidth="4" transform="rotate(8 173 81)" />
        <path d="M160 70 h26M160 82 h26M160 94 h14" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeOpacity="0.6" transform="rotate(8 173 81)" />
      </g>
      {/* plus dot */}
      <g className="text-primary">
        <circle cx="84" cy="54" r="12" stroke="currentColor" strokeWidth="4" />
        <path d="M84 49 v10M79 54 h10" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
      </g>
    </Frame>
  );
}

/** Brand mark — pantry shelves with a jar, a bottle and a box (matches app icons). */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg" className={cn("size-6", className)} aria-hidden>
      <defs>
        <linearGradient id="kladovaya-mark-bg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#C0724C" />
          <stop offset="1" stopColor="#9C5231" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="112" fill="url(#kladovaya-mark-bg)" />
      <path d="M104 232 h304" stroke="#FFFFFF" strokeWidth="20" strokeLinecap="round" opacity="0.95" />
      <path d="M104 366 h304" stroke="#FFFFFF" strokeWidth="20" strokeLinecap="round" opacity="0.7" />
      <g stroke="#FFFFFF" strokeWidth="15" fill="none" strokeLinejoin="round" strokeLinecap="round">
        <rect x="128" y="158" width="62" height="74" rx="14" />
        <path d="M146 140 h26" />
        <path d="M140 190 h38" opacity="0.55" />
        <path d="M234 232 v-42 q0 -16 12 -22 v-18 h36 v18 q12 6 12 22 v42 Z" transform="translate(14 0)" />
        <g transform="rotate(-6 336 196)">
          <rect x="300" y="152" width="72" height="80" rx="10" />
          <path d="M300 182 h72" opacity="0.55" />
        </g>
        <rect x="140" y="292" width="54" height="74" rx="12" />
        <path d="M148 316 h38" opacity="0.5" />
        <circle cx="286" cy="326" r="34" />
        <path d="M286 292 q4 -14 18 -18" />
      </g>
      <path d="M368 108 c34 -6 54 -28 60 -60 c-34 6 -54 28 -60 60 Z" fill="#F9E7DC" />
      <path d="M374 102 c14 -18 30 -34 48 -44" stroke="#A6512F" strokeWidth="10" strokeLinecap="round" fill="none" />
    </svg>
  );
}

// Component sizing, spacing, and behavior values.
// Values in LAYOUT are also exposed as CSS variables (`--bms-<kebab-key>`) by
// src/lib/theme/css.ts, so Tailwind can use them, e.g. `w-(--bms-sidebar-width)`.

export const LAYOUT = {
  sidebarWidth: '264px', // Expanded desktop sidebar (src/components/shell/Sidebar.tsx)
  sidebarCollapsedWidth: '76px', // Icon-only desktop sidebar
  topBarHeight: '64px', // Top bar (src/components/shell/TopBar.tsx)
  mobileTabBarHeight: '68px', // Bottom tab bar on mobile (src/components/shell/MobileTabBar.tsx)
  contentMaxWidth: '1200px', // Max width of section content
} as const;

// id of the page's <main> element: the target of the "Skip to content" link.
export const MAIN_CONTENT_ID = 'main-content';

// Remembers whether the desktop sidebar is collapsed (read on the server to avoid a layout jump).
export const SIDEBAR_COOKIE_NAME = 'bms-sidebar-collapsed';
export const SIDEBAR_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

// The three-dot motif from the dot over the "i" in the Night Delay logo.
// Used as the loading / AI-thinking indicator (src/components/ui/ThreeDotLoader.tsx).
export const THREE_DOT_LOADER = {
  dotSizePx: 6,
  gapPx: 5,
  cycleMs: 1100, // One full pulse across all three dots
  staggerMs: 160, // Delay between each dot's pulse
} as const;

// Active-item marker in the sidebar: three small dots (same motif, static).
export const NAV_ACTIVE_DOTS = {
  dotSizePx: 4,
  gapPx: 3,
} as const;

// Icon sizes (px) for lucide-react icons.
export const ICON_SIZE = {
  nav: 20,
  menu: 16,
  button: 16,
  emptyState: 28,
  chip: 12, // Small icons inside chips (e.g. chat tool chips)
} as const;

// Chat panel (src/components/chat/).
export const CHAT_UI = {
  composerMaxRows: 8, // The message box grows up to this many lines, then scrolls
  composerLineHeightPx: 24,
  // Auto-scroll only while the reader is within this distance of the bottom.
  stickToBottomThresholdPx: 120,
  noteTextareaRows: 4, // Manager note form
} as const;

// Full-height pages (the Band Manager chat) fill the viewport under the top bar.
// Offsets match the <main> padding in src/components/shell/AppShell.tsx.
export const FULL_HEIGHT_PAGE_CLASSES =
  'h-[calc(100dvh-var(--bms-top-bar-height)-var(--bms-mobile-tab-bar-height)-env(safe-area-inset-bottom)-3rem)] ' +
  'lg:h-[calc(100dvh-var(--bms-top-bar-height)-5.5rem)]';

// Guide chat side panel (Direct Promotion now, Social later): docked on the right from lg up,
// a bottom sheet below. Remembers whether it was open (localStorage).
export const GUIDE_PANEL = {
  dockClasses:
    'sticky top-[calc(var(--bms-top-bar-height)+1.5rem)] h-[calc(100dvh-var(--bms-top-bar-height)-3.5rem)] w-96 shrink-0',
  sheetChatClasses: 'h-[65dvh]',
  dockMediaQuery: '(min-width: 64rem)', // Tailwind's lg breakpoint
  storageKey: 'bms-guide-open',
} as const;

// Locale for numbers, money, and dates shown in the app (Intl formatting).
export const DISPLAY_LOCALE = 'en-US';

// Numbers at or above this are shortened in chart axes and tiles ("12.3K").
export const COMPACT_NUMBER_FROM = 10_000;

// Validation limits for the onboarding "create band" form (src/server/bands/actions.ts).
export const BAND_FORM_LIMITS = {
  nameMaxLength: 80,
  locationMaxLength: 120,
  genresMax: 10,
  genreMaxLength: 40,
  slugMaxLength: 60,
} as const;

// Slug used when a band name has no URL-safe characters (e.g. only emoji).
export const BAND_SLUG_FALLBACK = 'band';

// Separator users type between genres in the onboarding form.
export const GENRE_INPUT_SEPARATOR = ',';

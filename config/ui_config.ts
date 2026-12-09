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
} as const;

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

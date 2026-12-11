// Visual design tokens. Inspired by the Night Delay logo: near-black + warm cream,
// with purple and green as the only accent colors.
//
// How these are used:
//   1. src/lib/theme/css.ts turns every key below into a CSS variable named `--bms-<kebab-key>`
//      (e.g. `surfaceRaised` -> `--bms-surface-raised`).
//   2. src/app/globals.css maps those variables onto Tailwind color names
//      (e.g. `bg-surface-raised`, `text-fg-muted`, `border-line`, `bg-purple`).
//   3. The root layout sets `data-theme` on <html> to pick the light or dark set.
// To add a color: add the key to BOTH `dark` and `light`, then add the matching
// `--color-*` line in globals.css (a unit test enforces this).

export const THEME_PREFERENCES = ['dark', 'light', 'system'] as const;
export type ThemePreference = (typeof THEME_PREFERENCES)[number];

// Theme used for first-time visitors before they pick one. Dark matches the Night Delay logo.
export const DEFAULT_THEME_PREFERENCE: ThemePreference = 'dark';

// Cookie that remembers the theme so the server renders the right one (no flash on load).
export const THEME_COOKIE_NAME = 'bms-theme';
export const THEME_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

export const THEME_COLORS = {
  dark: {
    canvas: '#0A0A0A', // Page background (logo background)
    surface: '#111111', // Sidebar, cards
    surfaceRaised: '#181818', // Menus, popovers, inputs
    surfaceHover: '#1F1F1F', // Hover fill for list items / ghost buttons
    line: '#2A2928', // Default hairline borders
    lineStrong: '#EFEBE1', // Emphasis outline (the logo's cream pill border)
    fg: '#EFEBE1', // Primary text (logo cream)
    fgMuted: '#A9A59C', // Secondary text
    fgSubtle: '#6F6C66', // Tertiary text, placeholders
    purple: '#9D72FF', // Primary accent: actions, AI, selection
    purpleHover: '#B393FF',
    purpleSoft: 'rgba(157, 114, 255, 0.14)', // Tinted backgrounds (active nav item)
    purpleGlow: 'rgba(157, 114, 255, 0.35)', // Glow on focused/primary elements in dark mode
    onPurple: '#0A0A0A', // Text on a purple fill
    green: '#4ADE80', // Secondary accent: success, positive metrics, revenue
    greenSoft: 'rgba(74, 222, 128, 0.14)',
    onGreen: '#0A0A0A',
    danger: '#FF6B6B',
    dangerSoft: 'rgba(255, 107, 107, 0.14)',
    overlay: 'rgba(0, 0, 0, 0.6)', // Behind modals / drawers
    // Chart series colors, in fixed order (slot 1 = first series). A categorical palette
    // checked for color-blind separation against the dark surface; see CHART_SERIES_KEYS.
    chart1: '#338CED', // blue
    chart2: '#E76624', // orange
    chart3: '#00A888', // aqua
    chart4: '#D28E05', // yellow
    chart5: '#E24D8B', // magenta
    chart6: '#0AAC23', // green
    chart7: '#9887EF', // violet
    chart8: '#EB6263', // red
  },
  light: {
    canvas: '#F4F1E9', // Warm cream page background (the logo inverted)
    surface: '#FAF8F3',
    surfaceRaised: '#FFFFFF',
    surfaceHover: '#ECE8DE',
    line: '#DCD7CB',
    lineStrong: '#0A0A0A',
    fg: '#0A0A0A',
    fgMuted: '#57534C',
    fgSubtle: '#8C887F',
    purple: '#7234E0',
    purpleHover: '#5E25C4',
    purpleSoft: 'rgba(114, 52, 224, 0.10)',
    purpleGlow: 'rgba(114, 52, 224, 0)', // No glow in light mode
    onPurple: '#FFFFFF',
    green: '#15803D',
    greenSoft: 'rgba(21, 128, 61, 0.10)',
    onGreen: '#FFFFFF',
    danger: '#C62828',
    dangerSoft: 'rgba(198, 40, 40, 0.08)',
    overlay: 'rgba(10, 10, 10, 0.35)',
    // Same hues as dark, stepped for the light surface. Some sit below 3:1 contrast here,
    // so every chart also shows its numbers in a table.
    chart1: '#257DE0',
    chart2: '#F47230',
    chart3: '#00B894',
    chart4: '#F2A600',
    chart5: '#EE7FAC',
    chart6: '#008A17',
    chart7: '#6A4CE2',
    chart8: '#EC4647',
  },
} as const;

// Chart series slots, in order. Series get colors by a fixed position (a platform's place in
// STAT_PLATFORMS, a compared track's slot), never by rank, so filtering doesn't repaint them.
export const CHART_SERIES_KEYS = [
  'chart1',
  'chart2',
  'chart3',
  'chart4',
  'chart5',
  'chart6',
  'chart7',
  'chart8',
] as const;

export type ThemeColorKey = keyof (typeof THEME_COLORS)['dark'];

// Shape tokens shared by both themes. Echo the logo's thin, rounded pill outline.
export const THEME_SHAPE = {
  radiusCard: '18px', // Outlined cards
  radiusControl: '12px', // Inputs, menus
  borderWidth: '1px', // Hairline borders
  borderWidthBrand: '1.5px', // Pill outlines (buttons, wordmark, active nav)
} as const;

// OS-level color scheme queries ("system" theme + browser chrome color).
export const THEME_MEDIA_QUERIES = {
  light: '(prefers-color-scheme: light)',
  dark: '(prefers-color-scheme: dark)',
} as const;

// Browser chrome color (mobile status bar / address bar) per theme.
export const THEME_BROWSER_COLOR = {
  dark: THEME_COLORS.dark.canvas,
  light: THEME_COLORS.light.canvas,
} as const;

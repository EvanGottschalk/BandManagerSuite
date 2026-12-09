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
  },
} as const;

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

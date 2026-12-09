import {
  THEME_COLORS,
  THEME_MEDIA_QUERIES,
  THEME_PREFERENCES,
  THEME_SHAPE,
  type ThemePreference,
} from '@config/theme';
import { LAYOUT } from '@config/ui_config';

export const CSS_VAR_PREFIX = '--bms-';

/** `surfaceRaised` -> `surface-raised` */
export function toKebabCase(key: string): string {
  return key.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
}

/** `surfaceRaised` -> `--bms-surface-raised` */
export function cssVarName(key: string): string {
  return `${CSS_VAR_PREFIX}${toKebabCase(key)}`;
}

function declarations(tokens: Record<string, string>): string {
  return Object.entries(tokens)
    .map(([key, value]) => `${cssVarName(key)}:${value};`)
    .join('');
}

/**
 * Builds the CSS that defines every design token as a CSS variable, for each theme.
 * Rendered once in the root layout's <head>. The active theme is chosen by the
 * `data-theme` attribute on <html> ("dark" | "light" | "system").
 */
export function buildThemeCss(): string {
  const shared = declarations({ ...THEME_SHAPE, ...LAYOUT });
  const dark = declarations(THEME_COLORS.dark);
  const light = declarations(THEME_COLORS.light);

  return [
    `:root{${shared}${dark}color-scheme:dark;}`,
    `[data-theme="light"]{${light}color-scheme:light;}`,
    `@media ${THEME_MEDIA_QUERIES.light}{[data-theme="system"]{${light}color-scheme:light;}}`,
  ].join('');
}

export function isThemePreference(value: unknown): value is ThemePreference {
  return typeof value === 'string' && (THEME_PREFERENCES as readonly string[]).includes(value);
}

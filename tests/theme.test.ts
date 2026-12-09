import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { THEME_COLORS, THEME_SHAPE } from '@config/theme';
import { LAYOUT } from '@config/ui_config';
import { buildThemeCss, cssVarName, isThemePreference, toKebabCase } from '@/lib/theme/css';

const globalsCss = readFileSync(new URL('../src/app/globals.css', import.meta.url), 'utf8');

describe('theme tokens', () => {
  it('light and dark define exactly the same color keys', () => {
    expect(Object.keys(THEME_COLORS.light).sort()).toEqual(Object.keys(THEME_COLORS.dark).sort());
  });

  it('every color token is mapped to a Tailwind color in globals.css', () => {
    for (const key of Object.keys(THEME_COLORS.dark)) {
      expect(globalsCss).toContain(`--color-${toKebabCase(key)}: var(${cssVarName(key)});`);
    }
  });
});

describe('buildThemeCss', () => {
  const css = buildThemeCss();

  it('emits every color, shape, and layout token', () => {
    for (const [key, value] of Object.entries({ ...THEME_COLORS.dark, ...THEME_SHAPE, ...LAYOUT })) {
      expect(css).toContain(`${cssVarName(key)}:${value};`);
    }
  });

  it('applies light colors for data-theme="light" and for "system" when the OS prefers light', () => {
    expect(css).toContain(`[data-theme="light"]{${cssVarName('canvas')}:${THEME_COLORS.light.canvas};`);
    expect(css).toMatch(/@media \(prefers-color-scheme: light\)\{\[data-theme="system"\]/);
  });
});

describe('helpers', () => {
  it('converts camelCase keys to CSS variable names', () => {
    expect(toKebabCase('surfaceRaised')).toBe('surface-raised');
    expect(cssVarName('onPurple')).toBe('--bms-on-purple');
  });

  it('validates theme preferences', () => {
    expect(isThemePreference('dark')).toBe(true);
    expect(isThemePreference('system')).toBe(true);
    expect(isThemePreference('sepia')).toBe(false);
    expect(isThemePreference(undefined)).toBe(false);
  });
});

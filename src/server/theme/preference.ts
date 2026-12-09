import { cookies } from 'next/headers';
import { DEFAULT_THEME_PREFERENCE, THEME_COOKIE_NAME, type ThemePreference } from '@config/theme';
import { isThemePreference } from '@/lib/theme/css';

/** The theme to render, from the theme cookie (falls back to the configured default). */
export async function getThemePreference(): Promise<ThemePreference> {
  const value = (await cookies()).get(THEME_COOKIE_NAME)?.value;
  return isThemePreference(value) ? value : DEFAULT_THEME_PREFERENCE;
}

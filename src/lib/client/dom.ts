// Browser-only helpers. Call from event handlers, never during render.
import type { ThemePreference } from '@config/theme';

export function setClientCookie(name: string, value: string, maxAgeSeconds: number): void {
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=${maxAgeSeconds}; samesite=lax`;
}

/** Switches the theme instantly. The server action persists it for the next render. */
export function applyThemeToDocument(preference: ThemePreference): void {
  document.documentElement.dataset.theme = preference;
}

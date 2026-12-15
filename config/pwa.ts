// Installable app (PWA): manifest, icons, service worker, offline page, and web push.
// Push keys live in .env (VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT); see .env.example.
import { DEFAULT_ROUTE } from './navigation';
import { SITE_DESCRIPTION, SITE_NAME, WORDMARK } from './site_metadata';
import { THEME_COLORS } from './theme';

export const PWA_MANIFEST = {
  name: SITE_NAME,
  shortName: WORDMARK.monogram,
  description: SITE_DESCRIPTION,
  startUrl: DEFAULT_ROUTE,
  scope: '/',
  display: 'standalone',
  orientation: 'any',
  backgroundColor: THEME_COLORS.dark.canvas,
  themeColor: THEME_COLORS.dark.canvas,
  categories: ['music', 'business', 'productivity'],
} as const;

// App icons are drawn at request time (src/app/pwa-icon/[size]/route.tsx), so no image files
// need to be kept in sync with the theme. `maskable` icons keep the mark inside the safe zone.
export const PWA_ICON_ROUTE = '/pwa-icon';
export const PWA_ICON_SIZES = [192, 512] as const;
export const PWA_MASKABLE_SUFFIX = '-maskable';
export const PWA_APPLE_ICON_SIZE = 180;
export const PWA_ICON_STYLE = {
  background: THEME_COLORS.dark.canvas,
  outline: THEME_COLORS.dark.fg,
  text: THEME_COLORS.dark.fg,
  dots: THEME_COLORS.dark.purple,
  // Fractions of the icon size.
  outlineInset: 0.14, // Plain icons
  maskableInset: 0.22, // Maskable icons (platforms crop to a circle or squircle)
  outlineWidth: 0.025,
  radius: 0.12,
  fontSize: 0.2,
  dotSize: 0.04,
  dotGap: 0.03,
} as const;

// Service worker, served from a route so its settings come from this file (src/app/sw.js/route.ts).
export const SERVICE_WORKER_ROUTE = '/sw.js';
// Bump to drop every cached file when the caching rules change.
export const SERVICE_WORKER_CACHE = 'bms-v1';
export const OFFLINE_ROUTE = '/offline';
// Fetched into the cache when the worker installs.
export const SERVICE_WORKER_PRECACHE = [OFFLINE_ROUTE] as const;
// Files under these paths never change once built, so they're served from the cache first.
export const SERVICE_WORKER_STATIC_PREFIXES = ['/_next/static/', PWA_ICON_ROUTE] as const;
// Never cached or intercepted (auth, AI streams, uploads, background jobs).
export const SERVICE_WORKER_BYPASS_PREFIXES = ['/api/'] as const;
// The worker is only registered in production builds: in development it would serve stale pages.
export const SERVICE_WORKER_IN_DEVELOPMENT = false;

// Web push: what a notification shows when the payload leaves something out.
export const PUSH_DEFAULTS = {
  icon: `${PWA_ICON_ROUTE}/192`,
  badge: `${PWA_ICON_ROUTE}/192`,
  url: DEFAULT_ROUTE,
} as const;

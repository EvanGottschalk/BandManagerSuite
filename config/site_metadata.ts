// Site-wide metadata used by the Next.js `metadata` / `viewport` exports in src/app/layout.tsx.

// Production URL. Used as the base for resolving relative Open Graph image paths.
// TODO: set to the real production domain once deployed on Vercel.
export const SITE_URL = 'http://localhost:18000';

export const SITE_NAME = 'BandManagerSuite';
export const SITE_TITLE = 'BandManagerSuite: Professional management for your band';
export const SITE_TITLE_TEMPLATE = `%s | ${SITE_NAME}`;
export const SITE_DESCRIPTION =
  'Manage your band like a pro: promotion, outreach, gigs, music stats, and finances, with an AI band manager that knows your band.';
export const SITE_LOCALE = 'en_US';
export const SITE_HTML_LANG = 'en';

// Wordmark shown in the sidebar and on auth pages. `secondary` is rendered in the purple accent.
export const WORDMARK = {
  primary: 'BandManager',
  secondary: 'Suite',
  monogram: 'BMS', // Shown when the sidebar is collapsed
} as const;

// "Made by Night Delay" credit (sidebar footer + sign-in page).
// Link target lives in config/external_links.ts (NIGHT_DELAY_URL).
export const MADE_BY_CREDIT = {
  prefix: 'Made by',
  name: 'Night Delay',
} as const;

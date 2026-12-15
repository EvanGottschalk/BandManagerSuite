import { cookies } from 'next/headers';
import { SOCIAL_PAGES_COOKIE, SOCIAL_PAGES_COOKIE_MAX_AGE_SECONDS, SOCIAL_ROUTE_PREFIX } from '@config/social';
import { openJson, sealJson } from '@/server/crypto/tokens';

// Facebook sign-in can return several Pages. Until the band picks one, the choices (ids, names,
// Page tokens) wait in a short-lived encrypted cookie, never in the database or the browser's view.

export type PendingPages = {
  bandId: string;
  userId: string;
  exp: number;
  pages: { id: string; name: string; token: string }[];
};

export const pagesCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: SOCIAL_ROUTE_PREFIX,
  maxAge: SOCIAL_PAGES_COOKIE_MAX_AGE_SECONDS,
};

export function sealPendingPages(value: Omit<PendingPages, 'exp'>, now: Date = new Date()): string {
  return sealJson({ ...value, exp: now.getTime() + SOCIAL_PAGES_COOKIE_MAX_AGE_SECONDS * 1000 } satisfies PendingPages);
}

/** The Pages waiting for this band and user, or null. */
export async function readPendingPages(bandId: string, userId: string, now: Date = new Date()): Promise<PendingPages | null> {
  const value = openJson<PendingPages>((await cookies()).get(SOCIAL_PAGES_COOKIE)?.value);
  if (!value || value.bandId !== bandId || value.userId !== userId || value.exp < now.getTime()) return null;
  return value;
}

export async function clearPendingPages(): Promise<void> {
  (await cookies()).set(SOCIAL_PAGES_COOKIE, '', { ...pagesCookieOptions, maxAge: 0 });
}

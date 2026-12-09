'use server';

import { cookies } from 'next/headers';
import { THEME_COOKIE_MAX_AGE_SECONDS, THEME_COOKIE_NAME } from '@config/theme';
import { isThemePreference } from '@/lib/theme/css';
import { getCurrentUser } from '@/server/auth/session';
import { prisma } from '@/server/db/client';

/**
 * Saves the theme in a cookie (so the server renders it without a flash) and,
 * when signed in, on the user record (so it can follow them to other devices later).
 */
export async function setThemePreferenceAction(preference: string) {
  if (!isThemePreference(preference)) return;

  (await cookies()).set(THEME_COOKIE_NAME, preference, {
    path: '/',
    maxAge: THEME_COOKIE_MAX_AGE_SECONDS,
    sameSite: 'lax',
  });

  const user = await getCurrentUser();
  if (user && user.themePreference !== preference) {
    await prisma.user.update({ where: { id: user.id }, data: { themePreference: preference } });
  }
}

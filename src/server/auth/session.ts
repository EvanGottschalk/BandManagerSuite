import { redirect } from 'next/navigation';
import { cache } from 'react';
import { AUTH_ROUTES } from '@config/auth';
import { auth } from '@/auth';
import { prisma } from '@/server/db/client';

/**
 * The signed-in user, loaded from the database (not just the session token), or null.
 * Cached per request. Returns null if the token refers to a user that no longer exists.
 */
export const getCurrentUser = cache(async () => {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return null;
  return prisma.user.findUnique({ where: { id: userId } });
});

/** The signed-in user, or a redirect to the sign-in page. */
export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect(AUTH_ROUTES.signIn);
  return user;
}

/**
 * Everything band-scoped pages need: the user, all their bands, and the active band.
 * Redirects to sign-in (no user) or onboarding (no bands). If the stored active band
 * is missing or no longer accessible, falls back to the user's first band and saves that.
 */
export const getBandContext = cache(async () => {
  const user = await requireUser();
  const memberships = await prisma.membership.findMany({
    where: { userId: user.id },
    include: { band: true },
    orderBy: { createdAt: 'asc' },
  });

  const first = memberships[0];
  if (!first) redirect(AUTH_ROUTES.onboarding);

  const active = memberships.find((m) => m.bandId === user.activeBandId) ?? first;
  if (active.bandId !== user.activeBandId) {
    await prisma.user.update({ where: { id: user.id }, data: { activeBandId: active.bandId } });
  }

  return {
    user,
    memberships,
    activeMembership: active,
    band: active.band,
  };
});

import type { Membership, MembershipRole, User } from '@/generated/prisma/client';
import { BandAccessError, requireBandAccess } from '@/server/auth/access';
import { requireUser } from '@/server/auth/session';

/**
 * For server actions: the signed-in user and their membership if they have at least
 * `minRole` on the band, else null (so the action can return a friendly error).
 * Redirects to sign-in when there is no session.
 */
export async function authorizeBand(
  bandId: string,
  minRole: MembershipRole,
): Promise<{ user: User; membership: Membership } | null> {
  const user = await requireUser();
  try {
    const membership = await requireBandAccess(user.id, bandId, minRole);
    return { user, membership };
  } catch (error) {
    if (error instanceof BandAccessError) return null;
    throw error;
  }
}

import type { Membership, MembershipRole } from '@/generated/prisma/client';
import { prisma } from '@/server/db/client';

// Higher rank = more permissions. A check for 'member' also allows 'owner'.
const ROLE_RANK: Record<MembershipRole, number> = {
  viewer: 0,
  member: 1,
  owner: 2,
};

export function roleAtLeast(role: MembershipRole, minRole: MembershipRole): boolean {
  return ROLE_RANK[role] >= ROLE_RANK[minRole];
}

export class BandAccessError extends Error {
  constructor() {
    super('No access to this band');
    this.name = 'BandAccessError';
  }
}

/**
 * Every band-scoped read or write goes through this guard.
 * Throws BandAccessError when the user is not a member, or their role is below `minRole`.
 */
export async function requireBandAccess(
  userId: string,
  bandId: string,
  minRole: MembershipRole = 'viewer',
): Promise<Membership> {
  const membership = await prisma.membership.findUnique({
    where: { userId_bandId: { userId, bandId } },
  });
  if (!membership || !roleAtLeast(membership.role, minRole)) throw new BandAccessError();
  return membership;
}

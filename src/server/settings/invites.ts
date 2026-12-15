import { createHash, randomBytes } from 'node:crypto';
import { INVITE_COPY } from '@config/copy';
import { INVITE_LIMITS, INVITE_ROUTE_PREFIX } from '@config/settings';
import type { MembershipRole } from '@/generated/prisma/enums';
import { inviteState, type InviteState } from '@/lib/settings';
import { prisma } from '@/server/db/client';
import { isAppEmailConfigured, sendAppEmail } from '@/server/notify/email';
import { notifyMemberJoined } from '@/server/notify/events';
import { appUrl } from '@/server/social/oauth';

// Band invites: a random token in a link; only its SHA-256 hash is stored.

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
export const inviteLink = (token: string) => `${appUrl()}${INVITE_ROUTE_PREFIX}/${token}`;

export type CreatedInvite = { link: string; emailed: boolean };

export async function createInvite(opts: {
  bandId: string;
  bandName: string;
  inviterName: string;
  createdById: string;
  email: string | null;
  role: MembershipRole;
  now?: Date;
}): Promise<CreatedInvite | 'tooMany'> {
  const now = opts.now ?? new Date();
  const open = await prisma.bandInvite.count({
    where: { bandId: opts.bandId, acceptedAt: null, revokedAt: null, expiresAt: { gt: now } },
  });
  if (open >= INVITE_LIMITS.maxPending) return 'tooMany';

  const token = randomBytes(INVITE_LIMITS.tokenBytes).toString('base64url');
  const invite = await prisma.bandInvite.create({
    data: {
      bandId: opts.bandId,
      email: opts.email,
      role: opts.role,
      tokenHash: hashToken(token),
      createdById: opts.createdById,
      expiresAt: new Date(now.getTime() + INVITE_LIMITS.expiresDays * 24 * 60 * 60 * 1000),
    },
  });
  const link = inviteLink(token);
  let emailed = false;
  if (opts.email && isAppEmailConfigured()) {
    emailed = await sendAppEmail({
      to: opts.email,
      subject: INVITE_COPY.emailSubject(opts.bandName),
      text: INVITE_COPY.emailBody(opts.inviterName, opts.bandName, link, INVITE_LIMITS.expiresDays),
      idempotencyKey: `invite-${invite.id}`,
    });
  }
  return { link, emailed };
}

export type InviteView = {
  id: string;
  bandId: string;
  bandName: string;
  role: MembershipRole;
  email: string | null;
  inviterName: string | null;
  expiresAt: Date;
  state: InviteState;
};

/** The invite behind a link, or null when the token matches nothing. */
export async function readInvite(token: string, now: Date = new Date()): Promise<InviteView | null> {
  if (!token || token.length > INVITE_LIMITS.tokenBytes * 2) return null;
  const invite = await prisma.bandInvite.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { band: { select: { name: true } }, createdBy: { select: { name: true, email: true } } },
  });
  if (!invite) return null;
  return {
    id: invite.id,
    bandId: invite.bandId,
    bandName: invite.band.name,
    role: invite.role,
    email: invite.email,
    inviterName: invite.createdBy?.name || invite.createdBy?.email || null,
    expiresAt: invite.expiresAt,
    state: inviteState(invite, now),
  };
}

export type AcceptResult = { ok: true; bandId: string } | { ok: false; state: InviteState | 'missing' };

/**
 * Joins the band. Someone already in the band keeps their current role (an invite never demotes
 * anyone, and their invite stays open). The invite is claimed in the same transaction, so a link
 * works once even if clicked twice.
 */
export async function acceptInvite(token: string, user: { id: string; name: string | null; email: string | null }, now: Date = new Date()): Promise<AcceptResult> {
  const invite = await readInvite(token, now);
  if (!invite) return { ok: false, state: 'missing' };

  const existing = await prisma.membership.findUnique({ where: { userId_bandId: { userId: user.id, bandId: invite.bandId } } });
  if (existing) {
    await prisma.user.update({ where: { id: user.id }, data: { activeBandId: invite.bandId } });
    return { ok: true, bandId: invite.bandId };
  }
  if (invite.state !== 'valid') return { ok: false, state: invite.state };

  const membership = await prisma.$transaction(async (tx) => {
    const claimed = await tx.bandInvite.updateMany({
      where: { id: invite.id, acceptedAt: null, revokedAt: null, expiresAt: { gt: now } },
      data: { acceptedAt: now, acceptedById: user.id },
    });
    if (claimed.count === 0) return null;
    const created = await tx.membership.create({ data: { userId: user.id, bandId: invite.bandId, role: invite.role } });
    await tx.user.update({ where: { id: user.id }, data: { activeBandId: invite.bandId } });
    return created;
  });
  if (!membership) return { ok: false, state: 'used' };

  await notifyMemberJoined(invite.bandId, membership.id, user.id, user.name || user.email || INVITE_COPY.someone);
  return { ok: true, bandId: invite.bandId };
}

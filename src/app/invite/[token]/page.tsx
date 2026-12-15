import type { Metadata } from 'next';
import Link from 'next/link';
import { AUTH_ROUTES } from '@config/auth';
import { INVITE_COPY, SETTINGS_ERROR_COPY } from '@config/copy';
import { DEFAULT_ROUTE } from '@config/navigation';
import { INVITE_ROUTE_PREFIX, MEMBERSHIP_ROLES, SIGN_IN_NEXT_PARAM } from '@config/settings';
import { CenteredFrame } from '@/components/brand/CenteredFrame';
import { JoinBandButton } from '@/components/settings/JoinBandButton';
import { buttonClasses } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { getCurrentUser } from '@/server/auth/session';
import { prisma } from '@/server/db/client';
import { readInvite } from '@/server/settings/invites';

export const metadata: Metadata = { title: INVITE_COPY.title, robots: { index: false } };

/** An invite link: shows the band and role, then "Sign in to join" or "Join". */
export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [invite, user] = await Promise.all([readInvite(token), getCurrentUser()]);
  const member =
    invite && user
      ? await prisma.membership.findUnique({ where: { userId_bandId: { userId: user.id, bandId: invite.bandId } }, select: { id: true } })
      : null;

  if (!invite || (invite.state !== 'valid' && !member)) {
    const reason = !invite || invite.state === 'valid' ? 'missing' : invite.state;
    return (
      <CenteredFrame>
        <Card className="flex flex-col gap-4">
          <h1 className="text-2xl font-semibold tracking-tight italic">{INVITE_COPY.invalidTitle}</h1>
          <p className="text-fg-muted">{SETTINGS_ERROR_COPY.invite[reason]}</p>
          <Link href={user ? DEFAULT_ROUTE : AUTH_ROUTES.signIn} className={buttonClasses('secondary', 'md', 'self-start')}>
            {INVITE_COPY.home}
          </Link>
        </Card>
      </CenteredFrame>
    );
  }

  const role = MEMBERSHIP_ROLES.find((r) => r.id === invite.role)!;
  const signInHref = `${AUTH_ROUTES.signIn}?${new URLSearchParams({ [SIGN_IN_NEXT_PARAM]: `${INVITE_ROUTE_PREFIX}/${token}` })}`;

  return (
    <CenteredFrame>
      <Card className="flex flex-col gap-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight italic">{INVITE_COPY.title}</h1>
          <p className="mt-2 text-fg-muted">{INVITE_COPY.body(invite.inviterName, invite.bandName, role.label.toLowerCase())}</p>
          <p className="mt-1 text-sm text-fg-subtle">{role.hint}</p>
          {invite.email && <p className="mt-1 text-sm text-fg-subtle">{INVITE_COPY.sentTo(invite.email)}</p>}
        </div>
        {!user ? (
          <Link href={signInHref} className={buttonClasses('primary', 'lg', 'w-full')}>
            {INVITE_COPY.signInToJoin}
          </Link>
        ) : member ? (
          <>
            <p className="text-sm">{INVITE_COPY.alreadyMember(invite.bandName)}</p>
            <JoinBandButton token={token} label={INVITE_COPY.open} />
          </>
        ) : (
          <JoinBandButton token={token} label={INVITE_COPY.join(invite.bandName)} />
        )}
      </Card>
    </CenteredFrame>
  );
}

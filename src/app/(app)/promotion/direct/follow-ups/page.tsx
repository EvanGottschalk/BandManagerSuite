import { FollowUpsView } from '@/components/outreach/FollowUpsView';
import { todayString } from '@/lib/gigs/gigs';
import { roleAtLeast } from '@/server/auth/access';
import { getBandContext } from '@/server/auth/session';
import { listFollowUps } from '@/server/outreach/queries';
import { outreachSendSetup } from '@/server/outreach/setup';

/** Direct Promotion → Follow-ups. */
export default async function FollowUpsPage() {
  const { band, activeMembership } = await getBandContext();
  const readOnly = !roleAtLeast(activeMembership.role, 'member');
  const today = todayString();
  const [lists, setup] = await Promise.all([listFollowUps(band.id, today), outreachSendSetup(band.id)]);
  return (
    <FollowUpsView
      key={band.id}
      bandId={band.id}
      readOnly={readOnly}
      today={today}
      due={lists.due}
      scheduled={lists.scheduled}
      failed={lists.failed}
      emailOn={setup.emailOn}
      replyToSet={setup.replyToSet}
    />
  );
}

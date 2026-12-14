import { notFound } from 'next/navigation';
import { CAMPAIGN_PARAMS, CAMPAIGN_VIEWS } from '@config/outreach';
import { CampaignView } from '@/components/outreach/CampaignView';
import { todayString } from '@/lib/gigs/gigs';
import { roleAtLeast } from '@/server/auth/access';
import { getBandContext } from '@/server/auth/session';
import { campaignLinkOptions, getCampaign } from '@/server/outreach/queries';
import { outreachSendSetup } from '@/server/outreach/setup';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** Direct Promotion → one campaign (board or draft review; `?thread=` opens a conversation). */
export default async function CampaignPage({
  params,
  searchParams,
}: {
  params: Promise<{ campaignId: string }>;
  searchParams: SearchParams;
}) {
  const [{ campaignId }, query] = await Promise.all([params, searchParams]);
  const { band, activeMembership } = await getBandContext();
  const readOnly = !roleAtLeast(activeMembership.role, 'member');
  const today = todayString();
  const campaign = await getCampaign(band.id, campaignId, today);
  if (!campaign) notFound();

  const [links, setup] = await Promise.all([
    readOnly ? Promise.resolve({ releases: [], gigs: [] }) : campaignLinkOptions(band.id, campaign.gigId),
    outreachSendSetup(band.id),
  ]);
  const view = CAMPAIGN_VIEWS.find((v) => v === one(query[CAMPAIGN_PARAMS.view])) ?? CAMPAIGN_VIEWS[0];

  return (
    <CampaignView
      key={campaign.id}
      bandId={band.id}
      readOnly={readOnly}
      campaign={campaign}
      view={view}
      openThread={one(query[CAMPAIGN_PARAMS.thread]) ?? null}
      today={today}
      links={links}
      emailOn={setup.emailOn}
      replyToSet={setup.replyToSet}
    />
  );
}

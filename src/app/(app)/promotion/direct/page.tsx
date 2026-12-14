import { CAMPAIGNS_PARAMS, NEW_CAMPAIGN_SEPARATOR } from '@config/outreach';
import type { CampaignDialogTarget } from '@/components/outreach/CampaignDialog';
import { CampaignsView } from '@/components/outreach/CampaignsView';
import { todayString } from '@/lib/gigs/gigs';
import { roleAtLeast } from '@/server/auth/access';
import { getBandContext } from '@/server/auth/session';
import { prisma } from '@/server/db/client';
import { campaignLinkOptions, countArchivedCampaigns, listCampaigns } from '@/server/outreach/queries';
import { outreachSendSetup } from '@/server/outreach/setup';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** "release:<id>" or "gig:<id>" (from a release or gig page) → a pre-filled new campaign. */
function newCampaignTarget(value: string | undefined): CampaignDialogTarget {
  if (value === undefined) return null;
  const [kind, id] = value.split(NEW_CAMPAIGN_SEPARATOR);
  if (kind === 'release' && id) return { campaign: null, goal: 'release', releaseId: id };
  if (kind === 'gig' && id) return { campaign: null, goal: 'gig', gigId: id };
  return { campaign: null };
}

/** Direct Promotion → Campaigns. */
export default async function CampaignsPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const { band, activeMembership } = await getBandContext();
  const readOnly = !roleAtLeast(activeMembership.role, 'member');
  const archived = one(params[CAMPAIGNS_PARAMS.archived]) === '1';
  const newCampaign = newCampaignTarget(one(params[CAMPAIGNS_PARAMS.new]));
  const gigId = newCampaign && newCampaign.campaign === null ? (newCampaign.gigId ?? null) : null;

  const [campaigns, archivedCount, contactsCount, links, setup] = await Promise.all([
    listCampaigns(band.id, { archived, today: todayString() }),
    countArchivedCampaigns(band.id),
    prisma.contact.count({ where: { bandId: band.id } }),
    readOnly ? Promise.resolve({ releases: [], gigs: [] }) : campaignLinkOptions(band.id, gigId),
    outreachSendSetup(band.id),
  ]);

  return (
    <CampaignsView
      key={`${band.id}-${one(params[CAMPAIGNS_PARAMS.new]) ?? ''}`}
      bandId={band.id}
      readOnly={readOnly}
      campaigns={campaigns}
      archived={archived}
      archivedCount={archivedCount}
      contactsCount={contactsCount}
      links={links}
      newCampaign={newCampaign}
      emailOn={setup.emailOn}
      replyToSet={setup.replyToSet}
    />
  );
}

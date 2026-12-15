import { SOCIAL_CREATE_PARAMS, SOCIAL_GOALS } from '@config/social';
import { CreateView } from '@/components/social/CreateView';
import { roleAtLeast } from '@/server/auth/access';
import { getBandContext } from '@/server/auth/session';
import { prisma } from '@/server/db/client';
import { connectedPlatforms } from '@/server/social/connections';
import { linkOptions } from '@/server/social/queries';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** Social Media Promotion → Create (batch generator; ?goal=&release=&gig= pre-fills it). */
export default async function SocialCreatePage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const { band, activeMembership } = await getBandContext();
  const readOnly = !roleAtLeast(activeMembership.role, 'member');
  const [links, connected, mediaCount] = await Promise.all([
    linkOptions(band.id),
    connectedPlatforms(band.id),
    prisma.mediaAsset.count({ where: { bandId: band.id, status: 'ready', kind: { in: ['photo', 'logo', 'video'] } } }),
  ]);
  const goal = SOCIAL_GOALS.find((g) => g.id === one(params[SOCIAL_CREATE_PARAMS.goal]))?.id ?? null;
  const releaseId = one(params[SOCIAL_CREATE_PARAMS.release]) ?? null;
  const gigId = one(params[SOCIAL_CREATE_PARAMS.gig]) ?? null;

  return (
    <CreateView
      key={`${goal}-${releaseId}-${gigId}`}
      bandId={band.id}
      readOnly={readOnly}
      links={links}
      connected={connected}
      mediaCount={mediaCount}
      initial={{
        goal,
        releaseId: releaseId && links.releases.some((r) => r.id === releaseId) ? releaseId : null,
        gigId: gigId && links.gigs.some((g) => g.id === gigId) ? gigId : null,
      }}
      now={new Date().toISOString()}
    />
  );
}

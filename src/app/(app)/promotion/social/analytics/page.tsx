import { SOCIAL_ANALYTICS, SOCIAL_ANALYTICS_PARAMS } from '@config/social';
import { AnalyticsView } from '@/components/social/AnalyticsView';
import { roleAtLeast } from '@/server/auth/access';
import { getBandContext } from '@/server/auth/session';
import { analyticsData } from '@/server/social/queries';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** Social Media Promotion → Analytics. */
export default async function SocialAnalyticsPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const { band, activeMembership } = await getBandContext();
  const readOnly = !roleAtLeast(activeMembership.role, 'member');
  const asked = Number(one(params[SOCIAL_ANALYTICS_PARAMS.range]));
  const range = (SOCIAL_ANALYTICS.ranges as readonly number[]).includes(asked) ? asked : SOCIAL_ANALYTICS.defaultRange;
  const now = new Date();
  const data = await analyticsData(band.id, range, now);

  return (
    <AnalyticsView
      bandId={band.id}
      readOnly={readOnly}
      range={range}
      followers={data.followers}
      points={data.points}
      top={data.top}
      scheduled={data.scheduled}
      now={now.toISOString()}
    />
  );
}

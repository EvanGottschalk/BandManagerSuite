'use client';

import { ChartLine } from 'lucide-react';
import Link from 'next/link';
import { SOCIAL_ANALYTICS_COPY } from '@config/copy';
import {
  SOCIAL_ANALYTICS,
  SOCIAL_ANALYTICS_PARAMS,
  SOCIAL_FORMATS,
  SOCIAL_PLATFORMS,
  SOCIAL_POST_ROUTE_PREFIX,
  SOCIAL_TIME_BLOCKS,
} from '@config/social';
import { ChartTable, Legend, MonthlyLines, RankedBars, StackedMonthlyBars, type Series } from '@/components/music/charts/Charts';
import { EmptyState } from '@/components/ui/EmptyState';
import { ChartCard, StatTile } from '@/components/ui/StatTile';
import { cn } from '@/lib/cn';
import { useHydrated } from '@/lib/client/useHydrated';
import { useQueryParams } from '@/lib/client/useQueryParams';
import { formatWeekdayIndex } from '@/lib/format';
import {
  averageBy,
  bestTimes,
  engagementByMonth,
  followerSummary,
  followersByMonth,
  projectFollowers,
  type Average,
  type FollowerPoint,
  type PostPoint,
} from '@/lib/social/analytics';
import { goalLabel, platformInfo } from '@/lib/social/posts';
import { shiftDay } from '@/lib/social/schedule';
import type { TopPost } from '@/server/social/queries';
import { FollowersDialog } from './FollowersDialog';
import { PlatformBadge } from './PlatformBadge';

type Props = {
  bandId: string;
  readOnly: boolean;
  range: number;
  followers: FollowerPoint[];
  points: PostPoint[];
  top: TopPost[];
  scheduled: number;
  now: string;
};

const COUNT = { kind: 'count' } as const;

/** The last `count` months up to the one containing `day`, oldest first. */
function monthsUpTo(day: string, count: number): string[] {
  const [y, m] = day.split('-').map(Number) as [number, number];
  return Array.from({ length: count }, (_, i) => new Date(Date.UTC(y, m - 1 - (count - 1 - i), 1)).toISOString().slice(0, 7));
}

/** Social → Analytics: followers, engagement, top posts, best times, and what works. */
export function AnalyticsView({ bandId, readOnly, range, followers, points, top, scheduled, now }: Props) {
  const hydrated = useHydrated();
  const { setParams, pending } = useQueryParams();
  const today = now.slice(0, 10);
  const since = shiftDay(today, -range);
  const summary = followerSummary(followers, since);
  const measured = points.filter((p) => p.measured);
  const avg = measured.length ? Math.round(measured.reduce((s, p) => s + p.engagement, 0) / measured.length) : null;
  const totalFollowers = summary.reduce((s, f) => s + f.latest, 0);
  const changes = summary.filter((f) => f.change !== null);
  const totalChange = changes.length ? changes.reduce((s, f) => s + f.change!, 0) : null;

  const followerPlatforms = SOCIAL_PLATFORMS.filter((p) => followers.some((f) => f.platform === p.id));
  const followerSeries: Series[] = followerPlatforms.map((p) => ({ key: p.id, label: p.label, slot: p.chartSlot }));
  const followerMonths = monthsUpTo(today, SOCIAL_ANALYTICS.followerMonths);
  const followerRows = followersByMonth(followers, followerMonths, followerPlatforms.map((p) => p.id));
  const projections = followerPlatforms.map((p) => ({
    platform: p,
    projection: projectFollowers(
      followers.filter((f) => f.platform === p.id),
      SOCIAL_ANALYTICS.projectionWindowDays,
      SOCIAL_ANALYTICS.projectionDays,
      SOCIAL_ANALYTICS.projectionMinSpanDays,
    ),
  }));

  const engagementPlatforms = SOCIAL_PLATFORMS.filter((p) => measured.some((m) => m.platform === p.id));
  const engagementSeries: Series[] = engagementPlatforms.map((p) => ({ key: p.id, label: p.label, slot: p.chartSlot }));
  const engagementMonths = monthsUpTo(today, Math.max(1, Math.ceil(range / 31)));
  const engagementRows = engagementByMonth(measured, engagementMonths);

  const timing = hydrated
    ? bestTimes(points, (iso) => {
        const d = new Date(iso);
        return { weekday: d.getDay(), hour: d.getHours() };
      })
    : null;

  const empty = followers.length === 0 && points.length === 0;

  return (
    <div className="flex flex-col gap-6" aria-busy={pending || undefined}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label={SOCIAL_ANALYTICS_COPY.range} className="flex rounded-full border border-line p-0.5">
          {SOCIAL_ANALYTICS.ranges.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={r === range}
              onClick={() => setParams({ [SOCIAL_ANALYTICS_PARAMS.range]: String(r) })}
              className={cn(
                'h-7 cursor-pointer rounded-full px-3 text-sm focus-visible:outline-2 focus-visible:outline-purple',
                r === range ? 'bg-purple-soft text-fg' : 'text-fg-muted hover:text-fg',
              )}
            >
              {SOCIAL_ANALYTICS_COPY.rangeLabel(r)}
            </button>
          ))}
        </div>
        {!readOnly && <FollowersDialog bandId={bandId} now={now} />}
      </div>

      {empty ? (
        <EmptyState icon={ChartLine} title={SOCIAL_ANALYTICS_COPY.empty}>
          {SOCIAL_ANALYTICS_COPY.emptyBody}
        </EmptyState>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatTile
              label={SOCIAL_ANALYTICS_COPY.followers}
              value={totalFollowers.toLocaleString()}
              detail={SOCIAL_ANALYTICS_COPY.followersDetail(totalChange)}
            />
            <StatTile label={SOCIAL_ANALYTICS_COPY.postsPublished} value={points.length.toLocaleString()} />
            <StatTile
              label={SOCIAL_ANALYTICS_COPY.avgEngagement}
              value={avg === null ? '–' : avg.toLocaleString()}
              detail={SOCIAL_ANALYTICS_COPY.avgEngagementDetail}
            />
            <StatTile label={SOCIAL_ANALYTICS_COPY.scheduled} value={scheduled.toLocaleString()} detail={SOCIAL_ANALYTICS_COPY.scheduledDetail} />
          </div>

          {followerSeries.length > 0 && (
            <ChartCard title={SOCIAL_ANALYTICS_COPY.followerChart}>
              <p className="-mt-2 text-xs text-fg-muted">{SOCIAL_ANALYTICS_COPY.followerChartHint}</p>
              {followerSeries.length > 1 && <Legend series={followerSeries} />}
              <MonthlyLines data={followerRows} series={followerSeries} format={COUNT} />
              <ChartTable data={followerRows} series={followerSeries} format={COUNT} />
              <div className="flex flex-col gap-1.5 border-t border-line pt-3">
                <h3 className="text-sm font-medium">{SOCIAL_ANALYTICS_COPY.projection}</h3>
                {projections.some((p) => p.projection) ? (
                  <ul className="flex flex-col gap-1 text-sm">
                    {projections.map(
                      ({ platform, projection }) =>
                        projection && (
                          <li key={platform.id}>
                            {SOCIAL_ANALYTICS_COPY.projectionLine(platform.label, projection.projected, projection.date, projection.perWeek)}
                          </li>
                        ),
                    )}
                  </ul>
                ) : (
                  <p className="text-sm text-fg-muted">{SOCIAL_ANALYTICS_COPY.projectionNone}</p>
                )}
                <p className="text-xs text-fg-subtle">{SOCIAL_ANALYTICS_COPY.projectionNote}</p>
              </div>
            </ChartCard>
          )}

          {engagementSeries.length > 0 && (
            <ChartCard title={SOCIAL_ANALYTICS_COPY.engagementChart}>
              {engagementSeries.length > 1 && <Legend series={engagementSeries} />}
              <StackedMonthlyBars data={engagementRows} series={engagementSeries} format={COUNT} />
              <ChartTable data={engagementRows} series={engagementSeries} format={COUNT} />
            </ChartCard>
          )}

          <ChartCard title={SOCIAL_ANALYTICS_COPY.topPosts}>
            {top.length === 0 ? (
              <p className="text-sm text-fg-muted">{SOCIAL_ANALYTICS_COPY.topPostsEmpty}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-xs text-fg-subtle">
                    <tr className="border-b border-line">
                      <th scope="col" className="py-2 pr-4 font-medium">{SOCIAL_ANALYTICS_COPY.columns.post}</th>
                      <th scope="col" className="py-2 pr-4 font-medium">{SOCIAL_ANALYTICS_COPY.columns.platform}</th>
                      <th scope="col" className="py-2 pr-4 font-medium">{SOCIAL_ANALYTICS_COPY.columns.date}</th>
                      <th scope="col" className="py-2 pr-4 text-right font-medium">{SOCIAL_ANALYTICS_COPY.columns.views}</th>
                      <th scope="col" className="py-2 text-right font-medium">{SOCIAL_ANALYTICS_COPY.columns.engagement}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {top.map((p) => (
                      <tr key={p.id} className="border-b border-line last:border-0">
                        <td className="max-w-xs py-2 pr-4">
                          <Link href={`${SOCIAL_POST_ROUTE_PREFIX}/${p.id}`} className="block truncate hover:underline">
                            {p.label || platformInfo(p.platform).label}
                          </Link>
                        </td>
                        <td className="py-2 pr-4">
                          <PlatformBadge platform={p.platform} />
                        </td>
                        <td className="py-2 pr-4 whitespace-nowrap text-fg-muted">{p.postedAt.slice(0, 10)}</td>
                        <td className="py-2 pr-4 text-right tabular-nums">{p.views === null ? '–' : p.views.toLocaleString()}</td>
                        <td className="py-2 text-right tabular-nums">{p.engagement.toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </ChartCard>

          <div className="grid gap-6 lg:grid-cols-2">
            <ChartCard title={SOCIAL_ANALYTICS_COPY.bestTimes}>
              <p className="-mt-2 text-xs text-fg-muted">{SOCIAL_ANALYTICS_COPY.bestTimesHint}</p>
              {!timing ? null : timing.measured < SOCIAL_ANALYTICS.minPostsForTiming ? (
                <p className="text-sm text-fg-muted">{SOCIAL_ANALYTICS_COPY.notEnough(timing.measured, SOCIAL_ANALYTICS.minPostsForTiming)}</p>
              ) : (
                <>
                  {timing.measured < SOCIAL_ANALYTICS.minPostsForTiming * 2 && (
                    <p className="text-xs text-fg-subtle">{SOCIAL_ANALYTICS_COPY.smallSample}</p>
                  )}
                  <AverageList title={SOCIAL_ANALYTICS_COPY.bestDays} rows={timing.weekdays} label={(k) => formatWeekdayIndex(Number(k), 'long')} />
                  <AverageList
                    title={SOCIAL_ANALYTICS_COPY.bestBlocks}
                    rows={timing.blocks}
                    label={(k) => SOCIAL_TIME_BLOCKS.find((b) => b.id === k)?.label ?? k}
                  />
                </>
              )}
            </ChartCard>

            <ChartCard title={SOCIAL_ANALYTICS_COPY.whatWorks}>
              {measured.length === 0 ? (
                <p className="text-sm text-fg-muted">{SOCIAL_ANALYTICS_COPY.topPostsEmpty}</p>
              ) : (
                <>
                  <AverageList
                    title={SOCIAL_ANALYTICS_COPY.byFormat}
                    rows={averageBy(points, (p) => p.format)}
                    label={(k) => SOCIAL_FORMATS.find((f) => f.id === k)?.label ?? k}
                  />
                  <AverageList title={SOCIAL_ANALYTICS_COPY.byGoal} rows={averageBy(points, (p) => p.goal)} label={(k) => goalLabel(k) ?? k} />
                  <AverageList
                    title={SOCIAL_ANALYTICS_COPY.byPlatform}
                    rows={averageBy(points, (p) => p.platform)}
                    label={(k) => platformInfo(k).label}
                    slotOf={(k) => platformInfo(k).chartSlot}
                  />
                </>
              )}
            </ChartCard>
          </div>
        </>
      )}
    </div>
  );
}

function AverageList({
  title,
  rows,
  label,
  slotOf,
}: {
  title: string;
  rows: Average[];
  label: (key: string) => string;
  slotOf?: (key: string) => number;
}) {
  if (!rows.length) return null;
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-medium">{title}</h3>
      <RankedBars
        format={COUNT}
        items={rows.map((r) => ({
          key: r.key,
          label: `${label(r.key)} · ${SOCIAL_ANALYTICS_COPY.perPost(r.avg, r.posts)}`,
          value: Math.round(r.avg),
          slot: slotOf?.(r.key),
        }))}
      />
    </div>
  );
}

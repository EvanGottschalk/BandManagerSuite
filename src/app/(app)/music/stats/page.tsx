import {
  COMPARE_MAX_TRACKS,
  COMPARE_PARAM_SEPARATOR,
  DEFAULT_CURRENCY,
  DEFAULT_STAT_METRIC,
  DEFAULT_STAT_RANGE,
  STAT_METRICS,
  STAT_RANGES,
  STATS_CHART,
  STATS_PARAMS,
} from '@config/music';
import { StatsView } from '@/components/music/StatsView';
import { platformBars, platformChart } from '@/lib/music/chartData';
import {
  byMonthAndTrack,
  grandTotal,
  monthlyTotals,
  monthsBack,
  otherCurrencies,
  parseCompareSlots,
  totalsByTrack,
} from '@/lib/music/stats';
import { getBandContext } from '@/server/auth/session';
import { hasAnyStats, latestPlatformStats, listTrackOptions, loadStatsForRange } from '@/server/music/queries';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** Music Manager → Stats: totals, monthly charts by platform, top tracks, and track comparison. */
export default async function MusicStatsPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const { band } = await getBandContext();

  const metric = STAT_METRICS.find((m) => m.id === one(params[STATS_PARAMS.metric]))?.id ?? DEFAULT_STAT_METRIC;
  const range = STAT_RANGES.find((r) => r.id === one(params[STATS_PARAMS.range])) ?? STAT_RANGES.find((r) => r.id === DEFAULT_STAT_RANGE)!;

  const now = new Date();
  const [tracks, anyStats, inputs, platformStats] = await Promise.all([
    listTrackOptions(band.id),
    hasAnyStats(band.id),
    loadStatsForRange(band.id, range.months, now),
    latestPlatformStats(band.id),
  ]);

  const months = monthsBack(range.months, now);
  const cells = monthlyTotals(inputs, metric, DEFAULT_CURRENCY);
  const titles = new Map(tracks.map((t) => [t.id, t.title]));
  const slots = parseCompareSlots(
    one(params[STATS_PARAMS.tracks]),
    COMPARE_PARAM_SEPARATOR,
    new Set(titles.keys()),
    COMPARE_MAX_TRACKS,
  );
  const compared = slots.flatMap((id, slot) => (id ? [{ key: id, label: titles.get(id) ?? id, slot }] : []));
  const topTracks = totalsByTrack(cells, months);
  const byPlatform = platformBars(cells, months);

  return (
    <StatsView
      key={band.id}
      metric={metric}
      rangeId={range.id}
      currency={DEFAULT_CURRENCY}
      hasTracks={tracks.length > 0}
      hasAnyStats={anyStats}
      total={grandTotal(cells, months)}
      topPlatform={byPlatform[0]?.label ?? null}
      topTrack={topTracks[0] ? (titles.get(topTracks[0].trackId) ?? null) : null}
      trackCount={topTracks.filter((t) => t.value !== 0).length}
      overTime={platformChart(cells, months)}
      byPlatform={byPlatform}
      topTracks={topTracks.slice(0, STATS_CHART.topTracks).map((t) => ({
        key: t.trackId,
        label: titles.get(t.trackId) ?? t.trackId,
        value: t.value,
      }))}
      trackOptions={tracks.map((t) => ({ id: t.id, title: t.title, releaseTitle: t.releaseTitle }))}
      slots={slots}
      compare={{ data: byMonthAndTrack(cells, months, compared.map((c) => c.key)), series: compared }}
      otherCurrencies={metric === 'revenue' ? otherCurrencies(inputs, DEFAULT_CURRENCY) : []}
      followers={platformStats?.followers ?? null}
    />
  );
}

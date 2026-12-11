import { z } from 'zod';
import { AI_CONTEXT_LIMITS } from '@config/ai';
import { TOOL_DESCRIPTIONS, TOOL_FIELD_DESCRIPTIONS as F, TOOL_RESULT_TEXT } from '@config/ai_prompts';
import { COMPARE_MAX_TRACKS, DEFAULT_CURRENCY, STAT_METRICS, STAT_PLATFORMS, type StatMetricId } from '@config/music';
import { formatDuration } from '@/lib/format';
import { normalizeTitle } from '@/lib/music/importer';
import { monthlyTotals, monthsBack, otherCurrencies, rangeStart, type StatInput } from '@/lib/music/stats';
import { prisma } from '@/server/db/client';
import { dayString, loadStatInputs } from '@/server/music/queries';
import { defineTool } from './types';

// Read-only tools over the band's music catalog and track stats (Phase 3).

const metricIds = STAT_METRICS.map((m) => m.id) as [StatMetricId, ...StatMetricId[]];
const months = z
  .number()
  .int()
  .min(1)
  .max(AI_CONTEXT_LIMITS.statsMonthsMax)
  .optional()
  .describe(F.months);

type TrackRef = { id: string; title: string; releaseTitle: string | null };

/** Finds a track by id or title: exact title first, then a title that contains the text. */
async function resolveTrack(
  bandId: string,
  query: string,
): Promise<{ track: TrackRef } | { error: string; candidates?: TrackRef[] }> {
  const tracks = await prisma.track.findMany({
    where: { bandId },
    select: { id: true, title: true, release: { select: { title: true } } },
  });
  const refs = tracks.map((t) => ({ id: t.id, title: t.title, releaseTitle: t.release?.title ?? null }));
  const byId = refs.find((t) => t.id === query.trim());
  if (byId) return { track: byId };

  const key = normalizeTitle(query);
  const exact = refs.filter((t) => normalizeTitle(t.title) === key);
  const found = exact.length ? exact : refs.filter((t) => key && normalizeTitle(t.title).includes(key));
  if (found.length === 1) return { track: found[0]! };
  if (found.length === 0) return { error: TOOL_RESULT_TEXT.trackNotFound };
  return { error: TOOL_RESULT_TEXT.trackAmbiguous, candidates: found.slice(0, AI_CONTEXT_LIMITS.ambiguousShown) };
}

const platformLabel = (id: string) => STAT_PLATFORMS.find((p) => p.id === id)?.label ?? id;
const round2 = (n: number) => Math.round(n * 100) / 100;

/** Totals, by platform, and by month for one metric over some tracks. */
function summarize(inputs: StatInput[], metric: StatMetricId, monthList: string[], trackIds: string[]) {
  const cells = monthlyTotals(inputs, metric, DEFAULT_CURRENCY).filter(
    (c) => trackIds.includes(c.trackId) && monthList.includes(c.month),
  );
  const fix = (n: number) => (metric === 'revenue' ? round2(n) : n);
  const total = cells.reduce((s, c) => s + c.value, 0);
  const byPlatform: Record<string, number> = {};
  for (const c of cells) byPlatform[platformLabel(c.platform)] = fix((byPlatform[platformLabel(c.platform)] ?? 0) + c.value);
  const byMonth: Record<string, number> = {};
  for (const m of monthList) {
    const value = cells.filter((c) => c.month === m).reduce((s, c) => s + c.value, 0);
    if (value) byMonth[m] = fix(value);
  }
  return { total: fix(total), hasData: cells.length > 0, byPlatform, byMonth };
}

export const listCatalogTool = defineTool({
  name: 'list_catalog',
  kind: 'read',
  description: TOOL_DESCRIPTIONS.list_catalog,
  schema: z.object({}),
  run: async (ctx) => {
    const now = new Date();
    const [releases, loose, inputs] = await Promise.all([
      prisma.release.findMany({
        where: { bandId: ctx.bandId },
        orderBy: [{ releaseDate: { sort: 'desc', nulls: 'first' } }, { createdAt: 'desc' }],
        take: AI_CONTEXT_LIMITS.catalogReleases,
        include: { tracks: { orderBy: [{ position: 'asc' }, { createdAt: 'asc' }] } },
      }),
      prisma.track.findMany({ where: { bandId: ctx.bandId, releaseId: null } }),
      loadStatInputs(ctx.bandId, { since: rangeStart(AI_CONTEXT_LIMITS.statsMonthsDefault, now) }),
    ]);
    const cells = monthlyTotals(inputs, 'streams', DEFAULT_CURRENCY);
    const streams = (trackId: string) => cells.filter((c) => c.trackId === trackId).reduce((s, c) => s + c.value, 0);
    const track = (t: (typeof loose)[number]) => ({
      id: t.id,
      title: t.title,
      length: t.durationSec ? formatDuration(t.durationSec) : null,
      hasIsrc: Boolean(t.isrc),
      streamsLast12Months: streams(t.id),
    });
    return {
      status: 'ok',
      data: {
        releases: releases.map((r) => ({
          title: r.title,
          type: r.type,
          releaseDate: dayString(r.releaseDate),
          hasUpc: Boolean(r.upc),
          label: r.label,
          onSpotify: Boolean(r.spotifyId),
          tracks: r.tracks.map(track),
        })),
        tracksWithoutRelease: loose.map(track),
      },
    };
  },
});

export const getTrackStatsTool = defineTool({
  name: 'get_track_stats',
  kind: 'read',
  description: TOOL_DESCRIPTIONS.get_track_stats,
  schema: z.object({ track: z.string().trim().min(1).describe(F.track), months }),
  run: async (ctx, input) => {
    const resolved = await resolveTrack(ctx.bandId, input.track);
    if ('error' in resolved) return { status: 'error', data: resolved };
    const { track } = resolved;
    const now = new Date();
    const count = input.months ?? AI_CONTEXT_LIMITS.statsMonthsDefault;
    const monthList = monthsBack(count, now);
    const inputs = await loadStatInputs(ctx.bandId, { since: rangeStart(count, now), trackIds: [track.id] });
    const popularity = await prisma.trackStatSnapshot.findFirst({
      where: { trackId: track.id, source: 'spotify_api', popularity: { not: null } },
      orderBy: { date: 'desc' },
      select: { popularity: true, date: true },
    });

    const metrics = Object.fromEntries(
      STAT_METRICS.map((m) => [m.id, summarize(inputs, m.id, monthList, [track.id])]),
    );
    const anyData = Object.values(metrics).some((m) => m.hasData);
    return {
      status: 'ok',
      data: {
        track: track.title,
        release: track.releaseTitle,
        period: { from: monthList[0], to: monthList[monthList.length - 1] },
        currency: DEFAULT_CURRENCY,
        ...(anyData ? { metrics } : { note: TOOL_RESULT_TEXT.noStatsForPeriod }),
        otherCurrenciesNotIncluded: otherCurrencies(inputs, DEFAULT_CURRENCY),
        spotifyPopularity: popularity ? { value: popularity.popularity, date: dayString(popularity.date) } : null,
      },
    };
  },
});

export const compareTracksTool = defineTool({
  name: 'compare_tracks',
  kind: 'read',
  description: TOOL_DESCRIPTIONS.compare_tracks,
  schema: z.object({
    tracks: z
      .array(z.string().trim().min(1))
      .min(AI_CONTEXT_LIMITS.compareMin)
      .max(COMPARE_MAX_TRACKS)
      .describe(F.tracks),
    metric: z.enum(metricIds).describe(F.metric),
    months,
  }),
  run: async (ctx, input) => {
    const resolved: TrackRef[] = [];
    for (const query of input.tracks) {
      const result = await resolveTrack(ctx.bandId, query);
      if ('error' in result) return { status: 'error', data: { query, ...result } };
      if (!resolved.some((t) => t.id === result.track.id)) resolved.push(result.track);
    }
    const now = new Date();
    const count = input.months ?? AI_CONTEXT_LIMITS.statsMonthsDefault;
    const monthList = monthsBack(count, now);
    const inputs = await loadStatInputs(ctx.bandId, {
      since: rangeStart(count, now),
      trackIds: resolved.map((t) => t.id),
    });
    return {
      status: 'ok',
      data: {
        metric: input.metric,
        period: { from: monthList[0], to: monthList[monthList.length - 1] },
        ...(input.metric === 'revenue' ? { currency: DEFAULT_CURRENCY } : {}),
        tracks: resolved.map((t) => {
          const summary = summarize(inputs, input.metric, monthList, [t.id]);
          return {
            title: t.title,
            release: t.releaseTitle,
            ...(summary.hasData ? summary : { note: TOOL_RESULT_TEXT.noStatsForPeriod }),
          };
        }),
      },
    };
  },
});

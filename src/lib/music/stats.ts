import { STAT_PLATFORMS, STAT_SOURCES, type StatMetricId, type StatPlatformId } from '@config/music';
import type { StatSource } from '@/generated/prisma/enums';

// Turns stored stat rows into monthly totals for charts and the AI tools. Pure (no database).
//
// Rules:
// - Counts are per period, so a month's value is the sum of that month's rows.
// - When several sources report the same track, platform, and month, only the highest-priority
//   source that has the metric counts (STAT_SOURCES in config/music.ts). This keeps a DistroKid
//   report and a Spotify for Artists export of the same streams from being added together.
// - Revenue only adds up rows in one currency.

export type StatInput = {
  trackId: string;
  platform: string;
  date: string; // YYYY-MM-DD
  source: StatSource;
  streams: number | null;
  sales: number | null;
  revenue: number | null;
  currency: string | null;
};

/** "2026-03-15" → "2026-03" */
export const monthOf = (date: string) => date.slice(0, 7);

/** Months from `months - 1` months ago through the current one, oldest first ("YYYY-MM"). */
export function monthsBack(months: number, now: Date = new Date()): string[] {
  const result: string[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    result.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
  }
  return result;
}

/** First day of the month `months - 1` months before now (UTC), for database range queries. */
export function rangeStart(months: number, now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (months - 1), 1));
}

function metricValue(row: StatInput, metric: StatMetricId, currency: string): number | null {
  if (metric === 'revenue') return row.revenue !== null && (row.currency ?? currency) === currency ? row.revenue : null;
  return row[metric];
}

/** Platform ids in config order; unknown ids are treated as "other". */
export function knownPlatform(id: string): StatPlatformId {
  return (STAT_PLATFORMS.find((p) => p.id === id)?.id ?? 'other') as StatPlatformId;
}

export type MonthlyCell = { trackId: string; platform: StatPlatformId; month: string; value: number };

/** One value per track, platform, and month, after choosing a source for each. */
export function monthlyTotals(rows: readonly StatInput[], metric: StatMetricId, currency: string): MonthlyCell[] {
  // key → source → sum
  const bySource = new Map<string, Map<StatSource, number>>();
  for (const row of rows) {
    const value = metricValue(row, metric, currency);
    if (value === null) continue;
    const key = `${row.trackId}|${knownPlatform(row.platform)}|${monthOf(row.date)}`;
    const sources = bySource.get(key) ?? new Map<StatSource, number>();
    sources.set(row.source, (sources.get(row.source) ?? 0) + value);
    bySource.set(key, sources);
  }

  const cells: MonthlyCell[] = [];
  for (const [key, sources] of bySource) {
    const [trackId, platform, month] = key.split('|') as [string, StatPlatformId, string];
    let best: StatSource | null = null;
    for (const source of sources.keys()) {
      if (best === null || STAT_SOURCES[source].priority > STAT_SOURCES[best].priority) best = source;
    }
    if (best !== null) cells.push({ trackId, platform, month, value: sources.get(best)! });
  }
  return cells;
}

export type MonthPoint = { month: string } & Record<string, number | string>;

/** Rows for a stacked chart: one per month, a value per platform (0 when missing). */
export function byMonthAndPlatform(cells: readonly MonthlyCell[], months: readonly string[]): MonthPoint[] {
  return months.map((month) => {
    const point: MonthPoint = { month };
    for (const p of STAT_PLATFORMS) point[p.id] = 0;
    for (const c of cells) if (c.month === month) point[c.platform] = (point[c.platform] as number) + c.value;
    return point;
  });
}

/** Rows for a comparison chart: one per month, a value per track id. */
export function byMonthAndTrack(
  cells: readonly MonthlyCell[],
  months: readonly string[],
  trackIds: readonly string[],
): MonthPoint[] {
  return months.map((month) => {
    const point: MonthPoint = { month };
    for (const id of trackIds) point[id] = 0;
    for (const c of cells) {
      if (c.month === month && trackIds.includes(c.trackId)) point[c.trackId] = (point[c.trackId] as number) + c.value;
    }
    return point;
  });
}

/** Total per platform over the given months, in config order, without empty platforms. */
export function totalsByPlatform(cells: readonly MonthlyCell[], months: readonly string[]) {
  const set = new Set(months);
  return STAT_PLATFORMS.map((p) => ({
    platform: p.id,
    value: cells.filter((c) => c.platform === p.id && set.has(c.month)).reduce((s, c) => s + c.value, 0),
  })).filter((t) => t.value !== 0);
}

/** Total per track over the given months, largest first. */
export function totalsByTrack(cells: readonly MonthlyCell[], months: readonly string[]) {
  const set = new Set(months);
  const totals = new Map<string, number>();
  for (const c of cells) if (set.has(c.month)) totals.set(c.trackId, (totals.get(c.trackId) ?? 0) + c.value);
  return [...totals.entries()].map(([trackId, value]) => ({ trackId, value })).sort((a, b) => b.value - a.value);
}

/** Sum of every cell in the given months. */
export function grandTotal(cells: readonly MonthlyCell[], months: readonly string[]): number {
  const set = new Set(months);
  return cells.reduce((s, c) => (set.has(c.month) ? s + c.value : s), 0);
}

/** Currencies with revenue other than `currency` (shown as "not included" notes). */
export function otherCurrencies(rows: readonly StatInput[], currency: string): string[] {
  const found = new Set<string>();
  for (const r of rows) if (r.revenue !== null && r.currency && r.currency !== currency) found.add(r.currency);
  return [...found].sort();
}

/**
 * Parses the ?tracks= comparison list. Empty entries are kept as gaps so each track keeps its
 * chart color (its slot) when another track is removed. Unknown ids become gaps; trailing gaps are dropped.
 */
export function parseCompareSlots(
  param: string | undefined,
  separator: string,
  validIds: ReadonlySet<string>,
  max: number,
): (string | null)[] {
  if (!param) return [];
  const seen = new Set<string>();
  const slots = param
    .split(separator)
    .slice(0, max)
    .map((id) => {
      const clean = id.trim();
      if (!clean || !validIds.has(clean) || seen.has(clean)) return null;
      seen.add(clean);
      return clean;
    });
  while (slots.length && slots[slots.length - 1] === null) slots.pop();
  return slots;
}

/** Serializes comparison slots back to the query value ('' when empty). */
export function serializeCompareSlots(slots: readonly (string | null)[], separator: string): string {
  const copy = [...slots];
  while (copy.length && copy[copy.length - 1] === null) copy.pop();
  return copy.map((s) => s ?? '').join(separator);
}

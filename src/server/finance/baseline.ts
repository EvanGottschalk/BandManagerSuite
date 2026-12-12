import {
  ADS_CATEGORY_ID,
  BASE_CURRENCY,
  PROJECTION_BASELINE,
  PROJECTION_LIMITS,
  type ProjectionFieldId,
} from '@config/finance';
import { monthlyAverage, round2 } from '@/lib/finance/summary';
import { grandTotal, monthlyTotals, monthsBack, rangeStart } from '@/lib/music/stats';
import { loadStatInputs } from '@/server/music/queries';
import { loadMoneyInputs } from './queries';

// "Use my numbers" on the Projections tab: starting values from the band's recent full months.

const MODELED_SEPARATELY = new Set<string>(PROJECTION_BASELINE.separateExpenseCategories);
const MIN_STREAMS_FOR_PAYOUT = PROJECTION_BASELINE.minStreamsForPayout;
const NON_STREAMING_PLATFORMS = new Set<string>(PROJECTION_BASELINE.nonStreamingPlatforms);

export type ProjectionBaseline = {
  values: Partial<Record<ProjectionFieldId, number>>;
  months: number; // How many full months the values are averaged over
  monthlyStreams: number | null;
};

export async function loadProjectionBaseline(
  bandId: string,
  streamsPerFan: number,
  now: Date = new Date(),
): Promise<ProjectionBaseline> {
  const count = PROJECTION_LIMITS.baselineMonths;
  // The last `count` full months (the current month is still running).
  const months = monthsBack(count + 1, now).slice(0, count);
  const since = rangeStart(count + 1, now);
  const [money, stats] = await Promise.all([
    loadMoneyInputs(bandId, since.toISOString().slice(0, 10)),
    loadStatInputs(bandId, { since }),
  ]);

  const values: ProjectionBaseline['values'] = {};
  if (money.some((m) => m.kind === 'expense')) {
    values.fixedCosts = monthlyAverage(money, months, 'expense', (c) => !MODELED_SEPARATELY.has(c));
    values.adSpend = monthlyAverage(money, months, 'expense', (c) => c === ADS_CATEGORY_ID);
  }

  const streamCells = monthlyTotals(stats, 'streams', BASE_CURRENCY);
  const streams = grandTotal(streamCells, months);
  const monthlyStreams = streams > 0 ? Math.round(streams / months.length) : null;
  if (monthlyStreams !== null && streamsPerFan > 0) values.startingFans = Math.round(monthlyStreams / streamsPerFan);

  // Payout per stream: revenue ÷ streams over report rows that have both (same rows, so they match up).
  let paid = 0;
  let paidStreams = 0;
  const inMonths = new Set(months);
  for (const row of stats) {
    if (!inMonths.has(row.date.slice(0, 7)) || NON_STREAMING_PLATFORMS.has(row.platform)) continue;
    if (row.revenue === null || !row.streams || (row.currency ?? BASE_CURRENCY) !== BASE_CURRENCY) continue;
    paid += row.revenue;
    paidStreams += row.streams;
  }
  if (paidStreams >= MIN_STREAMS_FOR_PAYOUT) values.payoutPerStream = round2((paid / paidStreams) * 10_000) / 10_000;

  return { values, months: months.length, monthlyStreams };
}

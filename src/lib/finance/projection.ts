import { PROJECTION_FIELDS, type ProjectionFieldId } from '@config/finance';

// The Projections model. Pure, so the page can recompute on every slider move and the
// AI tool and tests use the same math.
//
// Each month:
//   listeners  = last month's listeners × (1 + organic growth) + ad spend ÷ ad cost per listener
//   streaming  = listeners × streams per listener × payout per stream
//   attendance = gigs × capacity × tickets sold
//   tickets    = attendance × ticket price × your share
//   merch      = attendance × fans who buy × average order   (cost: merch × merch cost %)
//   costs      = ads + gigs × cost per gig + merch cost + fixed costs (+ one-time costs in month 1)

export type ProjectionAssumptions = Record<ProjectionFieldId, number>;

export type ProjectionMonth = {
  month: string; // YYYY-MM
  index: number; // 1-based
  fans: number;
  streams: number;
  streamingRevenue: number;
  ticketRevenue: number;
  merchRevenue: number;
  revenue: number;
  costs: number;
  net: number;
  cumulative: number;
};

export type ProjectionResult = {
  months: ProjectionMonth[];
  totalRevenue: number;
  totalCosts: number;
  totalNet: number;
  // First month the running total is at or above zero (one-time costs paid back). Null if never.
  breakEvenMonth: number | null;
  // First month that earns more than it costs on its own. Null if never.
  firstProfitableMonth: number | null;
  endFans: number;
  endMonthlyNet: number;
};

export function defaultAssumptions(): ProjectionAssumptions {
  return Object.fromEntries(PROJECTION_FIELDS.map((f) => [f.id, f.default])) as ProjectionAssumptions;
}

/**
 * Any object (saved JSON, AI input, form state) → complete assumptions: missing or invalid
 * values take the default, numbers are clamped to each field's range, `months` is whole.
 */
export function sanitizeAssumptions(raw: unknown, base: ProjectionAssumptions = defaultAssumptions()): ProjectionAssumptions {
  const source = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const result = { ...base };
  for (const field of PROJECTION_FIELDS) {
    const value = source[field.id];
    const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
    if (!Number.isFinite(n)) continue;
    result[field.id] = Math.min(field.max, Math.max(field.min, n));
  }
  result.months = Math.round(result.months);
  return result;
}

/** "2026-12" + 1 → "2027-01" */
export function addMonths(month: string, count: number): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + count, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

const pct = (n: number) => n / 100;

/** Runs the model month by month, starting the month after `startMonth` (YYYY-MM, usually this month). */
export function runProjection(a: ProjectionAssumptions, startMonth: string): ProjectionResult {
  const months: ProjectionMonth[] = [];
  let fans = a.startingFans;
  let cumulative = 0;
  const adFans = a.costPerFan > 0 ? a.adSpend / a.costPerFan : 0;
  const attendance = a.gigsPerMonth * a.capacity * pct(a.sellThroughPct);

  for (let index = 1; index <= a.months; index++) {
    fans = Math.max(0, fans * (1 + pct(a.fanGrowthPct)) + adFans);
    const streams = fans * a.streamsPerFan;
    const streamingRevenue = streams * a.payoutPerStream;
    const ticketRevenue = attendance * a.ticketPrice * pct(a.doorSharePct);
    const merchRevenue = attendance * pct(a.merchAttachPct) * a.merchSpend;
    const revenue = streamingRevenue + ticketRevenue + merchRevenue;
    const costs =
      a.adSpend +
      a.gigsPerMonth * a.costPerGig +
      merchRevenue * pct(a.merchCostPct) +
      a.fixedCosts +
      (index === 1 ? a.upfrontCosts : 0);
    const net = revenue - costs;
    cumulative += net;
    months.push({
      month: addMonths(startMonth, index),
      index,
      fans,
      streams,
      streamingRevenue,
      ticketRevenue,
      merchRevenue,
      revenue,
      costs,
      net,
      cumulative,
    });
  }

  const last = months.at(-1);
  return {
    months,
    totalRevenue: months.reduce((s, m) => s + m.revenue, 0),
    totalCosts: months.reduce((s, m) => s + m.costs, 0),
    totalNet: last?.cumulative ?? 0,
    breakEvenMonth: months.find((m) => m.cumulative >= 0)?.index ?? null,
    firstProfitableMonth: months.find((m) => m.net > 0)?.index ?? null,
    endFans: last?.fans ?? a.startingFans,
    endMonthlyNet: last?.net ?? 0,
  };
}

/** Field ids whose values differ between two scenarios (for "what changed" summaries). */
export function changedFields(a: ProjectionAssumptions, b: ProjectionAssumptions): ProjectionFieldId[] {
  return PROJECTION_FIELDS.filter((f) => a[f.id] !== b[f.id]).map((f) => f.id);
}

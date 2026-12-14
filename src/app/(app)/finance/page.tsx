import { FINANCE_COPY } from '@config/copy';
import {
  BASE_CURRENCY,
  DEFAULT_FINANCE_RANGE,
  FINANCE_CHART,
  FINANCE_CHART_SLOTS,
  FINANCE_RANGES,
  OVERVIEW_PARAMS,
} from '@config/finance';
import { FinanceOverview } from '@/components/finance/FinanceOverview';
import { monthStart, rangeMonths, summarizeMoney } from '@/lib/finance/summary';
import { getBandContext } from '@/server/auth/session';
import { firstTransactionDate, listReleaseOptions, loadMoneyInputs } from '@/server/finance/queries';
import { gigLabels } from '@/server/gigs/queries';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** Costs & Revenue → Overview. */
export default async function FinanceOverviewPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const { band } = await getBandContext();
  const rangeId = FINANCE_RANGES.find((r) => r.id === one(params[OVERVIEW_PARAMS.range]))?.id ?? DEFAULT_FINANCE_RANGE;

  const first = await firstTransactionDate(band.id);
  const months = rangeMonths(rangeId, first);
  const [rows, releases] = await Promise.all([
    first ? loadMoneyInputs(band.id, monthStart(months)) : Promise.resolve([]),
    listReleaseOptions(band.id),
  ]);
  const summary = summarizeMoney(rows, months);
  const releaseTitle = new Map(releases.map((r) => [r.id, r.title]));
  const topGigs = summary.byGig.slice(0, FINANCE_CHART.topGigs);
  const gigLabel = await gigLabels(
    band.id,
    topGigs.map((g) => g.gigId),
  );

  return (
    <FinanceOverview
      key={band.id}
      rangeId={rangeId}
      currency={BASE_CURRENCY}
      hasAny={first !== null}
      totals={{ revenue: summary.revenue, expenses: summary.expenses, net: summary.net, count: summary.count }}
      biggestCost={summary.byCategory.expense[0]?.label ?? null}
      monthly={{
        data: summary.byMonth.map((m) => ({ month: m.month, revenue: m.revenue, expense: m.expense })),
        series: [
          { key: 'revenue', label: FINANCE_COPY.revenue, slot: FINANCE_CHART_SLOTS.revenue },
          { key: 'expense', label: FINANCE_COPY.expenses, slot: FINANCE_CHART_SLOTS.expense },
        ],
      }}
      cumulative={{
        data: summary.byMonth.map((m) => ({ month: m.month, net: m.cumulative })),
        series: [{ key: 'net', label: FINANCE_COPY.netSeries, slot: FINANCE_CHART_SLOTS.net }],
      }}
      expenseCategories={summary.byCategory.expense
        .slice(0, FINANCE_CHART.topCategories)
        .map((c) => ({ key: c.id, label: c.label, value: c.value, slot: FINANCE_CHART_SLOTS.expense }))}
      revenueCategories={summary.byCategory.revenue
        .slice(0, FINANCE_CHART.topCategories)
        .map((c) => ({ key: c.id, label: c.label, value: c.value, slot: FINANCE_CHART_SLOTS.revenue }))}
      releases={summary.byRelease.slice(0, FINANCE_CHART.topReleases).map((r) => ({
        key: r.releaseId,
        label: releaseTitle.get(r.releaseId) ?? r.releaseId,
        value: r.value,
        slot: FINANCE_CHART_SLOTS.revenue,
      }))}
      gigs={topGigs.map((g) => ({
        key: g.gigId,
        label: gigLabel.get(g.gigId) ?? g.gigId,
        value: g.value,
        slot: FINANCE_CHART_SLOTS.revenue,
      }))}
    />
  );
}

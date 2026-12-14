import { FINANCE_RANGES, MAX_CHART_MONTHS, TRANSACTION_CATEGORIES, type FinanceRangeId } from '@config/finance';
import type { TransactionKind } from '@/generated/prisma/enums';
import { addMonths } from './projection';

// Totals for the Costs & Revenue overview, the AI tools, and the chat context. Pure.
// Every amount is already in the base currency (Transaction.baseAmount).

export type MoneyInput = {
  kind: TransactionKind;
  category: string;
  date: string; // YYYY-MM-DD
  amount: number; // Base currency
  releaseId: string | null;
  gigId?: string | null;
};

export type MonthMoney = { month: string; revenue: number; expense: number; net: number; cumulative: number };

export type FinanceSummary = {
  revenue: number;
  expenses: number;
  net: number;
  byMonth: MonthMoney[];
  byCategory: Record<TransactionKind, { id: string; label: string; value: number }[]>;
  byRelease: { releaseId: string; value: number }[]; // Revenue per release
  byGig: { gigId: string; value: number }[]; // Revenue per gig
  count: number;
};

const monthKey = (date: string) => date.slice(0, 7);
export const round2 = (n: number) => Math.round(n * 100) / 100;

/** Months covered by a range id, oldest first. "All time" starts at the first entry (capped). */
export function rangeMonths(rangeId: FinanceRangeId, firstDate: string | null, now: Date = new Date()): string[] {
  const current = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  const range = FINANCE_RANGES.find((r) => r.id === rangeId) ?? FINANCE_RANGES[0];
  let count: number;
  if (range.months !== null) {
    count = range.months;
  } else if (firstDate) {
    const [fy, fm] = monthKey(firstDate).split('-').map(Number) as [number, number];
    count = (now.getUTCFullYear() - fy) * 12 + (now.getUTCMonth() + 1 - fm) + 1;
  } else {
    count = 1;
  }
  count = Math.min(MAX_CHART_MONTHS, Math.max(1, count));
  return Array.from({ length: count }, (_, i) => addMonths(current, i - count + 1));
}

/** First day (YYYY-MM-DD) of the first month in a list, for database queries. */
export const monthStart = (months: readonly string[]) => (months[0] ? `${months[0]}-01` : null);

export function categoryLabel(kind: TransactionKind, id: string): string {
  return TRANSACTION_CATEGORIES[kind].find((c) => c.id === id)?.label ?? id;
}

/** Totals over the given months (entries outside them are ignored). */
export function summarizeMoney(rows: readonly MoneyInput[], months: readonly string[]): FinanceSummary {
  const inRange = new Set(months);
  const perMonth = new Map(months.map((m) => [m, { revenue: 0, expense: 0 }]));
  const perCategory: Record<TransactionKind, Map<string, number>> = { expense: new Map(), revenue: new Map() };
  const perRelease = new Map<string, number>();
  const perGig = new Map<string, number>();
  let count = 0;

  for (const row of rows) {
    const month = monthKey(row.date);
    if (!inRange.has(month)) continue;
    count++;
    perMonth.get(month)![row.kind] += row.amount;
    perCategory[row.kind].set(row.category, (perCategory[row.kind].get(row.category) ?? 0) + row.amount);
    if (row.kind === 'revenue' && row.releaseId) {
      perRelease.set(row.releaseId, (perRelease.get(row.releaseId) ?? 0) + row.amount);
    }
    if (row.kind === 'revenue' && row.gigId) perGig.set(row.gigId, (perGig.get(row.gigId) ?? 0) + row.amount);
  }

  // Round each month first, so the months, the running total, and the totals all agree.
  let cumulative = 0;
  const byMonth = months.map((month) => {
    const revenue = round2(perMonth.get(month)!.revenue);
    const expense = round2(perMonth.get(month)!.expense);
    const net = round2(revenue - expense);
    cumulative = round2(cumulative + net);
    return { month, revenue, expense, net, cumulative };
  });

  const sorted = (kind: TransactionKind) =>
    [...perCategory[kind]]
      .map(([id, value]) => ({ id, label: categoryLabel(kind, id), value: round2(value) }))
      .sort((a, b) => b.value - a.value);

  const revenue = byMonth.reduce((s, m) => s + m.revenue, 0);
  const expenses = byMonth.reduce((s, m) => s + m.expense, 0);
  return {
    revenue: round2(revenue),
    expenses: round2(expenses),
    net: round2(revenue - expenses),
    byMonth,
    byCategory: { expense: sorted('expense'), revenue: sorted('revenue') },
    byRelease: [...perRelease]
      .map(([releaseId, value]) => ({ releaseId, value: round2(value) }))
      .sort((a, b) => b.value - a.value),
    byGig: [...perGig].map(([gigId, value]) => ({ gigId, value: round2(value) })).sort((a, b) => b.value - a.value),
    count,
  };
}

/** Average per month of one kind (optionally only some categories) over the given months. */
export function monthlyAverage(
  rows: readonly MoneyInput[],
  months: readonly string[],
  kind: TransactionKind,
  filter: (category: string, row: MoneyInput) => boolean = () => true,
): number {
  if (months.length === 0) return 0;
  const inRange = new Set(months);
  const total = rows
    .filter((r) => r.kind === kind && filter(r.category, r) && inRange.has(monthKey(r.date)))
    .reduce((s, r) => s + r.amount, 0);
  return round2(total / months.length);
}

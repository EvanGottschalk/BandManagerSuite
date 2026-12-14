'use client';

import { FileUp, Plus, Wallet } from 'lucide-react';
import Link from 'next/link';
import { FINANCE_COPY } from '@config/copy';
import { FINANCE_RANGES, FINANCE_TABS, OVERVIEW_PARAMS, type FinanceRangeId } from '@config/finance';
import { ICON_SIZE } from '@config/ui_config';
import {
  ChartTable,
  Legend,
  MonthlyLines,
  RankedBars,
  StackedMonthlyBars,
  formatValue,
  type MonthRow,
  type Series,
  type ValueFormat,
} from '@/components/music/charts/Charts';
import { buttonClasses } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Notice } from '@/components/ui/Notice';
import { SelectField } from '@/components/ui/SelectField';
import { ChartCard, StatTile } from '@/components/ui/StatTile';
import { useQueryParams } from '@/lib/client/useQueryParams';

const LEDGER_HREF = FINANCE_TABS.find((t) => t.id === 'ledger')!.href;
const IMPORT_HREF = FINANCE_TABS.find((t) => t.id === 'import')!.href;

export type RankedItem = { key: string; label: string; value: number; slot?: number };

/** Costs & Revenue → Overview: tiles, monthly revenue vs. expenses, running total, and breakdowns. */
export function FinanceOverview({
  rangeId,
  currency,
  hasAny,
  totals,
  biggestCost,
  monthly,
  cumulative,
  expenseCategories,
  revenueCategories,
  releases,
  gigs,
}: {
  gigs: RankedItem[];
  rangeId: FinanceRangeId;
  currency: string;
  hasAny: boolean;
  totals: { revenue: number; expenses: number; net: number; count: number };
  biggestCost: string | null;
  monthly: { data: MonthRow[]; series: Series[] };
  cumulative: { data: MonthRow[]; series: Series[] };
  expenseCategories: RankedItem[];
  revenueCategories: RankedItem[];
  releases: RankedItem[];
}) {
  const { setParams, pending } = useQueryParams();
  const format: ValueFormat = { kind: 'money', currency };

  if (!hasAny) {
    return (
      <Card>
        <EmptyState
          icon={Wallet}
          title={FINANCE_COPY.emptyTitle}
          actions={
            <>
              <Link href={LEDGER_HREF} className={buttonClasses()}>
                <Plus size={ICON_SIZE.button} />
                {FINANCE_COPY.addEntry}
              </Link>
              <Link href={IMPORT_HREF} className={buttonClasses('secondary')}>
                <FileUp size={ICON_SIZE.button} />
                {FINANCE_COPY.importReport}
              </Link>
            </>
          }
        >
          <p>{FINANCE_COPY.emptyBody}</p>
        </EmptyState>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-6" aria-busy={pending || undefined}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <SelectField
          label={FINANCE_COPY.rangeLabel}
          options={FINANCE_RANGES.map((r) => ({ value: r.id, label: r.label }))}
          value={rangeId}
          onChange={(e) => setParams({ [OVERVIEW_PARAMS.range]: e.target.value })}
          className="w-40"
        />
        <Link href={LEDGER_HREF} className={buttonClasses('secondary', 'sm', 'mb-1.5')}>
          {FINANCE_COPY.openLedger}
        </Link>
      </div>

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={FINANCE_COPY.revenue} value={formatValue(totals.revenue, format)} />
        <StatTile label={FINANCE_COPY.expenses} value={formatValue(totals.expenses, format)} />
        <StatTile label={FINANCE_COPY.net} value={formatValue(totals.net, format)} />
        <StatTile label={FINANCE_COPY.biggestCost} value={biggestCost ?? FINANCE_COPY.none} />
      </dl>

      {totals.count === 0 ? (
        <Notice tone="info">{FINANCE_COPY.noDataInRange}</Notice>
      ) : (
        <>
          <ChartCard title={FINANCE_COPY.monthlyHeading}>
            <Legend series={monthly.series} />
            <StackedMonthlyBars data={monthly.data} series={monthly.series} format={format} stacked={false} />
            <ChartTable data={monthly.data} series={monthly.series} format={format} />
          </ChartCard>

          <ChartCard title={FINANCE_COPY.netHeading}>
            <MonthlyLines data={cumulative.data} series={cumulative.series} format={format} zeroLine />
            <ChartTable data={cumulative.data} series={cumulative.series} format={format} />
          </ChartCard>

          <div className="grid gap-6 lg:grid-cols-2">
            <ChartCard title={FINANCE_COPY.expensesByCategory}>
              {expenseCategories.length ? (
                <RankedBars items={expenseCategories} format={format} />
              ) : (
                <p className="text-sm text-fg-muted">{FINANCE_COPY.nothingYet}</p>
              )}
            </ChartCard>
            <ChartCard title={FINANCE_COPY.revenueByCategory}>
              {revenueCategories.length ? (
                <RankedBars items={revenueCategories} format={format} />
              ) : (
                <p className="text-sm text-fg-muted">{FINANCE_COPY.nothingYet}</p>
              )}
            </ChartCard>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <ChartCard title={FINANCE_COPY.revenueByRelease}>
              {releases.length ? (
                <RankedBars items={releases} format={format} />
              ) : (
                <p className="text-sm text-fg-muted">{FINANCE_COPY.revenueByReleaseEmpty}</p>
              )}
            </ChartCard>
            <ChartCard title={FINANCE_COPY.revenueByGig}>
              {gigs.length ? (
                <RankedBars items={gigs} format={format} />
              ) : (
                <p className="text-sm text-fg-muted">{FINANCE_COPY.revenueByGigEmpty}</p>
              )}
            </ChartCard>
          </div>
        </>
      )}

      <p className="text-xs text-fg-subtle">{FINANCE_COPY.currencyNote(currency)}</p>
    </div>
  );
}

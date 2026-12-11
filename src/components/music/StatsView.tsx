'use client';

import { BarChart3, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useTransition, type ReactNode } from 'react';
import { STATS_COPY } from '@config/copy';
import {
  COMPARE_MAX_TRACKS,
  COMPARE_PARAM_SEPARATOR,
  MUSIC_TABS,
  STAT_METRICS,
  STAT_RANGES,
  STATS_PARAMS,
  type StatMetricId,
  type StatRangeId,
} from '@config/music';
import { ICON_SIZE } from '@config/ui_config';
import { buttonClasses } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Notice } from '@/components/ui/Notice';
import { SelectField } from '@/components/ui/SelectField';
import { cn } from '@/lib/cn';
import { formatNumber } from '@/lib/format';
import type { ChartSeries } from '@/lib/music/chartData';
import { serializeCompareSlots } from '@/lib/music/stats';
import {
  ChartTable,
  Legend,
  MonthlyLines,
  RankedBars,
  StackedMonthlyBars,
  formatValue,
  seriesColor,
  type MonthRow,
  type ValueFormat,
} from './charts/Charts';

const CATALOG_HREF = MUSIC_TABS[0].href;
const IMPORT_HREF = MUSIC_TABS.find((t) => t.id === 'import')!.href;

type Bar = { key: string; label: string; value: number; slot?: number };

export function StatsView({
  metric,
  rangeId,
  currency,
  hasTracks,
  hasAnyStats,
  total,
  topPlatform,
  topTrack,
  trackCount,
  overTime,
  byPlatform,
  topTracks,
  trackOptions,
  slots,
  compare,
  otherCurrencies,
  followers,
}: {
  metric: StatMetricId;
  rangeId: StatRangeId;
  currency: string;
  hasTracks: boolean;
  hasAnyStats: boolean;
  total: number;
  topPlatform: string | null;
  topTrack: string | null;
  trackCount: number;
  overTime: { data: MonthRow[]; series: ChartSeries[] };
  byPlatform: Bar[];
  topTracks: Bar[];
  trackOptions: { id: string; title: string; releaseTitle: string | null }[];
  slots: (string | null)[];
  compare: { data: MonthRow[]; series: ChartSeries[] };
  otherCurrencies: string[];
  followers: number | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();
  const format: ValueFormat = metric === 'revenue' ? { kind: 'money', currency } : { kind: 'count' };
  const metricLabel = STAT_METRICS.find((m) => m.id === metric)!.label;

  function setParam(key: string, value: string) {
    const next = new URLSearchParams(searchParams.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    const query = next.toString();
    startTransition(() => router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false }));
  }

  function setSlots(nextSlots: (string | null)[]) {
    setParam(STATS_PARAMS.tracks, serializeCompareSlots(nextSlots, COMPARE_PARAM_SEPARATOR));
  }

  function addTrack(id: string) {
    if (!id) return;
    const next = [...slots];
    const free = next.indexOf(null);
    if (free >= 0) next[free] = id;
    else if (next.length < COMPARE_MAX_TRACKS) next.push(id);
    setSlots(next);
  }

  if (!hasTracks || !hasAnyStats) {
    return (
      <Card>
        <EmptyState
          icon={BarChart3}
          title={STATS_COPY.emptyTitle}
          actions={
            hasTracks ? (
              <Link href={IMPORT_HREF} className={buttonClasses()}>
                {STATS_COPY.importCta}
              </Link>
            ) : (
              <Link href={CATALOG_HREF} className={buttonClasses()}>
                {STATS_COPY.catalogCta}
              </Link>
            )
          }
        >
          <p>{hasTracks ? STATS_COPY.emptyBody : STATS_COPY.emptyCatalogBody}</p>
        </EmptyState>
      </Card>
    );
  }

  const comparedIds = new Set(slots.filter(Boolean));
  const available = trackOptions.filter((t) => !comparedIds.has(t.id));
  const compareFull = comparedIds.size >= COMPARE_MAX_TRACKS;

  return (
    <div className="flex flex-col gap-6" aria-busy={pending || undefined}>
      {/* Filters: one row above every chart. */}
      <div className="flex flex-wrap items-end gap-3">
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 text-sm font-medium">{STATS_COPY.metricLabel}</legend>
          <div className="flex gap-1 rounded-full border border-line p-1">
            {STAT_METRICS.map((m) => (
              <button
                key={m.id}
                type="button"
                aria-pressed={m.id === metric}
                onClick={() => setParam(STATS_PARAMS.metric, m.id)}
                className={cn(
                  'h-8 cursor-pointer rounded-full px-3.5 text-sm font-medium transition-colors',
                  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple',
                  m.id === metric ? 'bg-purple-soft text-fg' : 'text-fg-muted hover:text-fg',
                )}
              >
                {m.label}
              </button>
            ))}
          </div>
        </fieldset>
        <SelectField
          label={STATS_COPY.rangeLabel}
          options={STAT_RANGES.map((r) => ({ value: r.id, label: r.label }))}
          value={rangeId}
          onChange={(e) => setParam(STATS_PARAMS.range, e.target.value)}
          className="w-40"
        />
      </div>

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label={STATS_COPY.totalLabel(metricLabel)} value={formatValue(total, format)} />
        <Tile label={STATS_COPY.topPlatform} value={topPlatform ?? STATS_COPY.none} />
        <Tile label={STATS_COPY.topTrack} value={topTrack ?? STATS_COPY.none} />
        {followers !== null ? (
          <Tile label={STATS_COPY.followersLabel} value={formatNumber(followers)} />
        ) : (
          <Tile label={STATS_COPY.trackCount} value={formatNumber(trackCount)} />
        )}
      </dl>

      {total === 0 && <Notice tone="info">{STATS_COPY.noDataInRange}</Notice>}
      {otherCurrencies.length > 0 && (
        <Notice tone="info">{STATS_COPY.otherCurrencies(otherCurrencies.join(', '), currency)}</Notice>
      )}

      {total !== 0 && (
        <>
          <ChartCard title={STATS_COPY.overTimeHeading}>
            <Legend series={overTime.series} />
            <StackedMonthlyBars data={overTime.data} series={overTime.series} format={format} />
            <ChartTable data={overTime.data} series={overTime.series} format={format} />
          </ChartCard>

          <div className="grid gap-6 lg:grid-cols-2">
            <ChartCard title={STATS_COPY.byPlatformHeading}>
              <RankedBars items={byPlatform} format={format} />
            </ChartCard>
            <ChartCard title={STATS_COPY.topTracksHeading}>
              <RankedBars items={topTracks} format={format} />
            </ChartCard>
          </div>
        </>
      )}

      <ChartCard title={STATS_COPY.compareHeading}>
        <p className="text-sm text-fg-muted">{STATS_COPY.compareHint(COMPARE_MAX_TRACKS)}</p>
        <div className="flex flex-wrap items-center gap-2">
          {slots.map((id, slot) =>
            id ? (
              <span key={id} className="inline-flex h-8 items-center gap-2 rounded-full border border-line pr-1 pl-3 text-sm">
                <span aria-hidden className="size-2.5 rounded-full" style={{ backgroundColor: seriesColor(slot) }} />
                {trackOptions.find((t) => t.id === id)?.title}
                <button
                  type="button"
                  onClick={() => setSlots(slots.map((s) => (s === id ? null : s)))}
                  aria-label={STATS_COPY.compareRemove(trackOptions.find((t) => t.id === id)?.title ?? '')}
                  className="inline-flex size-6 cursor-pointer items-center justify-center rounded-full text-fg-muted hover:bg-surface-hover hover:text-fg"
                >
                  <X size={ICON_SIZE.chip} />
                </button>
              </span>
            ) : null,
          )}
          {!compareFull && available.length > 0 && (
            <SelectField
              label={STATS_COPY.compareAdd}
              hideLabel
              value=""
              onChange={(e) => addTrack(e.target.value)}
              options={[
                { value: '', label: STATS_COPY.compareAdd },
                ...available.map((t) => ({ value: t.id, label: STATS_COPY.trackOption(t.title, t.releaseTitle) })),
              ]}
              className="w-64"
            />
          )}
        </div>
        {compare.series.length > 0 ? (
          <>
            <Legend series={compare.series} />
            <MonthlyLines data={compare.data} series={compare.series} format={format} />
            <ChartTable data={compare.data} series={compare.series} format={format} />
          </>
        ) : (
          <p className="text-sm text-fg-subtle">{STATS_COPY.compareEmpty}</p>
        )}
      </ChartCard>

      <p className="text-xs text-fg-subtle">{STATS_COPY.sourcesNote}</p>
    </div>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-card border border-line bg-surface px-4 py-3">
      <dt className="text-xs text-fg-subtle">{label}</dt>
      <dd className="mt-1 truncate text-xl font-semibold" title={value}>
        {value}
      </dd>
    </div>
  );
}

function ChartCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold italic tracking-tight">{title}</h2>
      {children}
    </Card>
  );
}

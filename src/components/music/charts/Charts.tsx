'use client';

import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { STATS_COPY } from '@config/copy';
import { STATS_CHART } from '@config/music';
import { CHART_SERIES_KEYS } from '@config/theme';
import { cn } from '@/lib/cn';
import { formatCompact, formatMoney, formatMonth, formatNumber } from '@/lib/format';
import { cssVarName } from '@/lib/theme/css';

// Charts for the Music Manager. Colors come from the theme's chart slots (config/theme.ts):
// each series keeps a fixed slot (a platform's place in config, a compared track's slot),
// so filters never repaint survivors. Every chart has a legend for 2+ series, a hover
// tooltip, and a table view (some light-mode colors are low contrast).

/** How values are written: plain counts, or money in a currency. Serializable (crosses the server boundary). */
export type ValueFormat = { kind: 'count' } | { kind: 'money'; currency: string };
export type Series = { key: string; label: string; slot: number };
export type MonthRow = { month: string } & Record<string, number | string>;

export const seriesColor = (slot: number) => `var(${cssVarName(CHART_SERIES_KEYS[slot % CHART_SERIES_KEYS.length]!)})`;
const INK_SUBTLE = `var(${cssVarName('fgSubtle')})`;
const GRID = `var(${cssVarName('line')})`;
const SURFACE = `var(${cssVarName('surface')})`;
const HOVER_FILL = `var(${cssVarName('surfaceHover')})`;
const AXIS_FONT_PX = 12;
const AXIS_WIDTH_PX = 56;
const LINE_WIDTH_PX = 2;
const SEGMENT_GAP_PX = 2;
const DOT_RADIUS_PX = 4;
const BAR_RADIUS_PX = 4;

export function formatValue(value: number, format: ValueFormat, compact = false): string {
  if (format.kind === 'money') return formatMoney(value, format.currency);
  return compact ? formatCompact(value) : formatNumber(value);
}

const num = (v: unknown) => (typeof v === 'number' ? v : 0);

/** Color dot + name, used in legends and tooltips. Text stays in text colors. */
function Swatch({ slot }: { slot: number }) {
  return <span aria-hidden className="inline-block size-2.5 shrink-0 rounded-full" style={{ backgroundColor: seriesColor(slot) }} />;
}

export function Legend({ series }: { series: readonly Series[] }) {
  if (series.length < 2) return null;
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-fg-muted">
      {series.map((s) => (
        <li key={s.key} className="flex items-center gap-1.5">
          <Swatch slot={s.slot} />
          {s.label}
        </li>
      ))}
    </ul>
  );
}

/** The parts of Recharts' tooltip state the custom tooltip reads. */
type TooltipState = { active?: boolean; payload?: readonly { payload?: unknown }[]; label?: unknown };
const tooltipState = (p: TooltipState): TooltipState => ({
  active: p.active,
  payload: p.payload,
  label: p.label,
});

function ChartTooltip({
  active,
  payload,
  label,
  series,
  format,
  showTotal,
}: TooltipState & { series: readonly Series[]; format: ValueFormat; showTotal: boolean }) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload as MonthRow | undefined;
  if (!row) return null;
  const items = series.filter((s) => num(row[s.key]) !== 0);
  const total = series.reduce((sum, s) => sum + num(row[s.key]), 0);
  return (
    <div className="min-w-44 rounded-control border border-line bg-surface-raised px-3 py-2 text-xs shadow-lg">
      <p className="mb-1.5 font-semibold text-fg">{formatMonth(String(label ?? row.month), 'long')}</p>
      <ul className="flex flex-col gap-1">
        {[...items].reverse().map((s) => (
          <li key={s.key} className="flex items-center justify-between gap-4 text-fg-muted">
            <span className="flex items-center gap-1.5">
              <Swatch slot={s.slot} />
              {s.label}
            </span>
            <span className="text-fg tabular-nums">{formatValue(num(row[s.key]), format)}</span>
          </li>
        ))}
      </ul>
      {showTotal && items.length > 1 && (
        <p className="mt-1.5 flex justify-between gap-4 border-t border-line pt-1.5 text-fg-muted">
          <span>{STATS_COPY.tableTotal}</span>
          <span className="font-semibold text-fg tabular-nums">{formatValue(total, format)}</span>
        </p>
      )}
    </div>
  );
}

const axisProps = {
  tick: { fill: INK_SUBTLE, fontSize: AXIS_FONT_PX },
  tickLine: false,
  axisLine: { stroke: GRID },
} as const;

/**
 * Monthly bars, stacked by series (e.g. platforms), or side by side with `stacked={false}`
 * (e.g. revenue next to expenses, which don't add up). One series needs no legend.
 */
export function StackedMonthlyBars({
  data,
  series,
  format,
  height = STATS_CHART.heightPx,
  stacked = true,
}: {
  data: MonthRow[];
  series: readonly Series[];
  format: ValueFormat;
  height?: number;
  stacked?: boolean;
}) {
  const last = series.length - 1;
  const topRadius: [number, number, number, number] = [BAR_RADIUS_PX, BAR_RADIUS_PX, 0, 0];
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barGap={stacked ? undefined : SEGMENT_GAP_PX}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="month" tickFormatter={(m: string) => formatMonth(m)} {...axisProps} minTickGap={12} />
        <YAxis
          width={AXIS_WIDTH_PX}
          tickFormatter={(v: number) => formatValue(v, format, true)}
          {...axisProps}
          axisLine={false}
          allowDecimals={false}
        />
        <Tooltip
          cursor={{ fill: HOVER_FILL }}
          content={(props) => <ChartTooltip {...tooltipState(props)} series={series} format={format} showTotal={stacked} />}
        />
        {series.map((s, index) => (
          <Bar
            key={s.key}
            dataKey={s.key}
            name={s.label}
            stackId={stacked ? 'stack' : undefined}
            fill={seriesColor(s.slot)}
            stroke={SURFACE}
            strokeWidth={stacked && series.length > 1 ? SEGMENT_GAP_PX : 0}
            radius={!stacked || index === last ? topRadius : 0}
            isAnimationActive={false}
          />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

/** One line per series over months (track comparison, running totals). `zeroLine` marks 0. */
export function MonthlyLines({
  data,
  series,
  format,
  height = STATS_CHART.heightPx,
  zeroLine = false,
}: {
  data: MonthRow[];
  series: readonly Series[];
  format: ValueFormat;
  height?: number;
  zeroLine?: boolean;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="month" tickFormatter={(m: string) => formatMonth(m)} {...axisProps} minTickGap={12} />
        <YAxis
          width={AXIS_WIDTH_PX}
          tickFormatter={(v: number) => formatValue(v, format, true)}
          {...axisProps}
          axisLine={false}
          allowDecimals={false}
        />
        <Tooltip
          cursor={{ stroke: INK_SUBTLE, strokeDasharray: '3 3' }}
          content={(props) => <ChartTooltip {...tooltipState(props)} series={series} format={format} showTotal={false} />}
        />
        {zeroLine && <ReferenceLine y={0} stroke={INK_SUBTLE} strokeDasharray="4 4" />}
        {series.map((s) => (
          <Line
            key={s.key}
            type="monotone"
            dataKey={s.key}
            name={s.label}
            stroke={seriesColor(s.slot)}
            strokeWidth={LINE_WIDTH_PX}
            dot={false}
            activeDot={{ r: DOT_RADIUS_PX, stroke: SURFACE, strokeWidth: SEGMENT_GAP_PX }}
            isAnimationActive={false}
          />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}

/** Ranked horizontal bars drawn with HTML (labels always visible, so color is never the only cue). */
export function RankedBars({
  items,
  format,
}: {
  items: { key: string; label: string; value: number; slot?: number; href?: string }[];
  format: ValueFormat;
}) {
  const max = Math.max(...items.map((i) => i.value), 0) || 1;
  return (
    <ul className="flex flex-col gap-3">
      {items.map((item) => (
        <li key={item.key} className="flex flex-col gap-1">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate">{item.label}</span>
            <span className="shrink-0 text-fg-muted tabular-nums">{formatValue(item.value, format)}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-surface-raised">
            <div
              className="h-full rounded-full"
              style={{
                width: `${Math.max(0, (item.value / max) * 100)}%`,
                backgroundColor: item.slot === undefined ? `var(${cssVarName('purple')})` : seriesColor(item.slot),
              }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** "Show as table" toggle with a month-by-series table (the accessible view of a chart). */
export function ChartTable({
  data,
  series,
  format,
  firstColumn = STATS_COPY.tableMonth,
}: {
  data: MonthRow[];
  series: readonly Series[];
  format: ValueFormat;
  firstColumn?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="cursor-pointer text-xs font-medium text-fg-muted underline-offset-4 hover:text-fg hover:underline"
      >
        {open ? STATS_COPY.hideTable : STATS_COPY.showTable}
      </button>
      {open && (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-fg-subtle">
              <tr className="border-b border-line">
                <th scope="col" className="py-2 pr-4 font-medium">
                  {firstColumn}
                </th>
                {series.map((s) => (
                  <th key={s.key} scope="col" className="py-2 pr-4 text-right font-medium">
                    {s.label}
                  </th>
                ))}
                {series.length > 1 && (
                  <th scope="col" className="py-2 text-right font-medium">
                    {STATS_COPY.tableTotal}
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {data.map((row) => (
                <tr key={row.month} className="border-b border-line/60">
                  <th scope="row" className="py-1.5 pr-4 font-normal text-fg-muted">
                    {formatMonth(row.month, 'long')}
                  </th>
                  {series.map((s) => (
                    <td key={s.key} className={cn('py-1.5 pr-4 text-right tabular-nums')}>
                      {formatValue(num(row[s.key]), format)}
                    </td>
                  ))}
                  {series.length > 1 && (
                    <td className="py-1.5 text-right font-medium tabular-nums">
                      {formatValue(series.reduce((sum, s) => sum + num(row[s.key]), 0), format)}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

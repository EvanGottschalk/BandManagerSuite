import { STAT_PLATFORMS } from '@config/music';
import { byMonthAndPlatform, totalsByPlatform, type MonthlyCell } from './stats';

// Shapes the stats into chart props (serializable: built on the server, drawn on the client).

export type ChartSeries = { key: string; label: string; slot: number };

/** Monthly rows stacked by platform. Only platforms with data become series; each keeps its config slot. */
export function platformChart(cells: readonly MonthlyCell[], months: readonly string[]) {
  const present = new Set(totalsByPlatform(cells, months).map((t) => t.platform));
  const series: ChartSeries[] = STAT_PLATFORMS.flatMap((p, slot) =>
    present.has(p.id) ? [{ key: p.id, label: p.label, slot }] : [],
  );
  return { data: byMonthAndPlatform(cells, months), series };
}

/** Platform totals as ranked bars, each in its platform color. */
export function platformBars(cells: readonly MonthlyCell[], months: readonly string[]) {
  return totalsByPlatform(cells, months)
    .map((t) => ({
      key: t.platform,
      label: STAT_PLATFORMS.find((p) => p.id === t.platform)?.label ?? t.platform,
      value: t.value,
      slot: STAT_PLATFORMS.findIndex((p) => p.id === t.platform),
    }))
    .sort((a, b) => b.value - a.value);
}

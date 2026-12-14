// Month-grid helpers for calendar views (Gigs now, the Social content calendar later). Pure.

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

/** A valid YYYY-MM month param, else the fallback. */
export function parseMonth(value: string | null | undefined, fallback: string): string {
  return value && MONTH_PATTERN.test(value) ? value : fallback;
}

export type CalendarDay = { date: string; inMonth: boolean };

/** The weeks shown for a month (full weeks, padded with days from the months around it). */
export function monthGrid(month: string, weekStartsOn: 0 | 1): CalendarDay[][] {
  const [year, m] = month.split('-').map(Number) as [number, number];
  const first = new Date(Date.UTC(year, m - 1, 1));
  const daysInMonth = new Date(Date.UTC(year, m, 0)).getUTCDate();
  const lead = (first.getUTCDay() - weekStartsOn + 7) % 7;
  const total = Math.ceil((lead + daysInMonth) / 7) * 7;
  const weeks: CalendarDay[][] = [];
  for (let i = 0; i < total; i++) {
    const d = new Date(Date.UTC(year, m - 1, 1 - lead + i));
    const day = { date: d.toISOString().slice(0, 10), inMonth: d.getUTCMonth() === m - 1 };
    if (i % 7 === 0) weeks.push([]);
    weeks[weeks.length - 1]!.push(day);
  }
  return weeks;
}

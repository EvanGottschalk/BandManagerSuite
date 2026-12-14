// Times for social posts. Posts are stored as moments (UTC); the band picks and sees them in
// their own time zone, so the helpers that build times run in the browser (local time).
// Pure apart from the runtime's time zone, which tests pin.

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const pad = (n: number) => String(n).padStart(2, '0');

/** "YYYY-MM-DD" for a moment, in local time. */
export function localDay(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** "HH:MM" for a moment, in local time. */
export function localClock(date: Date): string {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** The value of a datetime-local input ("YYYY-MM-DDTHH:MM") for a moment. */
export function localInputValue(date: Date): string {
  return `${localDay(date)}T${localClock(date)}`;
}

/** A local day and hour as a moment. */
export function atLocalHour(day: string, hour: number, minute = 0): Date {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d, hour, minute);
}

/** The same local time of day, moved to another day (calendar drag). */
export function moveToDay(moment: Date, day: string): Date | null {
  if (!DAY_PATTERN.test(day)) return null;
  return atLocalHour(day, moment.getHours(), moment.getMinutes());
}

/**
 * Planned times for `count` posts spread evenly over `days` days from `start` (a local day), at
 * `hour` local time. The first post goes out on the start day; with one post, only that day.
 */
export function spreadSlots(start: string, days: number, count: number, hour: number): Date[] {
  if (!DAY_PATTERN.test(start) || count < 1) return [];
  const span = Math.max(1, days);
  return Array.from({ length: count }, (_, i) => {
    const offset = count === 1 ? 0 : Math.round((i * (span - 1)) / (count - 1));
    const date = atLocalHour(start, hour);
    date.setDate(date.getDate() + offset);
    return date;
  });
}

/** Adds days to a "YYYY-MM-DD" day (calendar math in UTC, so no daylight-saving surprises). */
export function shiftDay(day: string, days: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** The 7 days of the week containing `day`. */
export function weekOf(day: string, weekStartsOn: 0 | 1): string[] {
  const d = new Date(`${day}T00:00:00Z`);
  const lead = (d.getUTCDay() - weekStartsOn + 7) % 7;
  const first = shiftDay(day, -lead);
  return Array.from({ length: 7 }, (_, i) => shiftDay(first, i));
}

/** A valid "YYYY-MM-DD" param, else the fallback. */
export function parseDay(value: string | null | undefined, fallback: string): string {
  if (!value || !DAY_PATTERN.test(value)) return fallback;
  const d = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value ? fallback : value;
}

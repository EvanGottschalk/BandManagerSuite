import { BYTE_UNITS } from '@config/copy';
import { COMPACT_NUMBER_FROM, DISPLAY_LOCALE } from '@config/ui_config';

const STEP = 1024;
const SECONDS_PER_MINUTE = 60;

/** 12345 -> "12,345" */
export function formatNumber(value: number): string {
  return new Intl.NumberFormat(DISPLAY_LOCALE, { maximumFractionDigits: 0 }).format(value);
}

/** 12345 -> "12.3K"; small numbers stay exact. */
export function formatCompact(value: number): string {
  if (Math.abs(value) < COMPACT_NUMBER_FROM) return formatNumber(value);
  return new Intl.NumberFormat(DISPLAY_LOCALE, { notation: 'compact', maximumFractionDigits: 1 }).format(value);
}

/** 1234.5, "USD" -> "$1,234.50". `small` keeps tiny amounts readable: 0.0034 -> "$0.0034". */
export function formatMoney(value: number, currency: string, small = false): string {
  try {
    const options: Intl.NumberFormatOptions =
      small && Math.abs(value) > 0 && Math.abs(value) < 1
        ? { style: 'currency', currency, maximumSignificantDigits: 3 }
        : { style: 'currency', currency };
    return new Intl.NumberFormat(DISPLAY_LOCALE, options).format(value);
  } catch {
    // Unknown currency code: show the number and the code.
    return `${value.toFixed(2)} ${currency}`;
  }
}

/** "2026-03" -> "Mar 2026" (short) or "March 2026". */
export function formatMonth(month: string, style: 'short' | 'long' = 'short'): string {
  const [year, m] = month.split('-').map(Number);
  if (!year || !m) return month;
  return new Intl.DateTimeFormat(DISPLAY_LOCALE, { month: style, year: 'numeric', timeZone: 'UTC' }).format(
    new Date(Date.UTC(year, m - 1, 1)),
  );
}

/** A Date (stored as a UTC day) -> "Mar 14, 2026". */
export function formatDay(date: Date): string {
  return new Intl.DateTimeFormat(DISPLAY_LOCALE, { dateStyle: 'medium', timeZone: 'UTC' }).format(date);
}

/** "2026-03-14" -> "Sat" (short) or "Saturday". */
export function formatWeekday(day: string, style: 'short' | 'long' = 'short'): string {
  return new Intl.DateTimeFormat(DISPLAY_LOCALE, { weekday: style, timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`));
}

/** 0 -> "Sun" (short) or "Sunday" (0 = Sunday, like Date.getDay()). */
export function formatWeekdayIndex(index: number, style: 'short' | 'long' = 'short'): string {
  const KNOWN_SUNDAY = Date.UTC(2023, 0, 1);
  const DAY_MS = 24 * 60 * 60 * 1000;
  return new Intl.DateTimeFormat(DISPLAY_LOCALE, { weekday: style, timeZone: 'UTC' }).format(new Date(KNOWN_SUNDAY + index * DAY_MS));
}

/** "2026-03-14" -> "Mar" (short) or "March". */
export function formatMonthName(day: string, style: 'short' | 'long' = 'short'): string {
  return new Intl.DateTimeFormat(DISPLAY_LOCALE, { month: style, timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`));
}

/** "2026-03-14" -> "Saturday, March 14, 2026". */
export function formatLongDay(day: string): string {
  return new Intl.DateTimeFormat(DISPLAY_LOCALE, { dateStyle: 'full', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`));
}

/** "20:30" (venue-local) -> "8:30 PM". Unreadable text comes back as is. */
export function formatClock(time: string): string {
  const [h, m] = time.split(':').map(Number);
  if (h === undefined || m === undefined || Number.isNaN(h) || Number.isNaN(m)) return time;
  return new Intl.DateTimeFormat(DISPLAY_LOCALE, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(
    new Date(Date.UTC(2000, 0, 1, h, m)),
  );
}

/** A moment -> "Mar 14, 2026, 6:02 AM" in the viewer's time zone. */
export function formatDateTime(date: Date): string {
  return new Intl.DateTimeFormat(DISPLAY_LOCALE, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

/** 225 -> "3:45" */
export function formatDuration(seconds: number): string {
  const minutes = Math.floor(seconds / SECONDS_PER_MINUTE);
  return `${minutes}:${String(seconds % SECONDS_PER_MINUTE).padStart(2, '0')}`;
}

/** "3:45" -> 225, "1:02:03" -> 3723, "200" -> 200 seconds; null if unreadable. */
export function parseDuration(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d+(?::[0-5]?\d){0,2}$/.test(trimmed)) return null;
  return trimmed.split(':').reduce((total, part) => total * SECONDS_PER_MINUTE + Number(part), 0);
}

/** 1536 -> "1.5 KB", 25 * 1024 * 1024 -> "25 MB". */
export function formatBytes(bytes: number): string {
  let value = Math.max(0, bytes);
  let unit = 0;
  while (value >= STEP && unit < BYTE_UNITS.length - 1) {
    value /= STEP;
    unit++;
  }
  const rounded = value >= 10 || unit === 0 ? Math.round(value) : Math.round(value * 10) / 10;
  return `${rounded} ${BYTE_UNITS[unit]}`;
}

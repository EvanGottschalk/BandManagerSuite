import { IMPORT_REVENUE_CATEGORY } from '@config/finance';
import type { StatRow } from '@/lib/music/importer';
import { round2 } from './summary';

// Turns a royalty or sales report (already normalized by the stats importer) into revenue
// entries for the ledger: one per month, store, release, category, and currency. Pure.

export type RevenueDraft = {
  externalKey: string; // Same report period and store → same key, so re-importing replaces it
  month: string; // YYYY-MM
  platform: string;
  category: string;
  releaseId: string | null;
  currency: string;
  amount: number;
  lines: number; // Report rows added into this entry
};

export function royaltyDrafts(
  rows: readonly StatRow[],
  source: string,
  releaseFor: (row: StatRow) => string | null,
  fallbackCurrency: string,
): RevenueDraft[] {
  const drafts = new Map<string, RevenueDraft>();
  for (const row of rows) {
    if (row.revenue === null || row.revenue === 0) continue;
    const month = row.date.slice(0, 7);
    const category = row.sales !== null && row.streams === null ? IMPORT_REVENUE_CATEGORY.sales : IMPORT_REVENUE_CATEGORY.streams;
    const releaseId = releaseFor(row);
    const currency = row.currency ?? fallbackCurrency;
    const externalKey = ['import', source, month, row.platform, releaseId ?? '-', category, currency].join('|');
    const existing = drafts.get(externalKey);
    if (existing) {
      existing.amount += row.revenue;
      existing.lines += row.lines;
    } else {
      drafts.set(externalKey, {
        externalKey,
        month,
        platform: row.platform,
        category,
        releaseId,
        currency,
        amount: row.revenue,
        lines: row.lines,
      });
    }
  }
  return [...drafts.values()]
    .map((d) => ({ ...d, amount: round2(d.amount) }))
    .filter((d) => d.amount !== 0)
    .sort((a, b) => a.month.localeCompare(b.month) || a.platform.localeCompare(b.platform));
}

/** Last day of a month (YYYY-MM-DD), but never after `today`: the date used for its exchange rate. */
export function rateDateFor(month: string, today: string): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  return last < today ? last : today;
}

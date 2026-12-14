import { describe, expect, it } from 'vitest';
import { IMPORT_COPY, LEDGER_COPY } from '@config/copy';
import { MAX_CHART_MONTHS, PROJECTION_FIELDS, TRANSACTION_CATEGORIES } from '@config/finance';
import { linkablePages } from '@/lib/ai/pages';
import { addMonths, defaultAssumptions, runProjection, sanitizeAssumptions, type ProjectionAssumptions } from '@/lib/finance/projection';
import { rateDateFor, royaltyDrafts } from '@/lib/finance/royalties';
import { monthlyAverage, monthStart, rangeMonths, summarizeMoney, type MoneyInput } from '@/lib/finance/summary';
import type { StatRow } from '@/lib/music/importer';
import { renderFinance } from '@/server/ai/chat/context';
import { apiToolsFor, getTool, inputSchemaFor, needsConfirmation } from '@/server/ai/tools';
import { parseMoneyInput, transactionFormSchema } from '@/server/finance/schema';

/** Every assumption at 0 except the ones given (makes hand calculations easy). */
function zeroed(overrides: Partial<ProjectionAssumptions>): ProjectionAssumptions {
  const zero = Object.fromEntries(PROJECTION_FIELDS.map((f) => [f.id, 0])) as ProjectionAssumptions;
  return { ...zero, costPerFan: 1, months: 12, ...overrides };
}

describe('projection model', () => {
  it('grows listeners organically and from ads, and pays per stream', () => {
    const a = zeroed({ months: 2, startingFans: 1000, fanGrowthPct: 10, adSpend: 100, costPerFan: 2, streamsPerFan: 10, payoutPerStream: 0.004 });
    const r = runProjection(a, '2026-12');
    expect(r.months[0]!.month).toBe('2027-01');
    expect(r.months[0]!.fans).toBeCloseTo(1150); // 1000 × 1.1 + 100 ÷ 2
    expect(r.months[0]!.streamingRevenue).toBeCloseTo(46); // 11,500 streams × 0.004
    expect(r.months[0]!.net).toBeCloseTo(-54);
    expect(r.months[1]!.fans).toBeCloseTo(1315);
    expect(r.breakEvenMonth).toBeNull();
    expect(r.firstProfitableMonth).toBeNull();
  });

  it('adds gig tickets, merch, and their costs', () => {
    const a = zeroed({
      months: 1,
      gigsPerMonth: 2,
      capacity: 100,
      sellThroughPct: 50,
      ticketPrice: 10,
      doorSharePct: 50,
      merchAttachPct: 10,
      merchSpend: 20,
      merchCostPct: 50,
      costPerGig: 50,
    });
    const m = runProjection(a, '2026-12').months[0]!;
    expect(m.ticketRevenue).toBeCloseTo(500); // 100 people × $10 × 50%
    expect(m.merchRevenue).toBeCloseTo(200); // 10 buyers × $20
    expect(m.costs).toBeCloseTo(200); // 2 gigs × $50 + merch cost $100
    expect(m.net).toBeCloseTo(500);
  });

  it('finds the break-even month after one-time costs', () => {
    const a = zeroed({ months: 6, upfrontCosts: 1000, gigsPerMonth: 1, capacity: 100, sellThroughPct: 100, ticketPrice: 3, doorSharePct: 100 });
    const r = runProjection(a, '2026-12'); // +300 a month, −1000 in month 1
    expect(r.months.map((m) => m.cumulative)).toEqual([-700, -400, -100, 200, 500, 800]);
    expect(r.breakEvenMonth).toBe(4);
    expect(r.firstProfitableMonth).toBe(2);
    expect(r.totalNet).toBe(800);
  });

  it('sanitizes saved or AI-provided assumptions', () => {
    const defaults = defaultAssumptions();
    const a = sanitizeAssumptions({ fanGrowthPct: 999, startingFans: '250', months: 7.6, ticketPrice: 'abc', unknown: 5 });
    expect(a.fanGrowthPct).toBe(PROJECTION_FIELDS.find((f) => f.id === 'fanGrowthPct')!.max);
    expect(a.startingFans).toBe(250);
    expect(a.months).toBe(8);
    expect(a.ticketPrice).toBe(defaults.ticketPrice);
    expect(sanitizeAssumptions(null)).toEqual(defaults);
    expect(sanitizeAssumptions({}, { ...defaults, adSpend: 50 }).adSpend).toBe(50);
  });

  it('has defaults inside every field’s range', () => {
    for (const f of PROJECTION_FIELDS) {
      expect(f.default).toBeGreaterThanOrEqual(f.min);
      expect(f.default).toBeLessThanOrEqual(f.max);
    }
  });

  it('adds months across years', () => {
    expect(addMonths('2026-11', 3)).toBe('2027-02');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
  });
});

describe('money summary', () => {
  const rows: MoneyInput[] = [
    { kind: 'revenue', category: 'streaming', date: '2026-10-01', amount: 40, releaseId: 'r1' },
    { kind: 'revenue', category: 'gigs', date: '2026-11-12', amount: 300, releaseId: null, gigId: 'g1' },
    { kind: 'expense', category: 'recording', date: '2026-10-05', amount: 500, releaseId: 'r1' },
    { kind: 'expense', category: 'ads', date: '2026-11-20', amount: 60.55, releaseId: null },
    { kind: 'expense', category: 'ads', date: '2026-12-01', amount: 40, releaseId: null },
    { kind: 'revenue', category: 'streaming', date: '2025-01-01', amount: 999, releaseId: 'r1' }, // Outside the range
  ];
  const months = ['2026-10', '2026-11', '2026-12'];

  it('totals by month, category, and release', () => {
    const s = summarizeMoney(rows, months);
    expect(s.count).toBe(5);
    expect(s.revenue).toBe(340);
    expect(s.expenses).toBe(600.55);
    expect(s.net).toBe(-260.55);
    expect(s.byMonth.map((m) => m.net)).toEqual([-460, 239.45, -40]);
    expect(s.byMonth.map((m) => m.cumulative)).toEqual([-460, -220.55, -260.55]);
    expect(s.byCategory.expense.map((c) => c.id)).toEqual(['recording', 'ads']);
    expect(s.byCategory.expense[1]!.label).toBe('Ads & promotion');
    expect(s.byRelease).toEqual([{ releaseId: 'r1', value: 40 }]); // Revenue only
    expect(s.byGig).toEqual([{ gigId: 'g1', value: 300 }]);
  });

  it('averages one kind per month, optionally by category', () => {
    expect(monthlyAverage(rows, months, 'expense')).toBe(200.18);
    expect(monthlyAverage(rows, months, 'expense', (c) => c !== 'ads')).toBe(166.67);
    expect(monthlyAverage(rows, [], 'expense')).toBe(0);
  });

  it('turns a range into months', () => {
    const now = new Date(Date.UTC(2026, 11, 10));
    expect(rangeMonths('3m', null, now)).toEqual(['2026-10', '2026-11', '2026-12']);
    expect(rangeMonths('all', '2026-08-15', now)).toEqual(['2026-08', '2026-09', '2026-10', '2026-11', '2026-12']);
    expect(rangeMonths('all', null, now)).toEqual(['2026-12']);
    expect(rangeMonths('all', '1990-01-01', now)).toHaveLength(MAX_CHART_MONTHS);
    expect(monthStart(['2026-10', '2026-11'])).toBe('2026-10-01');
  });
});

describe('royalty reports → revenue entries', () => {
  const row = (over: Partial<StatRow>): StatRow => ({
    key: 'k',
    title: 'Song',
    isrc: null,
    platform: 'spotify',
    granularity: 'month',
    date: '2026-03-01',
    streams: 100,
    sales: null,
    revenue: 0.4,
    currency: 'USD',
    lines: 1,
    ...over,
  });

  it('groups by month, store, release, category, and currency', () => {
    const drafts = royaltyDrafts(
      [
        row({ title: 'A' }),
        row({ title: 'B', revenue: 0.6 }),
        row({ title: 'C', revenue: 1 }), // No release
        row({ platform: 'apple_music', streams: null, sales: 2, revenue: 1.98 }),
        row({ date: '2026-04-01', revenue: 0.25 }),
        row({ revenue: null }), // No earnings
        row({ revenue: 2, currency: 'EUR' }),
      ],
      'distrokid',
      (r) => (r.title === 'C' ? null : 'rel1'),
      'USD',
    );
    expect(drafts).toHaveLength(5);
    const march = drafts.find((d) => d.month === '2026-03' && d.platform === 'spotify' && d.releaseId === 'rel1' && d.currency === 'USD')!;
    expect(march.amount).toBe(1);
    expect(march.category).toBe('streaming');
    expect(march.lines).toBe(2);
    expect(drafts.find((d) => d.platform === 'apple_music')!.category).toBe('sales');
    expect(drafts.find((d) => d.currency === 'EUR')!.amount).toBe(2);
    expect(march.externalKey).toBe('import|distrokid|2026-03|spotify|rel1|streaming|USD');
  });

  it('uses the report’s fallback currency when rows have none', () => {
    const [d] = royaltyDrafts([row({ currency: null })], 'bandcamp', () => null, 'GBP');
    expect(d!.currency).toBe('GBP');
  });

  it('dates exchange rates at month end, never in the future', () => {
    expect(rateDateFor('2028-02', '2028-12-01')).toBe('2028-02-29');
    expect(rateDateFor('2026-12', '2026-12-10')).toBe('2026-12-10');
  });
});

describe('ledger form', () => {
  const valid = {
    kind: 'expense',
    category: 'recording',
    date: '2026-11-03',
    amount: '$1,250.505',
    currency: 'USD',
    rate: '',
    description: ' Studio day ',
    payee: '',
    notes: '',
    releaseId: '',
    gigId: '',
  };

  it('parses money and optional fields', () => {
    const parsed = transactionFormSchema.parse(valid);
    expect(parsed.amount).toBe(1250.51);
    expect(parsed.rate).toBeNull();
    expect(parsed.description).toBe('Studio day');
    expect(parsed.payee).toBeNull();
    expect(parsed.releaseId).toBeNull();
    expect(parsed.gigId).toBeNull();
    expect(transactionFormSchema.parse({ ...valid, gigId: 'g1' }).gigId).toBe('g1');
  });

  it('rejects a category from the other kind, bad amounts, dates, and rates', () => {
    expect(transactionFormSchema.safeParse({ ...valid, kind: 'revenue' }).success).toBe(false);
    expect(transactionFormSchema.safeParse({ ...valid, amount: '0' }).success).toBe(false);
    expect(transactionFormSchema.safeParse({ ...valid, amount: 'ten' }).success).toBe(false);
    expect(transactionFormSchema.safeParse({ ...valid, date: '2026-13-01' }).success).toBe(false);
    expect(transactionFormSchema.safeParse({ ...valid, currency: 'EUR', rate: '-1' }).success).toBe(false);
    expect(transactionFormSchema.parse({ ...valid, currency: 'EUR', rate: '1.0864' }).rate).toBe(1.0864);
  });

  it('reads typed amounts', () => {
    expect(parseMoneyInput('€ 12.50')).toBe(12.5);
    expect(parseMoneyInput('1,000')).toBe(1000);
    expect(parseMoneyInput('')).toBeNaN();
  });

  it('has unique category ids per kind', () => {
    for (const list of Object.values(TRANSACTION_CATEGORIES)) {
      expect(new Set(list.map((c) => c.id)).size).toBe(list.length);
    }
  });

  it('words import results and imported entries', () => {
    expect(IMPORT_COPY.done(3, 0)).toBe('Saved 3 rows of song numbers.');
    expect(IMPORT_COPY.done(0, 1)).toBe('Saved 1 revenue entry.');
    expect(IMPORT_COPY.done(2, 4)).toBe('Saved 2 rows of song numbers and 4 revenue entries.');
    expect(LEDGER_COPY.importedDescription('DistroKid', 'Spotify', 'March 2026', null)).toBe('DistroKid · Spotify · March 2026');
  });
});

describe('Band Manager finance tools and context', () => {
  it('registers the tools; adding an entry needs confirmation', () => {
    expect(getTool('get_financial_summary')?.kind).toBe('read');
    expect(getTool('run_projection')?.kind).toBe('read');
    expect(needsConfirmation('add_transaction')).toBe(true);
    expect(apiToolsFor(['run_projection', 'add_transaction'])).toHaveLength(2);
    const schema = inputSchemaFor(getTool('run_projection')!);
    expect(JSON.stringify(schema)).toContain('fanGrowthPct');
  });

  it('validates add_transaction input', () => {
    const tool = getTool('add_transaction')!;
    const input = { kind: 'expense', category: 'ads', amount: 40, date: '2026-12-01', description: 'Instagram ads' };
    expect(tool.schema.safeParse(input).success).toBe(true);
    expect(tool.schema.safeParse({ ...input, amount: -5 }).success).toBe(false);
    expect(tool.schema.safeParse({ ...input, date: '2026-02-31x' }).success).toBe(false);
  });

  it('links to the finance tabs', () => {
    const ids = linkablePages().map((p) => p.id);
    expect(ids).toEqual(expect.arrayContaining(['finance', 'finance_ledger', 'finance_projections', 'finance_import']));
  });

  it('renders the money context', () => {
    const text = renderFinance({
      months: 12,
      currency: 'USD',
      count: 14,
      firstDate: '2026-02-01',
      totals: { revenue: 820, expenses: 1340.5, net: -520.5 },
      topCosts: [{ label: 'Recording', value: 900 }],
      scenarios: ['Summer tour'],
    });
    expect(text).toContain('14 entries in the ledger, since 2026-02-01');
    expect(text).toContain('820 revenue, 1340.5 expenses, -520.5 net (USD)');
    expect(text).toContain('- Recording: 900');
    expect(text).toContain('Summer tour');
    expect(text).toContain('mixing_mastering');
    const empty = renderFinance({ months: 12, currency: 'USD', count: 0, firstDate: null, totals: { revenue: 0, expenses: 0, net: 0 }, topCosts: [], scenarios: [] });
    expect(empty).toContain('No ledger entries yet.');
  });
});

// Costs & Revenue: tabs, transaction categories, currencies, ledger limits, dashboard ranges,
// and the Projections tool's inputs and defaults.
// Interface text for these screens lives in config/copy.ts (FINANCE_COPY, LEDGER_COPY, ...).
import type { TransactionKind } from '@/generated/prisma/enums';
import { DEFAULT_CURRENCY } from './music';

// Section sub-pages, shown as tabs under the page header.
export const FINANCE_TABS = [
  { id: 'overview', label: 'Overview', href: '/finance' },
  { id: 'ledger', label: 'Ledger', href: '/finance/ledger' },
  { id: 'projections', label: 'Projections', href: '/finance/projections' },
  { id: 'import', label: 'Import', href: '/finance/import' },
] as const;

export type FinanceTabId = (typeof FINANCE_TABS)[number]['id'];

export const TRANSACTION_KINDS: readonly { id: TransactionKind; label: string; plural: string }[] = [
  { id: 'expense', label: 'Expense', plural: 'Expenses' },
  { id: 'revenue', label: 'Revenue', plural: 'Revenue' },
];

// Categories per kind, in display order. Ids are stored on each transaction, so rename
// labels freely but keep ids stable. The last one of each kind is the catch-all.
export const TRANSACTION_CATEGORIES: Record<TransactionKind, readonly { id: string; label: string }[]> = {
  expense: [
    { id: 'recording', label: 'Recording' },
    { id: 'mixing_mastering', label: 'Mixing & mastering' },
    { id: 'distribution', label: 'Distribution & fees' },
    { id: 'artwork_video', label: 'Artwork, photos & video' },
    { id: 'merch', label: 'Merch stock' },
    { id: 'ads', label: 'Ads & promotion' },
    { id: 'pr', label: 'PR & pitching' },
    { id: 'travel', label: 'Travel & lodging' },
    { id: 'gear', label: 'Gear & instruments' },
    { id: 'rehearsal', label: 'Rehearsal space' },
    { id: 'software', label: 'Software & subscriptions' },
    { id: 'crew', label: 'Crew & session players' },
    { id: 'other_expense', label: 'Other' },
  ],
  revenue: [
    { id: 'streaming', label: 'Streaming' },
    { id: 'sales', label: 'Downloads & physical sales' },
    { id: 'merch', label: 'Merch' },
    { id: 'gigs', label: 'Gigs' },
    { id: 'licensing', label: 'Licensing & sync' },
    { id: 'publishing', label: 'Publishing royalties' },
    { id: 'fan_support', label: 'Fan support & crowdfunding' },
    { id: 'grants', label: 'Grants' },
    { id: 'other_revenue', label: 'Other' },
  ],
};

// Category used for ad spend (the Projections "Use my numbers" button reads it separately).
export const ADS_CATEGORY_ID = 'ads';
// Categories imported report rows land in: streams → streaming, downloads/Bandcamp → sales.
export const IMPORT_REVENUE_CATEGORY = { streams: 'streaming', sales: 'sales' } as const;

// Report types offered on Costs & Revenue → Import (those with earnings; config/music.ts IMPORT_PRESETS).
export const FINANCE_IMPORT_PRESET_IDS = ['distrokid', 'bandcamp', 'generic'] as const;

// Every total is in this currency. Entries in other currencies are converted when saved.
export const BASE_CURRENCY = DEFAULT_CURRENCY;

// Currencies offered in the ledger form (ISO 4217). The exchange-rate service supports these.
export const CURRENCIES = [
  'USD', 'EUR', 'GBP', 'CAD', 'AUD', 'NZD', 'JPY', 'CHF', 'SEK', 'NOK', 'DKK', 'PLN', 'CZK',
  'HUF', 'MXN', 'BRL', 'ZAR', 'INR', 'KRW', 'SGD', 'HKD', 'ISK',
] as const;

// Exchange rates: Frankfurter (free, no key, central-bank reference rates).
// GET {baseUrl}/{from}/{to}?date=YYYY-MM-DD → { date, base, quote, rate }
export const EXCHANGE_RATE_API = {
  baseUrl: 'https://api.frankfurter.dev/v2/rate',
  timeoutMs: 6000,
  // Historical rates never change, so cache them for a long time (seconds).
  cacheSeconds: 60 * 60 * 24 * 30,
} as const;

// Ledger form and list.
export const TRANSACTION_LIMITS = {
  descriptionMaxLength: 200,
  payeeMaxLength: 120,
  notesMaxLength: 1000,
  maxAmount: 10_000_000, // Per entry
  maxTransactions: 20_000, // Per band
  rateMaxDecimals: 8,
} as const;

export const LEDGER_PAGE_SIZE = 50;

// Query parameters on the Ledger tab (/finance/ledger?kind=expense&category=ads&range=12m&q=van&page=2).
export const LEDGER_PARAMS = {
  kind: 'kind',
  category: 'category',
  release: 'release',
  gig: 'gig',
  range: 'range',
  query: 'q',
  page: 'page',
} as const;

// Periods for the Overview and the Ledger filter (whole months, counting the current one).
// `months: null` = everything.
export const FINANCE_RANGES = [
  { id: '3m', label: '3 months', months: 3 },
  { id: '6m', label: '6 months', months: 6 },
  { id: '12m', label: '12 months', months: 12 },
  { id: '24m', label: '2 years', months: 24 },
  { id: 'all', label: 'All time', months: null },
] as const;

export type FinanceRangeId = (typeof FINANCE_RANGES)[number]['id'];
export const DEFAULT_FINANCE_RANGE: FinanceRangeId = '12m';
// The ledger shows everything until a period is picked.
export const LEDGER_DEFAULT_RANGE: FinanceRangeId = 'all';
export const LEDGER_SEARCH_MAX_CHARS = 100;
export const OVERVIEW_PARAMS = { range: 'range' } as const;
// "All time" charts start at the first entry but never show more months than this.
export const MAX_CHART_MONTHS = 60;

// Chart color slots (config/theme.ts chart1..8). Revenue and expenses keep their colors everywhere.
export const FINANCE_CHART_SLOTS = {
  revenue: 2,
  expense: 1,
  net: 0,
  // Projections: the scenario being edited, then compared scenarios take the next slots.
  currentScenario: 0,
  // Projections revenue mix (consecutive slots, so neighbours are color-blind safe).
  mix: { streaming: 3, tickets: 4, merch: 5 },
} as const;
export const FINANCE_CHART = {
  heightPx: 280,
  topCategories: 8,
  topReleases: 10,
  topGigs: 10,
} as const;

// ---------------------------------------------------------------------------
// Projections
// ---------------------------------------------------------------------------

export type ProjectionFieldId =
  | 'months'
  | 'startingFans'
  | 'fanGrowthPct'
  | 'adSpend'
  | 'costPerFan'
  | 'streamsPerFan'
  | 'payoutPerStream'
  | 'gigsPerMonth'
  | 'capacity'
  | 'sellThroughPct'
  | 'ticketPrice'
  | 'doorSharePct'
  | 'costPerGig'
  | 'merchAttachPct'
  | 'merchSpend'
  | 'merchCostPct'
  | 'fixedCosts'
  | 'upfrontCosts';

export type ProjectionField = {
  id: ProjectionFieldId;
  label: string;
  hint: string;
  min: number;
  max: number;
  step: number;
  default: number;
  format: 'count' | 'money' | 'percent' | 'decimal';
};

// Inputs, grouped as shown on the page. Defaults are a small independent band's starting point.
export const PROJECTION_GROUPS: readonly { id: string; label: string; fields: readonly ProjectionField[] }[] = [
  {
    id: 'fans',
    label: 'Fans',
    fields: [
      { id: 'startingFans', label: 'Monthly listeners now', hint: 'People who listen in a month.', min: 0, max: 1_000_000, step: 50, default: 500, format: 'count' },
      { id: 'fanGrowthPct', label: 'Organic growth per month', hint: 'From releases, word of mouth, and shows.', min: -20, max: 50, step: 0.5, default: 4, format: 'percent' },
      { id: 'adSpend', label: 'Ad spend per month', hint: 'Paid promotion budget.', min: 0, max: 50_000, step: 10, default: 0, format: 'money' },
      { id: 'costPerFan', label: 'Ad cost per new listener', hint: 'What one new monthly listener costs in ads.', min: 0.05, max: 50, step: 0.05, default: 1.5, format: 'money' },
    ],
  },
  {
    id: 'streaming',
    label: 'Streaming',
    fields: [
      { id: 'streamsPerFan', label: 'Streams per listener per month', hint: 'Your streams ÷ monthly listeners.', min: 0, max: 100, step: 0.5, default: 6, format: 'decimal' },
      { id: 'payoutPerStream', label: 'Payout per stream', hint: 'Your earnings ÷ streams, after the distributor.', min: 0, max: 0.05, step: 0.0005, default: 0.003, format: 'money' },
    ],
  },
  {
    id: 'live',
    label: 'Live',
    fields: [
      { id: 'gigsPerMonth', label: 'Gigs per month', hint: '', min: 0, max: 30, step: 0.5, default: 1, format: 'decimal' },
      { id: 'capacity', label: 'Typical venue capacity', hint: '', min: 0, max: 20_000, step: 10, default: 120, format: 'count' },
      { id: 'sellThroughPct', label: 'Tickets sold', hint: 'Share of capacity.', min: 0, max: 100, step: 1, default: 50, format: 'percent' },
      { id: 'ticketPrice', label: 'Ticket price', hint: '', min: 0, max: 500, step: 1, default: 15, format: 'money' },
      { id: 'doorSharePct', label: 'Your share of ticket sales', hint: 'After the venue’s cut.', min: 0, max: 100, step: 1, default: 70, format: 'percent' },
      { id: 'costPerGig', label: 'Costs per gig', hint: 'Travel, food, crew.', min: 0, max: 50_000, step: 10, default: 100, format: 'money' },
    ],
  },
  {
    id: 'merch',
    label: 'Merch (at shows)',
    fields: [
      { id: 'merchAttachPct', label: 'Fans who buy merch', hint: 'Share of people at each show.', min: 0, max: 100, step: 1, default: 10, format: 'percent' },
      { id: 'merchSpend', label: 'Average merch order', hint: '', min: 0, max: 500, step: 1, default: 25, format: 'money' },
      { id: 'merchCostPct', label: 'Merch cost', hint: 'Share of the price that goes to making it.', min: 0, max: 100, step: 1, default: 40, format: 'percent' },
    ],
  },
  {
    id: 'costs',
    label: 'Other costs',
    fields: [
      { id: 'fixedCosts', label: 'Fixed costs per month', hint: 'Rehearsal, software, insurance.', min: 0, max: 100_000, step: 10, default: 100, format: 'money' },
      { id: 'upfrontCosts', label: 'One-time costs now', hint: 'Recording a release, a van, new gear.', min: 0, max: 1_000_000, step: 50, default: 0, format: 'money' },
      { id: 'months', label: 'Months to project', hint: '', min: 3, max: 60, step: 1, default: 24, format: 'count' },
    ],
  },
];

export const PROJECTION_FIELDS: readonly ProjectionField[] = PROJECTION_GROUPS.flatMap((g) => g.fields);

export const PROJECTION_LIMITS = {
  nameMaxLength: 80,
  maxScenarios: 30, // Saved per band
  compareMax: 4, // Scenarios on the comparison chart, besides the one being edited
  // "Use my numbers" looks at this many recent full months of data.
  baselineMonths: 6,
} as const;

// "Use my numbers" (src/server/finance/baseline.ts).
export const PROJECTION_BASELINE = {
  // Expense categories the projection models on its own (ads, gig costs, merch stock), so
  // they're left out of "fixed costs".
  separateExpenseCategories: [ADS_CATEGORY_ID, 'travel', 'merch', 'crew'],
  // Below this many streams, revenue ÷ streams is too noisy to use as the payout.
  minStreamsForPayout: 1000,
  // Platforms whose revenue isn't stream payouts.
  nonStreamingPlatforms: ['bandcamp'],
} as const;

// Months of the projection shown in the table (the chart shows all).
export const PROJECTION_TABLE_MONTHS = [1, 3, 6, 12, 24, 36, 48, 60] as const;

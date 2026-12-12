// Music Manager: tabs, release types, stat platforms and sources, CSV import presets, and limits.
// Interface text for these screens lives in config/copy.ts (MUSIC_COPY, RELEASE_COPY, ...).
// Spotify API settings: config/integrations.ts.
import type { ReleaseType, StatGranularity, StatSource } from '@/generated/prisma/enums';

// Release detail pages live under this path: /music/releases/<id>.
export const RELEASE_ROUTE_PREFIX = '/music/releases';

// Sub-pages of the Music Manager, shown as tabs under the page header.
// `activeUnder` keeps a tab highlighted on child pages (a release page sits under Catalog).
export const MUSIC_TABS = [
  { id: 'catalog', label: 'Catalog', href: '/music', activeUnder: RELEASE_ROUTE_PREFIX },
  { id: 'stats', label: 'Stats', href: '/music/stats' },
  { id: 'import', label: 'Import', href: '/music/import' },
  { id: 'spotify', label: 'Spotify', href: '/music/spotify' },
] as const;

export type MusicTabId = (typeof MUSIC_TABS)[number]['id'];

// Release types, in display order.
export const RELEASE_TYPES: readonly { id: ReleaseType; label: string }[] = [
  { id: 'single', label: 'Single' },
  { id: 'ep', label: 'EP' },
  { id: 'album', label: 'Album' },
  { id: 'compilation', label: 'Compilation' },
];

// Validation limits for release and track forms (src/server/music/schema.ts).
export const RELEASE_FORM_LIMITS = {
  titleMaxLength: 200,
  labelMaxLength: 120,
  notesMaxLength: 2000,
  maxReleases: 300,
} as const;

export const TRACK_FORM_LIMITS = {
  titleMaxLength: 200,
  maxTracksPerRelease: 60,
  maxTracks: 1500, // Per band, including tracks with no release
  maxDurationSec: 60 * 60 * 3,
} as const;

// Code formats. ISRC: CC-XXX-YY-NNNNN (hyphens optional, stored without). UPC/EAN: 12–14 digits.
export const ISRC_PATTERN = /^[A-Z]{2}[A-Z0-9]{3}\d{7}$/;
export const UPC_PATTERN = /^\d{12,14}$/;

// Where a track's numbers can come from. The order is also the chart color order (one fixed
// color per platform, config/theme.ts chart1..chart8), so keep it at 8 entries or fewer.
export const STAT_PLATFORMS = [
  { id: 'spotify', label: 'Spotify' },
  { id: 'apple_music', label: 'Apple Music' },
  { id: 'youtube', label: 'YouTube' },
  { id: 'amazon_music', label: 'Amazon Music' },
  { id: 'bandcamp', label: 'Bandcamp' },
  { id: 'tidal', label: 'Tidal' },
  { id: 'deezer', label: 'Deezer' },
  { id: 'other', label: 'Other' },
] as const;

export type StatPlatformId = (typeof STAT_PLATFORMS)[number]['id'];
export const FALLBACK_STAT_PLATFORM: StatPlatformId = 'other';

// Store names in sales reports (DistroKid "Store", generic "platform" columns) → platform.
// `match` is compared against the store name lowercased with everything but a–z/0–9 removed;
// the first entry it contains wins. `units` says whether that store's quantity is streams or sales.
export const STORE_ALIASES: readonly { match: string; platform: StatPlatformId; units: 'streams' | 'sales' }[] = [
  { match: 'itunes', platform: 'apple_music', units: 'sales' },
  { match: 'applemusic', platform: 'apple_music', units: 'streams' },
  { match: 'apple', platform: 'apple_music', units: 'streams' },
  { match: 'spotify', platform: 'spotify', units: 'streams' },
  { match: 'youtube', platform: 'youtube', units: 'streams' },
  { match: 'amazon', platform: 'amazon_music', units: 'streams' },
  { match: 'bandcamp', platform: 'bandcamp', units: 'sales' },
  { match: 'tidal', platform: 'tidal', units: 'streams' },
  { match: 'deezer', platform: 'deezer', units: 'streams' },
];

// Stat sources. When two sources report the same track, platform, and month, the one with the
// higher priority is shown (so a DistroKid report and a Spotify for Artists export of the same
// streams are not added together).
export const STAT_SOURCES: Record<StatSource, { label: string; priority: number }> = {
  manual: { label: 'Entered by hand', priority: 60 },
  spotify_for_artists: { label: 'Spotify for Artists', priority: 50 },
  distrokid: { label: 'DistroKid', priority: 40 },
  bandcamp: { label: 'Bandcamp', priority: 40 },
  csv: { label: 'CSV import', priority: 30 },
  spotify_api: { label: 'Spotify sync', priority: 10 },
};

// Numbers that are added up over time (charts, totals). Popularity is a level, shown separately.
export const STAT_METRICS = [
  { id: 'streams', label: 'Streams' },
  { id: 'sales', label: 'Sales' },
  { id: 'revenue', label: 'Revenue' },
] as const;

export type StatMetricId = (typeof STAT_METRICS)[number]['id'];
export const DEFAULT_STAT_METRIC: StatMetricId = 'streams';

// Time ranges on the Stats tab (whole months, counting the current one).
export const STAT_RANGES = [
  { id: '3m', label: '3 months', months: 3 },
  { id: '6m', label: '6 months', months: 6 },
  { id: '12m', label: '12 months', months: 12 },
  { id: '24m', label: '2 years', months: 24 },
] as const;

export type StatRangeId = (typeof STAT_RANGES)[number]['id'];
export const DEFAULT_STAT_RANGE: StatRangeId = '12m';

// Currency assumed for revenue when a file doesn't say. Song-stat totals only add up rows in this
// currency; other currencies are listed separately. It is also the Costs & Revenue base currency
// (config/finance.ts), where other currencies are converted.
export const DEFAULT_CURRENCY = 'USD';

// Query parameters on the Stats tab (/music/stats?metric=streams&range=12m&tracks=a,b).
export const STATS_PARAMS = { metric: 'metric', range: 'range', tracks: 'tracks' } as const;

// Track comparison on the Stats tab: at most this many lines (one per chart color).
export const COMPARE_MAX_TRACKS = 8;
// Separator between track ids in the ?tracks= query (empty slots keep each track's color).
export const COMPARE_PARAM_SEPARATOR = ',';

// Stats tab and release page chart sizing.
export const STATS_CHART = {
  heightPx: 280,
  compactHeightPx: 200,
  topTracks: 10, // Rows in "Top tracks"
} as const;

// ---------------------------------------------------------------------------
// CSV import
// ---------------------------------------------------------------------------

export const IMPORT_LIMITS = {
  maxFileBytes: 50 * 1024 * 1024, // Read in the browser
  // The browser sends only the columns in use. Vercel caps request bodies at 4.5 MB, so the
  // server accepts at most this many characters (and next.config.ts allows a little more).
  maxRequestChars: 4_000_000,
  maxRows: 100_000,
  maxStatRows: 20_000, // After grouping rows by track, platform, and period
  previewRows: 5,
  maxUnmatchedShown: 25,
  upsertBatchSize: 500,
  historyShown: 20,
} as const;

// Fields an import can fill. `units` is a quantity whose meaning depends on the store
// (STORE_ALIASES): streams for streaming services, sales for downloads and Bandcamp.
export const IMPORT_FIELDS = [
  { id: 'title', label: 'Song title' },
  { id: 'isrc', label: 'ISRC' },
  { id: 'date', label: 'Date or month' },
  { id: 'platform', label: 'Platform / store' },
  { id: 'units', label: 'Quantity (streams or sales, by store)' },
  { id: 'streams', label: 'Streams' },
  { id: 'sales', label: 'Sales' },
  { id: 'revenue', label: 'Revenue' },
  { id: 'currency', label: 'Currency' },
] as const;

export type ImportFieldId = (typeof IMPORT_FIELDS)[number]['id'];

export type ImportPreset = {
  id: string;
  source: StatSource;
  label: string;
  description: string;
  // How rows are grouped: by day, or added up per month.
  granularity: StatGranularity;
  // Platform for every row when the file has no platform column.
  defaultPlatform?: StatPlatformId;
  // What `units` means when the store isn't recognized.
  unitsAs: 'streams' | 'sales';
  currency?: string;
  // Header names to look for, per field (compared lowercased with only a–z/0–9 kept), first match wins.
  columns: Partial<Record<ImportFieldId, readonly string[]>>;
};

// Column names below are the usual export headers as of late 2026. If a service renames
// a column, the import screen lets you pick the right one; add the new name here too.
export const IMPORT_PRESETS: readonly ImportPreset[] = [
  {
    id: 'spotify_for_artists',
    source: 'spotify_for_artists',
    label: 'Spotify for Artists',
    description:
      'A song’s stats export (date and streams), or the songs list for a period. If the file covers one song, pick it below.',
    granularity: 'day',
    defaultPlatform: 'spotify',
    unitsAs: 'streams',
    columns: {
      title: ['song', 'songname', 'track', 'trackname', 'title', 'name'],
      isrc: ['isrc'],
      date: ['date', 'day'],
      streams: ['streams', 'plays'],
    },
  },
  {
    id: 'distrokid',
    source: 'distrokid',
    label: 'DistroKid',
    description: 'Bank → “See excruciating detail” → Download as CSV. Streams, downloads, and earnings per store and month.',
    granularity: 'month',
    unitsAs: 'streams',
    currency: 'USD',
    columns: {
      title: ['title', 'songtitle', 'track'],
      isrc: ['isrc'],
      date: ['salemonth', 'reportingmonth', 'reportingdate', 'date'],
      platform: ['store', 'service'],
      units: ['quantity', 'units'],
      revenue: ['earningsusd', 'earnings', 'teamearnings'],
    },
  },
  {
    id: 'bandcamp',
    source: 'bandcamp',
    label: 'Bandcamp',
    description: 'Tools → Sales Report → export as CSV. Sales and net earnings, added up per month.',
    granularity: 'month',
    defaultPlatform: 'bandcamp',
    unitsAs: 'sales',
    columns: {
      title: ['itemname', 'title', 'item'],
      isrc: ['isrc'],
      date: ['date', 'saledate'],
      units: ['quantity'],
      revenue: ['netamount', 'net', 'amountyoureceived', 'itemtotal'],
      currency: ['currency'],
    },
  },
  {
    id: 'generic',
    source: 'csv',
    label: 'Any CSV (template)',
    description: 'Your own spreadsheet. One row per song per month (or day), using the template columns.',
    granularity: 'month',
    unitsAs: 'streams',
    columns: {
      title: ['title', 'song', 'track', 'songtitle', 'trackname'],
      isrc: ['isrc'],
      date: ['date', 'month', 'period'],
      platform: ['platform', 'store', 'service'],
      streams: ['streams', 'plays'],
      sales: ['sales', 'downloads'],
      units: ['units', 'quantity'],
      revenue: ['revenue', 'earnings', 'amount', 'income'],
      currency: ['currency'],
    },
  },
];

// The generic template (download link on the Import tab).
export const IMPORT_TEMPLATE = {
  fileName: 'bandmanagersuite-stats-template.csv',
  contentType: 'text/csv;charset=utf-8',
  header: ['date', 'title', 'isrc', 'platform', 'streams', 'sales', 'revenue', 'currency'],
  exampleRows: [
    ['2026-01', 'Example Song', 'USABC2600001', 'spotify', '1200', '', '3.84', 'USD'],
    ['2026-01', 'Example Song', 'USABC2600001', 'bandcamp', '', '4', '28.00', 'USD'],
  ],
} as const;

// Accepted file types in the import picker.
export const IMPORT_ACCEPT = '.csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain';

// Delimiters tried when reading a file (the one that splits the header into the most columns wins).
export const CSV_DELIMITERS = [',', ';', '\t'] as const;

// Two-digit years in dates (e.g. Bandcamp's 1/15/26) are read as 2000 + yy.
export const TWO_DIGIT_YEAR_BASE = 2000;

// Month names accepted in dates like "Mar 2026" or "March 2026" (first three letters, lowercase).
export const MONTH_NAME_PREFIXES = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'] as const;

// Parts of song titles ignored when matching a file's rows to your tracks, so
// "Song (feat. Someone)" matches "Song". Remixes and live versions still count as different songs.
export const TITLE_MATCH_IGNORED = /[([]\s*(?:feat\.?|ft\.?|featuring|with)\s[^)\]]*[)\]]|\s-\s(?:feat\.?|ft\.?)\s.*$/gi;

import {
  FALLBACK_STAT_PLATFORM,
  IMPORT_FIELDS,
  IMPORT_PRESETS,
  ISRC_PATTERN,
  MONTH_NAME_PREFIXES,
  STAT_PLATFORMS,
  STORE_ALIASES,
  TITLE_MATCH_IGNORED,
  TWO_DIGIT_YEAR_BASE,
  type ImportFieldId,
  type ImportPreset,
  type StatPlatformId,
} from '@config/music';
import type { StatGranularity } from '@/generated/prisma/enums';
import { headerKey, type CsvTable } from './csv';

// Turns a parsed CSV into stat rows: one per song, platform, and day or month, with the
// file's numbers added up. Pure and shared by the browser preview and the server import.

/** Which column (by header text) fills each field. */
export type ColumnMapping = Partial<Record<ImportFieldId, string>>;

export type ImportOptions = {
  presetId: string;
  mapping: ColumnMapping;
  platform?: StatPlatformId; // Every row's platform when there is no platform column
  month?: string; // YYYY-MM, every row's period when there is no date column
  trackId?: string; // Every row is this track (files that cover one song)
};

export type StatRow = {
  key: string;
  title: string | null;
  isrc: string | null;
  platform: StatPlatformId;
  granularity: StatGranularity;
  date: string; // YYYY-MM-DD (first of the month for monthly rows)
  streams: number | null;
  sales: number | null;
  revenue: number | null;
  currency: string | null;
  lines: number; // File rows added into this one
};

export type SkipReason = 'noDate' | 'noSong' | 'noNumbers' | 'otherCurrency';

export type NormalizedImport = {
  rows: StatRow[];
  rowsRead: number;
  skipped: Partial<Record<SkipReason, number>>;
};

export function getPreset(id: string): ImportPreset | undefined {
  return IMPORT_PRESETS.find((p) => p.id === id);
}

/** The preset's best guess at which column fills each field. */
export function detectMapping(headers: readonly string[], preset: ImportPreset): ColumnMapping {
  const keyed = headers.map((h) => ({ header: h, key: headerKey(h) }));
  const mapping: ColumnMapping = {};
  for (const { id } of IMPORT_FIELDS) {
    const candidates = preset.columns[id] ?? [];
    for (const candidate of candidates) {
      const hit = keyed.find((k) => k.key === candidate);
      if (hit) {
        mapping[id] = hit.header;
        break;
      }
    }
  }
  return mapping;
}

/** "1,234" → 1234, "$3.84" → 3.84, "3,84" → 3.84, "(1.20)" → -1.2, "" → null. */
export function parseNumber(raw: string): number | null {
  let text = raw.trim();
  if (!text) return null;
  const negative = /^\(.*\)$/.test(text) || text.startsWith('-');
  text = text.replace(/[^0-9.,]/g, '');
  if (!text) return null;

  const lastDot = text.lastIndexOf('.');
  const lastComma = text.lastIndexOf(',');
  if (lastDot >= 0 && lastComma >= 0) {
    // Both present: whichever comes last is the decimal separator.
    text = lastDot > lastComma ? text.replace(/,/g, '') : text.replace(/\./g, '').replace(',', '.');
  } else if (lastComma >= 0) {
    // Only commas: one comma followed by 1–2 digits is a decimal ("3,84"); otherwise thousands.
    const decimals = text.length - lastComma - 1;
    const single = text.indexOf(',') === lastComma;
    text = single && decimals > 0 && decimals <= 2 ? text.replace(',', '.') : text.replace(/,/g, '');
  }
  const value = Number(text);
  if (!Number.isFinite(value)) return null;
  return negative ? -value : value;
}

const pad = (n: number) => String(n).padStart(2, '0');

function validDate(year: number, month: number, day: number | null): boolean {
  if (month < 1 || month > 12 || year < 1900 || year > 9999) return false;
  if (day === null) return true;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/**
 * Reads the common date formats in sales reports. Returns the year, month, and day (null when
 * the value is only a month). US order (M/D/Y) is assumed for slashed dates.
 */
export function parseDate(raw: string): { year: number; month: number; day: number | null } | null {
  const text = raw.trim();
  let m: RegExpMatchArray | null;
  let result: { year: number; month: number; day: number | null } | null = null;

  if ((m = text.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s].*)?$/))) {
    result = { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
  } else if ((m = text.match(/^(\d{4})[-/.](\d{1,2})$/))) {
    result = { year: Number(m[1]), month: Number(m[2]), day: null };
  } else if ((m = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})(?:\s.*)?$/))) {
    const year = m[3]!.length === 2 ? TWO_DIGIT_YEAR_BASE + Number(m[3]) : Number(m[3]);
    result = { year, month: Number(m[1]), day: Number(m[2]) };
  } else if ((m = text.match(/^([A-Za-z]{3,})\.?\s+(\d{4})$/))) {
    const index = MONTH_NAME_PREFIXES.indexOf(m[1]!.slice(0, 3).toLowerCase() as (typeof MONTH_NAME_PREFIXES)[number]);
    if (index >= 0) result = { year: Number(m[2]), month: index + 1, day: null };
  }
  return result && validDate(result.year, result.month, result.day) ? result : null;
}

/** "us-abc-26-00001 " → "USABC2600001"; null when it isn't a valid ISRC. */
export function normalizeIsrc(raw: string | null | undefined): string | null {
  const value = (raw ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return ISRC_PATTERN.test(value) ? value : null;
}

/** Title key for matching: no accents, featured artists, punctuation, or case. */
export function normalizeTitle(title: string): string {
  return title
    .replace(TITLE_MATCH_IGNORED, ' ')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** A store or platform name → our platform, and whether its quantities are streams or sales. */
export function resolveStore(raw: string): { platform: StatPlatformId; units: 'streams' | 'sales' } | null {
  const key = headerKey(raw);
  if (!key) return null;
  const exact = STAT_PLATFORMS.find((p) => headerKey(p.id) === key || headerKey(p.label) === key);
  const alias = STORE_ALIASES.find((a) => key.includes(a.match));
  if (alias) return { platform: alias.platform, units: alias.units };
  if (exact) return { platform: exact.id, units: 'streams' };
  return null;
}

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

/** Normalizes and groups a parsed CSV. See ImportOptions for the per-file choices. */
export function normalizeImport(table: CsvTable, options: ImportOptions): NormalizedImport {
  const preset = getPreset(options.presetId);
  const skipped: NormalizedImport['skipped'] = {};
  const skip = (reason: SkipReason) => (skipped[reason] = (skipped[reason] ?? 0) + 1);
  if (!preset) return { rows: [], rowsRead: table.rows.length, skipped };

  const column = (field: ImportFieldId) => {
    const header = options.mapping[field];
    if (!header) return -1;
    return table.headers.indexOf(header);
  };
  const cols = Object.fromEntries(IMPORT_FIELDS.map((f) => [f.id, column(f.id)])) as Record<ImportFieldId, number>;
  const cell = (row: string[], field: ImportFieldId) => (cols[field] >= 0 ? (row[cols[field]] ?? '') : '');

  const fixedMonth = options.month ? parseDate(options.month) : null;
  const groups = new Map<string, StatRow>();

  for (const row of table.rows) {
    // Period
    const parsedDate = cols.date >= 0 ? parseDate(cell(row, 'date')) : fixedMonth;
    if (!parsedDate) {
      skip('noDate');
      continue;
    }
    const granularity: StatGranularity = preset.granularity === 'day' && parsedDate.day !== null ? 'day' : 'month';
    const date = `${parsedDate.year}-${pad(parsedDate.month)}-${pad(granularity === 'day' ? parsedDate.day! : 1)}`;

    // Song
    const title = cell(row, 'title').trim() || null;
    const isrc = normalizeIsrc(cell(row, 'isrc'));
    if (!options.trackId && !title && !isrc) {
      skip('noSong');
      continue;
    }

    // Platform and what "units" means there
    const store = cols.platform >= 0 ? resolveStore(cell(row, 'platform')) : null;
    const platform = store?.platform ?? options.platform ?? preset.defaultPlatform ?? FALLBACK_STAT_PLATFORM;
    const unitsAs = store?.units ?? preset.unitsAs;

    // Numbers
    const units = parseNumber(cell(row, 'units'));
    let streams = parseNumber(cell(row, 'streams'));
    let sales = parseNumber(cell(row, 'sales'));
    if (units !== null) {
      if (unitsAs === 'streams') streams = (streams ?? 0) + units;
      else sales = (sales ?? 0) + units;
    }
    const revenue = parseNumber(cell(row, 'revenue'));
    const currency = revenue !== null ? (cell(row, 'currency').trim().toUpperCase() || preset.currency || null) : null;
    if (streams === null && sales === null && revenue === null) {
      skip('noNumbers');
      continue;
    }

    const songKey = options.trackId ?? (isrc ? `isrc:${isrc}` : `title:${normalizeTitle(title ?? '')}`);
    const key = [songKey, platform, granularity, date].join('|');
    const existing = groups.get(key);
    if (!existing) {
      groups.set(key, {
        key,
        title,
        isrc,
        platform,
        granularity,
        date,
        streams: streams === null ? null : Math.round(streams),
        sales: sales === null ? null : Math.round(sales),
        revenue: revenue === null ? null : round6(revenue),
        currency,
        lines: 1,
      });
      continue;
    }

    existing.lines++;
    existing.title ??= title;
    existing.isrc ??= isrc;
    if (streams !== null) existing.streams = (existing.streams ?? 0) + Math.round(streams);
    if (sales !== null) existing.sales = (existing.sales ?? 0) + Math.round(sales);
    if (revenue !== null) {
      // One currency per row: revenue in a different currency than the first one seen is left out.
      if (existing.currency === null || existing.currency === currency) {
        existing.revenue = round6((existing.revenue ?? 0) + revenue);
        existing.currency ??= currency;
      } else {
        skip('otherCurrency');
      }
    }
  }

  return { rows: [...groups.values()], rowsRead: table.rows.length, skipped };
}

export type CatalogTrack = { id: string; title: string; isrc: string | null };

/** Finds tracks by ISRC first, then by title. Returns a lookup for stat rows. */
export function buildTrackMatcher(tracks: readonly CatalogTrack[]) {
  const byIsrc = new Map<string, string>();
  const byTitle = new Map<string, string>();
  for (const track of tracks) {
    if (track.isrc && !byIsrc.has(track.isrc)) byIsrc.set(track.isrc, track.id);
    const key = normalizeTitle(track.title);
    if (key && !byTitle.has(key)) byTitle.set(key, track.id);
  }
  return (row: { title: string | null; isrc: string | null }): string | null =>
    (row.isrc && byIsrc.get(row.isrc)) || (row.title && byTitle.get(normalizeTitle(row.title))) || null;
}

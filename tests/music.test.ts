import { describe, expect, it } from 'vitest';
import { COMPARE_PARAM_SEPARATOR, STAT_PLATFORMS } from '@config/music';
import { CHART_SERIES_KEYS } from '@config/theme';
import { linkablePages } from '@/lib/ai/pages';
import { formatDuration, parseDuration } from '@/lib/format';
import { platformBars, platformChart } from '@/lib/music/chartData';
import { keepColumns, parseCsv, toCsv } from '@/lib/music/csv';
import {
  buildTrackMatcher,
  detectMapping,
  getPreset,
  normalizeImport,
  normalizeIsrc,
  normalizeTitle,
  parseDate,
  parseNumber,
  resolveStore,
} from '@/lib/music/importer';
import {
  monthlyTotals,
  monthsBack,
  otherCurrencies,
  parseCompareSlots,
  rangeStart,
  serializeCompareSlots,
  totalsByTrack,
  type StatInput,
} from '@/lib/music/stats';
import { renderCatalog } from '@/server/ai/chat/context';
import { spotifyReleaseDate, spotifyReleaseType } from '@/server/integrations/spotify/sync';
import { parseArtistReference } from '@/server/integrations/spotify/client';
import { manualStatSchema, releaseFormSchema, trackFormSchema } from '@/server/music/schema';

describe('parseCsv', () => {
  it('reads quotes, escaped quotes, embedded commas and line breaks, CRLF, and a BOM', () => {
    const text = '﻿Title,Notes,Streams\r\n"Song, Part 1","He said ""hi""",1200\r\n"Two\nLines",,5\r\n\r\n';
    const table = parseCsv(text, 100);
    expect(table.headers).toEqual(['Title', 'Notes', 'Streams']);
    expect(table.rows).toEqual([
      ['Song, Part 1', 'He said "hi"', '1200'],
      ['Two\nLines', '', '5'],
    ]);
    expect(table.truncated).toBe(false);
  });

  it('detects semicolon and tab delimiters', () => {
    expect(parseCsv('a;b\n1;2', 10).rows).toEqual([['1', '2']]);
    expect(parseCsv('a\tb\n1\t2', 10).rows).toEqual([['1', '2']]);
  });

  it('pads short rows and reports truncation', () => {
    const table = parseCsv('a,b,c\n1\n2\n3', 2);
    expect(table.rows).toEqual([
      ['1', '', ''],
      ['2', '', ''],
    ]);
    expect(table.truncated).toBe(true);
  });

  it('round-trips through toCsv and keeps only chosen columns', () => {
    const table = parseCsv(toCsv([['a', 'b', 'c'], ['x,y', '2', '"q"']]), 10);
    expect(table.rows[0]).toEqual(['x,y', '2', '"q"']);
    expect(parseCsv(keepColumns(table, ['c', 'a']), 10)).toMatchObject({ headers: ['c', 'a'], rows: [['"q"', 'x,y']] });
  });
});

describe('import value parsing', () => {
  it('parses numbers in common formats', () => {
    expect(parseNumber('1,234')).toBe(1234);
    expect(parseNumber('$3.84')).toBe(3.84);
    expect(parseNumber('3,84')).toBe(3.84);
    expect(parseNumber('1.234,56')).toBe(1234.56);
    expect(parseNumber('1,234.56')).toBe(1234.56);
    expect(parseNumber('(1.20)')).toBe(-1.2);
    expect(parseNumber('-0.0031')).toBe(-0.0031);
    expect(parseNumber('')).toBeNull();
    expect(parseNumber('n/a')).toBeNull();
  });

  it('parses dates and months', () => {
    expect(parseDate('2026-03-14')).toEqual({ year: 2026, month: 3, day: 14 });
    expect(parseDate('2026-03-14T10:00:00Z')).toEqual({ year: 2026, month: 3, day: 14 });
    expect(parseDate('2026-03')).toEqual({ year: 2026, month: 3, day: null });
    expect(parseDate('3/14/26 10:13pm')).toEqual({ year: 2026, month: 3, day: 14 });
    expect(parseDate('03/14/2026')).toEqual({ year: 2026, month: 3, day: 14 });
    expect(parseDate('March 2026')).toEqual({ year: 2026, month: 3, day: null });
    expect(parseDate('2026-02-30')).toBeNull();
    expect(parseDate('soon')).toBeNull();
  });

  it('normalizes ISRCs and titles', () => {
    expect(normalizeIsrc('us-abc-26-00001 ')).toBe('USABC2600001');
    expect(normalizeIsrc('nope')).toBeNull();
    expect(normalizeTitle('Neon Rain (feat. Someone Else)')).toBe('neon rain');
    expect(normalizeTitle('Neon Rain - Remix')).toBe('neon rain remix');
    expect(normalizeTitle('Café & Co.')).toBe('cafe and co');
  });

  it('maps store names to platforms and unit kinds', () => {
    expect(resolveStore('Spotify')).toEqual({ platform: 'spotify', units: 'streams' });
    expect(resolveStore('iTunes')).toEqual({ platform: 'apple_music', units: 'sales' });
    expect(resolveStore('Apple Music')).toEqual({ platform: 'apple_music', units: 'streams' });
    expect(resolveStore('YouTube (Red)')).toEqual({ platform: 'youtube', units: 'streams' });
    expect(resolveStore('Amazon Unlimited')).toEqual({ platform: 'amazon_music', units: 'streams' });
    expect(resolveStore('Some Store')).toBeNull();
  });
});

describe('normalizeImport', () => {
  it('reads a DistroKid report: store → platform, quantity → streams or sales, grouped by month', () => {
    const csv = [
      'Reporting Date,Sale Month,Store,Artist,Title,ISRC,Quantity,Earnings (USD)',
      '2026-04-05,2026-03,Spotify,Night Delay,Neon Rain,US-ABC-26-00001,1000,3.2',
      '2026-04-05,2026-03,Spotify,Night Delay,Neon Rain,US-ABC-26-00001,500,1.6',
      '2026-04-05,2026-03,iTunes,Night Delay,Neon Rain,US-ABC-26-00001,2,1.4',
      '2026-04-05,,Spotify,Night Delay,Neon Rain,US-ABC-26-00001,9,0.1',
    ].join('\n');
    const table = parseCsv(csv, 100);
    const preset = getPreset('distrokid')!;
    const mapping = detectMapping(table.headers, preset);
    expect(mapping).toMatchObject({ date: 'Sale Month', platform: 'Store', units: 'Quantity', revenue: 'Earnings (USD)' });

    const result = normalizeImport(table, { presetId: 'distrokid', mapping });
    expect(result.rowsRead).toBe(4);
    expect(result.skipped).toEqual({ noDate: 1 });
    const spotify = result.rows.find((r) => r.platform === 'spotify')!;
    expect(spotify).toMatchObject({ date: '2026-03-01', granularity: 'month', streams: 1500, revenue: 4.8, currency: 'USD', lines: 2 });
    const itunes = result.rows.find((r) => r.platform === 'apple_music')!;
    expect(itunes).toMatchObject({ sales: 2, streams: null, isrc: 'USABC2600001' });
  });

  it('reads a Bandcamp report: sales per month, one currency per row', () => {
    const csv = [
      'date,item type,item name,quantity,currency,net amount',
      '3/2/26 10:13pm,track,Neon Rain,1,USD,0.85',
      '3/20/26 1:00am,track,Neon Rain,2,USD,1.70',
      '3/21/26 1:00am,track,Neon Rain,1,EUR,0.90',
    ].join('\n');
    const table = parseCsv(csv, 100);
    const result = normalizeImport(table, { presetId: 'bandcamp', mapping: detectMapping(table.headers, getPreset('bandcamp')!) });
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]).toMatchObject({ platform: 'bandcamp', date: '2026-03-01', sales: 4, revenue: 2.55, currency: 'USD' });
    expect(result.skipped).toEqual({ otherCurrency: 1 });
  });

  it('reads a single-song Spotify for Artists export by day with a chosen track', () => {
    const table = parseCsv('date,streams\n2026-03-01,10\n2026-03-02,12', 100);
    const result = normalizeImport(table, {
      presetId: 'spotify_for_artists',
      mapping: detectMapping(table.headers, getPreset('spotify_for_artists')!),
      trackId: 't1',
    });
    expect(result.rows.map((r) => [r.date, r.granularity, r.platform, r.streams])).toEqual([
      ['2026-03-01', 'day', 'spotify', 10],
      ['2026-03-02', 'day', 'spotify', 12],
    ]);
  });

  it('uses the chosen month and platform when the file has no such columns, and skips rows without a song or numbers', () => {
    const table = parseCsv('title,streams\nNeon Rain,100\n,5\nOther Song,', 100);
    const result = normalizeImport(table, {
      presetId: 'generic',
      mapping: { title: 'title', streams: 'streams' },
      month: '2026-02',
      platform: 'youtube',
    });
    expect(result.rows).toEqual([expect.objectContaining({ title: 'Neon Rain', platform: 'youtube', date: '2026-02-01', streams: 100 })]);
    expect(result.skipped).toEqual({ noSong: 1, noNumbers: 1 });
  });
});

describe('buildTrackMatcher', () => {
  const match = buildTrackMatcher([
    { id: 'a', title: 'Neon Rain', isrc: 'USABC2600001' },
    { id: 'b', title: 'Night Drive', isrc: null },
  ]);
  it('matches by ISRC first, then by title', () => {
    expect(match({ title: 'Wrong Title', isrc: 'USABC2600001' })).toBe('a');
    expect(match({ title: 'night drive (feat. X)', isrc: null })).toBe('b');
    expect(match({ title: 'Unknown', isrc: null })).toBeNull();
  });
});

describe('stats bucketing', () => {
  const row = (over: Partial<StatInput>): StatInput => ({
    trackId: 't1',
    platform: 'spotify',
    date: '2026-03-01',
    source: 'csv',
    streams: null,
    sales: null,
    revenue: null,
    currency: null,
    ...over,
  });

  it('sums daily rows into months', () => {
    const cells = monthlyTotals(
      [row({ date: '2026-03-01', streams: 10, source: 'spotify_for_artists' }), row({ date: '2026-03-02', streams: 5, source: 'spotify_for_artists' })],
      'streams',
      'USD',
    );
    expect(cells).toEqual([{ trackId: 't1', platform: 'spotify', month: '2026-03', value: 15 }]);
  });

  it('counts only the highest-priority source per track, platform, and month', () => {
    const inputs = [
      row({ source: 'distrokid', streams: 1500, revenue: 4.8, currency: 'USD' }),
      row({ source: 'spotify_for_artists', streams: 1600 }),
    ];
    expect(monthlyTotals(inputs, 'streams', 'USD')[0]!.value).toBe(1600);
    // Spotify for Artists has no revenue, so DistroKid's counts.
    expect(monthlyTotals(inputs, 'revenue', 'USD')[0]!.value).toBe(4.8);
  });

  it('adds revenue only in the chosen currency and lists the others', () => {
    const inputs = [row({ revenue: 2, currency: 'USD' }), row({ platform: 'bandcamp', revenue: 3, currency: 'EUR' })];
    expect(monthlyTotals(inputs, 'revenue', 'USD')).toHaveLength(1);
    expect(otherCurrencies(inputs, 'USD')).toEqual(['EUR']);
  });

  it('treats unknown platforms as "other" and ranks tracks', () => {
    const cells = monthlyTotals(
      [row({ platform: 'myspace', streams: 3 }), row({ trackId: 't2', streams: 9 })],
      'streams',
      'USD',
    );
    expect(cells.find((c) => c.trackId === 't1')!.platform).toBe('other');
    expect(totalsByTrack(cells, ['2026-03']).map((t) => t.trackId)).toEqual(['t2', 't1']);
  });

  it('builds month lists and range starts in UTC', () => {
    const now = new Date('2026-03-15T12:00:00Z');
    expect(monthsBack(3, now)).toEqual(['2026-01', '2026-02', '2026-03']);
    expect(monthsBack(2, new Date('2026-01-10T00:00:00Z'))).toEqual(['2025-12', '2026-01']);
    expect(rangeStart(3, now).toISOString()).toBe('2026-01-01T00:00:00.000Z');
  });

  it('builds chart data with each platform in its fixed color slot', () => {
    const cells = monthlyTotals([row({ platform: 'bandcamp', sales: 2 }), row({ sales: 1 })], 'sales', 'USD');
    const chart = platformChart(cells, ['2026-03']);
    const slotOf = (id: string) => STAT_PLATFORMS.findIndex((p) => p.id === id);
    expect(chart.series).toEqual([
      { key: 'spotify', label: 'Spotify', slot: slotOf('spotify') },
      { key: 'bandcamp', label: 'Bandcamp', slot: slotOf('bandcamp') },
    ]);
    expect(chart.data[0]).toMatchObject({ month: '2026-03', spotify: 1, bandcamp: 2, youtube: 0 });
    expect(platformBars(cells, ['2026-03']).map((b) => b.key)).toEqual(['bandcamp', 'spotify']);
    expect(STAT_PLATFORMS.length).toBeLessThanOrEqual(CHART_SERIES_KEYS.length);
  });
});

describe('comparison slots', () => {
  const valid = new Set(['a', 'b', 'c']);
  it('keeps gaps so tracks keep their colors, drops unknown and repeated ids', () => {
    expect(parseCompareSlots('a,,c', COMPARE_PARAM_SEPARATOR, valid, 8)).toEqual(['a', null, 'c']);
    expect(parseCompareSlots('a,zzz,a,b,,', COMPARE_PARAM_SEPARATOR, valid, 8)).toEqual(['a', null, null, 'b']);
    expect(parseCompareSlots('a,b,c', COMPARE_PARAM_SEPARATOR, valid, 2)).toEqual(['a', 'b']);
    expect(parseCompareSlots(undefined, COMPARE_PARAM_SEPARATOR, valid, 8)).toEqual([]);
  });
  it('serializes without trailing gaps', () => {
    expect(serializeCompareSlots(['a', null, 'c', null], COMPARE_PARAM_SEPARATOR)).toBe('a,,c');
    expect(serializeCompareSlots([null, null], COMPARE_PARAM_SEPARATOR)).toBe('');
  });
});

describe('music forms', () => {
  it('validates releases', () => {
    const base = { title: 'Neon Rain', type: 'single', releaseDate: '', upc: '', label: '', notes: '' };
    expect(releaseFormSchema.parse(base)).toMatchObject({ title: 'Neon Rain', releaseDate: null, upc: null, label: null });
    expect(releaseFormSchema.parse({ ...base, releaseDate: '2026-03-14', upc: '1234-5678-9012' })).toMatchObject({
      releaseDate: new Date('2026-03-14T00:00:00Z'),
      upc: '123456789012',
    });
    expect(releaseFormSchema.safeParse({ ...base, title: ' ' }).success).toBe(false);
    expect(releaseFormSchema.safeParse({ ...base, upc: '123' }).success).toBe(false);
    expect(releaseFormSchema.safeParse({ ...base, releaseDate: '2026-02-30x' }).success).toBe(false);
    expect(releaseFormSchema.safeParse({ ...base, type: 'mixtape' }).success).toBe(false);
  });

  it('validates tracks', () => {
    expect(trackFormSchema.parse({ title: 'Song', isrc: 'us-abc-26-00001', duration: '3:45', releaseId: '' })).toEqual({
      title: 'Song',
      isrc: 'USABC2600001',
      duration: 225,
      releaseId: null,
    });
    expect(trackFormSchema.safeParse({ title: 'Song', isrc: 'bad', duration: '', releaseId: '' }).success).toBe(false);
    expect(trackFormSchema.safeParse({ title: 'Song', isrc: '', duration: '3:75', releaseId: '' }).success).toBe(false);
  });

  it('needs at least one number for manual stats', () => {
    const base = { platform: 'spotify', month: '2026-03', streams: '', sales: '', revenue: '' };
    expect(manualStatSchema.safeParse(base).success).toBe(false);
    expect(manualStatSchema.parse({ ...base, streams: '1,200', revenue: '3.5' })).toMatchObject({ streams: 1200, revenue: 3.5, sales: null });
    expect(manualStatSchema.safeParse({ ...base, streams: '-4' }).success).toBe(false);
    expect(manualStatSchema.safeParse({ ...base, month: '2026-13', streams: '1' }).success).toBe(false);
    expect(manualStatSchema.safeParse({ ...base, platform: 'myspace', streams: '1' }).success).toBe(false);
  });

  it('formats and parses durations', () => {
    expect(formatDuration(225)).toBe('3:45');
    expect(parseDuration('1:02:03')).toBe(3723);
    expect(parseDuration('200')).toBe(200);
    expect(parseDuration('3:x')).toBeNull();
  });
});

describe('Spotify helpers', () => {
  it('reads artist links, URIs, and ids', () => {
    const id = '0123456789abcdefABCDEF';
    expect(parseArtistReference(`https://open.spotify.com/artist/${id}?si=abc`)).toBe(id);
    expect(parseArtistReference(`https://open.spotify.com/intl-de/artist/${id}`)).toBe(id);
    expect(parseArtistReference(`spotify:artist:${id}`)).toBe(id);
    expect(parseArtistReference(id)).toBe(id);
    expect(parseArtistReference('Night Delay')).toBeNull();
  });

  it('maps release dates and types', () => {
    expect(spotifyReleaseDate({ release_date: '2026', release_date_precision: 'year' })?.toISOString()).toBe('2026-01-01T00:00:00.000Z');
    expect(spotifyReleaseDate({ release_date: '2026-03', release_date_precision: 'month' })?.toISOString()).toBe('2026-03-01T00:00:00.000Z');
    expect(spotifyReleaseDate({ release_date: '2026-03-14', release_date_precision: 'day' })?.toISOString()).toBe('2026-03-14T00:00:00.000Z');
    expect(spotifyReleaseType({ album_type: 'single', total_tracks: 1 })).toBe('single');
    expect(spotifyReleaseType({ album_type: 'single', total_tracks: 5 })).toBe('ep');
    expect(spotifyReleaseType({ album_type: 'album', total_tracks: 10 })).toBe('album');
  });
});

const emptyCatalog = {
  releaseCount: 0,
  trackCount: 0,
  recent: [],
  totals: { streams: 0, sales: 0, revenue: 0, currency: 'USD' },
  hasStats: false,
  topTracks: [],
  spotifyLinked: false,
  lastImport: null,
  otherCurrencies: [],
};

describe('AI pages and context', () => {
  it('lets the AI link to the Music Manager tabs', () => {
    const ids = linkablePages().map((p) => p.id);
    expect(ids).toEqual(expect.arrayContaining(['music', 'music_stats', 'music_import', 'music_spotify']));
    expect(ids).not.toContain('music_catalog');
  });

  it('renders the catalog summary', () => {
    const text = renderCatalog({
      releaseCount: 1,
      trackCount: 2,
      recent: [{ title: 'Neon Rain', type: 'single', date: '2026-03-14' }],
      totals: { streams: 1500, sales: 4, revenue: 12.345, currency: 'USD' },
      hasStats: true,
      topTracks: [{ title: 'Neon Rain', streams: 1500 }],
      spotifyLinked: false,
      lastImport: '2026-04-01',
      otherCurrencies: ['EUR'],
    });
    expect(text).toContain('Neon Rain (single, 2026-03-14)');
    expect(text).toContain('1500 streams, 4 sales, 12.35 USD revenue');
    expect(text).toContain('EUR');
    expect(text).toContain('Spotify artist not linked');
    expect(renderCatalog({ ...emptyCatalog })).toContain('No releases or tracks added yet.');
  });
});

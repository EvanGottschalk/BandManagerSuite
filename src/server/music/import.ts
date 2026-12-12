'use server';

import { revalidatePath } from 'next/cache';
import { IMPORT_COPY, LEDGER_COPY, VALIDATION_COPY } from '@config/copy';
import { BASE_CURRENCY, FINANCE_TABS, TRANSACTION_LIMITS } from '@config/finance';
import {
  IMPORT_LIMITS,
  MUSIC_TABS,
  STAT_PLATFORMS,
  STAT_SOURCES,
  TRACK_FORM_LIMITS,
  type StatPlatformId,
} from '@config/music';
import { Prisma } from '@/generated/prisma/client';
import { rateDateFor, royaltyDrafts } from '@/lib/finance/royalties';
import { round2 } from '@/lib/finance/summary';
import { formatBytes, formatMonth, formatNumber } from '@/lib/format';
import { parseCsv } from '@/lib/music/csv';
import {
  buildTrackMatcher,
  getPreset,
  normalizeImport,
  normalizeTitle,
  type ImportOptions,
  type SkipReason,
  type StatRow,
} from '@/lib/music/importer';
import { authorizeBand } from '@/server/auth/guard';
import { prisma } from '@/server/db/client';
import { getExchangeRates } from '@/server/finance/rates';
import type { ActionResult } from '@/server/forms';

// CSV import. The browser sends the file text plus the column choices; everything is
// parsed and validated again here. `commit: false` only reports what would happen.
// Targets: per-song numbers for Music → Stats, and/or the report's earnings as revenue
// entries in Costs & Revenue (one per month, store, and release).

export type ImportTargets = { stats: boolean; ledger: boolean };

export type ImportRequest = ImportOptions & {
  bandId: string;
  fileName: string;
  text: string;
  createMissing: boolean;
  targets: ImportTargets;
  commit: boolean;
};

export type ImportSummary = {
  rowsRead: number;
  statRows: number; // Rows that will be (or were) saved
  matchedSongs: number;
  createdSongs: number;
  unmatched: string[]; // Song names not in the catalog (first few)
  unmatchedCount: number;
  skipped: Partial<Record<SkipReason, number>>;
  ledgerEntries: number; // Revenue entries for Costs & Revenue
  ledgerTotal: number; // Their total in the base currency
  ledgerNoRate: number; // Entries left out because no exchange rate was found
  committed: boolean;
};

export type ImportResult = { ok: true; summary: ImportSummary } | { ok: false; error: string };

const platformIds = new Set<string>(STAT_PLATFORMS.map((p) => p.id));
const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

/** A display name for a row's song (title, else ISRC). */
const songLabel = (row: Pick<StatRow, 'title' | 'isrc'>) => row.title ?? row.isrc ?? '';
/** Same song in the file → same key (ISRC wins over title). */
const songKey = (row: Pick<StatRow, 'title' | 'isrc'>) => (row.isrc ? `isrc:${row.isrc}` : `title:${normalizeTitle(row.title ?? '')}`);

export async function importStatsAction(request: ImportRequest): Promise<ImportResult> {
  const { bandId } = request;
  const access = await authorizeBand(bandId, 'member');
  if (!access) return { ok: false, error: VALIDATION_COPY.notAllowed };

  const preset = getPreset(request.presetId);
  if (!preset) return { ok: false, error: VALIDATION_COPY.generic };
  const targets: ImportTargets = { stats: request.targets?.stats === true, ledger: request.targets?.ledger === true };
  if (!targets.stats && !targets.ledger) return { ok: false, error: IMPORT_COPY.noTarget };
  if (request.platform && !platformIds.has(request.platform)) return { ok: false, error: VALIDATION_COPY.generic };
  if (request.month && !MONTH_PATTERN.test(request.month)) return { ok: false, error: VALIDATION_COPY.invalidMonth };
  if (typeof request.text !== 'string' || request.text.length > IMPORT_LIMITS.maxRequestChars) {
    return { ok: false, error: IMPORT_COPY.tooLarge(formatBytes(IMPORT_LIMITS.maxRequestChars)) };
  }

  const table = parseCsv(request.text, IMPORT_LIMITS.maxRows);
  if (table.truncated) return { ok: false, error: IMPORT_COPY.tooManyRows(formatNumber(IMPORT_LIMITS.maxRows)) };
  if (table.rows.length === 0) return { ok: false, error: IMPORT_COPY.noRows };

  // A file for a single song must point at one of this band's tracks.
  if (request.trackId) {
    const track = await prisma.track.findFirst({ where: { id: request.trackId, bandId }, select: { id: true } });
    if (!track) return { ok: false, error: VALIDATION_COPY.notFound };
  }

  const normalized = normalizeImport(table, {
    presetId: preset.id,
    mapping: request.mapping ?? {},
    platform: request.platform as StatPlatformId | undefined,
    month: request.month,
    trackId: request.trackId,
  });

  // Match songs to tracks.
  const tracks = await prisma.track.findMany({
    where: { bandId },
    select: { id: true, title: true, isrc: true, releaseId: true },
  });
  const match = buildTrackMatcher(tracks);
  const releaseOf = new Map(tracks.map((t) => [t.id, t.releaseId]));
  const matchedSongs = new Set<string>();
  const missing = new Map<string, StatRow>(); // songKey → first row (for creating the track)
  for (const row of normalized.rows) {
    if (request.trackId) continue;
    const key = songKey(row);
    if (match(row)) matchedSongs.add(key);
    else if (!missing.has(key)) missing.set(key, row);
  }
  if (request.trackId) matchedSongs.add(request.trackId);

  const canCreate =
    targets.stats && request.createMissing && tracks.length + missing.size <= TRACK_FORM_LIMITS.maxTracks;
  const unmatchedNames = targets.stats && !canCreate ? [...missing.values()].map(songLabel) : [];
  const keptRows = targets.stats
    ? normalized.rows.filter((row) => request.trackId || canCreate || matchedSongs.has(songKey(row)))
    : [];

  if (keptRows.length > IMPORT_LIMITS.maxStatRows) {
    return { ok: false, error: IMPORT_COPY.tooManyRows(formatNumber(IMPORT_LIMITS.maxStatRows)) };
  }

  // Earnings for Costs & Revenue: every row with revenue counts (matched to a song or not);
  // a matched song links the entry to its release. Other currencies are converted.
  const releaseFor = (row: StatRow) => {
    const trackId = request.trackId ?? match(row);
    return trackId ? (releaseOf.get(trackId) ?? null) : null;
  };
  const drafts = targets.ledger
    ? royaltyDrafts(normalized.rows, preset.source, releaseFor, preset.currency ?? BASE_CURRENCY)
    : [];
  const today = new Date().toISOString().slice(0, 10);
  const foreign = drafts.filter((d) => d.currency !== BASE_CURRENCY);
  const rates = await getExchangeRates(
    foreign.map((d) => ({ currency: d.currency, date: rateDateFor(d.month, today) })),
    BASE_CURRENCY,
  );
  const ledger = drafts.flatMap((d) => {
    const rate = d.currency === BASE_CURRENCY ? 1 : (rates.get(`${d.currency}|${rateDateFor(d.month, today)}`) ?? null);
    return rate === null ? [] : [{ ...d, rate, baseAmount: round2(d.amount * rate) }];
  });

  const summary: ImportSummary = {
    rowsRead: normalized.rowsRead,
    statRows: keptRows.length,
    matchedSongs: matchedSongs.size,
    createdSongs: canCreate ? missing.size : 0,
    unmatched: unmatchedNames.slice(0, IMPORT_LIMITS.maxUnmatchedShown),
    unmatchedCount: unmatchedNames.length,
    skipped: normalized.skipped,
    ledgerEntries: ledger.length,
    ledgerTotal: round2(ledger.reduce((s, l) => s + l.baseAmount, 0)),
    ledgerNoRate: drafts.length - ledger.length,
    committed: false,
  };
  if (!request.commit || (keptRows.length === 0 && ledger.length === 0)) return { ok: true, summary };

  if (ledger.length > 0) {
    const existing = await prisma.transaction.count({ where: { bandId } });
    if (existing + ledger.length > TRANSACTION_LIMITS.maxTransactions) {
      return { ok: false, error: VALIDATION_COPY.tooManyTransactions };
    }
  }

  // Create missing tracks (no release) at the end of the loose-track list.
  const createdIds = new Map<string, string>();
  if (canCreate && missing.size > 0) {
    const last = await prisma.track.aggregate({ where: { bandId, releaseId: null }, _max: { position: true } });
    let position = (last._max.position ?? -1) + 1;
    for (const [key, row] of missing) {
      const track = await prisma.track.create({
        data: { bandId, title: songLabel(row).slice(0, TRACK_FORM_LIMITS.titleMaxLength), isrc: row.isrc, position: position++ },
      });
      createdIds.set(key, track.id);
    }
  }
  const trackIdFor = (row: StatRow) => request.trackId ?? match(row) ?? createdIds.get(songKey(row)) ?? null;

  // Two file songs can land on the same track (e.g. one row with an ISRC, one without):
  // merge them so each database key is written once.
  const merged = new Map<string, StatRow & { trackId: string }>();
  for (const row of keptRows) {
    const trackId = trackIdFor(row);
    if (!trackId) continue;
    const key = [trackId, row.platform, row.granularity, row.date].join('|');
    const existing = merged.get(key);
    if (!existing) {
      merged.set(key, { ...row, trackId });
      continue;
    }
    const add = (a: number | null, b: number | null) => (a === null && b === null ? null : (a ?? 0) + (b ?? 0));
    existing.streams = add(existing.streams, row.streams);
    existing.sales = add(existing.sales, row.sales);
    if (existing.currency === null || row.currency === null || existing.currency === row.currency) {
      existing.revenue = add(existing.revenue, row.revenue);
      existing.currency ??= row.currency;
    }
  }

  const statImport = await prisma.statImport.create({
    data: {
      bandId,
      source: preset.source,
      fileName: request.fileName.slice(0, TRACK_FORM_LIMITS.titleMaxLength),
      rowsRead: normalized.rowsRead,
      rowsImported: merged.size,
      transactionsImported: ledger.length,
      createdById: access.user.id,
    },
  });

  const rows = [...merged.values()];
  for (let i = 0; i < rows.length; i += IMPORT_LIMITS.upsertBatchSize) {
    const batch = rows.slice(i, i + IMPORT_LIMITS.upsertBatchSize);
    await prisma.$transaction(
      batch.map((row) => {
        const date = new Date(`${row.date}T00:00:00Z`);
        const numbers = {
          streams: row.streams,
          sales: row.sales,
          revenue: row.revenue === null ? null : new Prisma.Decimal(row.revenue),
          currency: row.currency,
          importId: statImport.id,
        };
        return prisma.trackStatSnapshot.upsert({
          where: {
            trackId_platform_granularity_date_source: {
              trackId: row.trackId,
              platform: row.platform,
              granularity: row.granularity,
              date,
              source: preset.source,
            },
          },
          create: {
            bandId,
            trackId: row.trackId,
            platform: row.platform,
            granularity: row.granularity,
            date,
            source: preset.source,
            ...numbers,
          },
          update: numbers,
        });
      }),
    );
  }

  if (ledger.length > 0) {
    const releaseIds = [...new Set(ledger.flatMap((l) => (l.releaseId ? [l.releaseId] : [])))];
    const releases = await prisma.release.findMany({ where: { bandId, id: { in: releaseIds } }, select: { id: true, title: true } });
    const releaseTitle = new Map(releases.map((r) => [r.id, r.title]));
    const platformLabel = (id: string) => STAT_PLATFORMS.find((p) => p.id === id)?.label ?? id;

    for (let i = 0; i < ledger.length; i += IMPORT_LIMITS.upsertBatchSize) {
      const batch = ledger.slice(i, i + IMPORT_LIMITS.upsertBatchSize);
      await prisma.$transaction(
        batch.map((entry) => {
          const values = {
            amount: new Prisma.Decimal(entry.amount),
            currency: entry.currency,
            rate: new Prisma.Decimal(entry.rate),
            baseAmount: new Prisma.Decimal(entry.baseAmount),
            description: LEDGER_COPY.importedDescription(
              STAT_SOURCES[preset.source].label,
              platformLabel(entry.platform),
              formatMonth(entry.month, 'long'),
              entry.releaseId ? (releaseTitle.get(entry.releaseId) ?? null) : null,
            ).slice(0, TRANSACTION_LIMITS.descriptionMaxLength),
            importId: statImport.id,
          };
          return prisma.transaction.upsert({
            where: { bandId_externalKey: { bandId, externalKey: entry.externalKey } },
            create: {
              bandId,
              kind: 'revenue',
              category: entry.category,
              date: new Date(`${entry.month}-01T00:00:00Z`),
              releaseId: entry.releaseId,
              source: 'import',
              externalKey: entry.externalKey,
              createdById: access.user.id,
              ...values,
            },
            update: values,
          });
        }),
      );
    }
  }

  revalidatePath(MUSIC_TABS[0].href, 'layout');
  revalidatePath(FINANCE_TABS[0].href, 'layout');
  return { ok: true, summary: { ...summary, statRows: merged.size, committed: true } };
}

/**
 * Removes the numbers and revenue entries an import saved (rows a later import replaced
 * belong to that one now).
 */
export async function undoImportAction(bandId: string, importId: string): Promise<ActionResult> {
  const access = await authorizeBand(bandId, 'member');
  if (!access) return { ok: false, error: VALIDATION_COPY.notAllowed };
  const found = await prisma.statImport.findFirst({ where: { id: importId, bandId }, select: { id: true } });
  if (!found) return { ok: true };
  await prisma.$transaction([
    prisma.trackStatSnapshot.deleteMany({ where: { bandId, importId } }),
    prisma.transaction.deleteMany({ where: { bandId, importId } }),
    prisma.statImport.delete({ where: { id: importId } }),
  ]);
  revalidatePath(MUSIC_TABS[0].href, 'layout');
  revalidatePath(FINANCE_TABS[0].href, 'layout');
  return { ok: true };
}

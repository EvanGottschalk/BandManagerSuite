import { cache } from 'react';
import { DEFAULT_CURRENCY, IMPORT_LIMITS } from '@config/music';
import { SPOTIFY_PLATFORM_ID } from '@config/integrations';
import type { MediaAsset, Prisma, ReleaseType, StatSource } from '@/generated/prisma/client';
import { monthsBack, monthlyTotals, rangeStart, totalsByTrack, type StatInput } from '@/lib/music/stats';
import { prisma } from '@/server/db/client';
import { getStorage } from '@/server/storage';

// Reads for the Music Manager pages and the AI tools. Every query is scoped to one band.

const YEAR_MONTHS = 12;

export type TrackView = {
  id: string;
  title: string;
  isrc: string | null;
  durationSec: number | null;
  position: number;
  releaseId: string | null;
  spotifyUrl: string | null;
  streams12m: number;
  popularity: number | null;
};

export type ReleaseSummary = {
  id: string;
  title: string;
  type: ReleaseType;
  releaseDate: string | null; // YYYY-MM-DD
  artworkSrc: string | null;
  trackCount: number;
  fromSpotify: boolean;
  streams12m: number;
};

export type ReleaseDetail = ReleaseSummary & {
  upc: string | null;
  label: string | null;
  notes: string | null;
  spotifyUrl: string | null;
  artworkAssetId: string | null;
  tracks: TrackView[];
};

const RELEASE_ORDER: Prisma.ReleaseOrderByWithRelationInput[] = [
  { releaseDate: { sort: 'desc', nulls: 'first' } },
  { createdAt: 'desc' },
];
const TRACK_ORDER: Prisma.TrackOrderByWithRelationInput[] = [{ position: 'asc' }, { createdAt: 'asc' }];

export const dayString = (date: Date | null) => (date ? date.toISOString().slice(0, 10) : null);

/** The release's artwork URL: a signed media-library URL, or the external (Spotify) image. */
async function artworkSrc(release: { artworkUrl: string | null; artworkAsset: MediaAsset | null }) {
  const asset = release.artworkAsset;
  if (asset && asset.status === 'ready') {
    const storage = getStorage();
    if (storage) return storage.getDownloadUrl(asset.storageKey, { contentType: asset.contentType });
  }
  return release.artworkUrl;
}

/** Stat rows as plain numbers (revenue is a Decimal in the database). */
export async function loadStatInputs(
  bandId: string,
  filter: { since?: Date; trackIds?: string[] } = {},
): Promise<StatInput[]> {
  const rows = await prisma.trackStatSnapshot.findMany({
    where: {
      bandId,
      ...(filter.since ? { date: { gte: filter.since } } : {}),
      ...(filter.trackIds ? { trackId: { in: filter.trackIds } } : {}),
    },
    select: {
      trackId: true,
      platform: true,
      date: true,
      source: true,
      streams: true,
      sales: true,
      revenue: true,
      currency: true,
    },
  });
  return rows.map((r) => ({
    trackId: r.trackId,
    platform: r.platform,
    date: r.date.toISOString().slice(0, 10),
    source: r.source as StatSource,
    streams: r.streams,
    sales: r.sales,
    revenue: r.revenue === null ? null : r.revenue.toNumber(),
    currency: r.currency,
  }));
}

/** Streams per track over the last 12 months. */
async function streamsLastYear(bandId: string, now = new Date()): Promise<Map<string, number>> {
  const inputs = await loadStatInputs(bandId, { since: rangeStart(YEAR_MONTHS, now) });
  const cells = monthlyTotals(inputs, 'streams', DEFAULT_CURRENCY);
  return new Map(totalsByTrack(cells, monthsBack(YEAR_MONTHS, now)).map((t) => [t.trackId, t.value]));
}

/** Latest Spotify popularity per track (only when Spotify shares it). */
async function latestPopularity(bandId: string): Promise<Map<string, number>> {
  const rows = await prisma.trackStatSnapshot.findMany({
    where: { bandId, source: 'spotify_api', popularity: { not: null } },
    orderBy: { date: 'desc' },
    distinct: ['trackId'],
    select: { trackId: true, popularity: true },
  });
  return new Map(rows.map((r) => [r.trackId, r.popularity!]));
}

type TrackRow = Awaited<ReturnType<typeof prisma.track.findMany>>[number];

function toTrackView(t: TrackRow, streams: Map<string, number>, popularity: Map<string, number>): TrackView {
  return {
    id: t.id,
    title: t.title,
    isrc: t.isrc,
    durationSec: t.durationSec,
    position: t.position,
    releaseId: t.releaseId,
    spotifyUrl: t.spotifyUrl,
    streams12m: streams.get(t.id) ?? 0,
    popularity: popularity.get(t.id) ?? null,
  };
}

/** Everything the Catalog tab shows. Cached per request. */
export const getCatalog = cache(async (bandId: string) => {
  const [releases, looseTracks, streams, popularity] = await Promise.all([
    prisma.release.findMany({
      where: { bandId },
      orderBy: RELEASE_ORDER,
      include: { artworkAsset: true, tracks: { select: { id: true } } },
    }),
    prisma.track.findMany({ where: { bandId, releaseId: null }, orderBy: TRACK_ORDER }),
    streamsLastYear(bandId),
    latestPopularity(bandId),
  ]);

  const summaries: ReleaseSummary[] = await Promise.all(
    releases.map(async (r) => ({
      id: r.id,
      title: r.title,
      type: r.type,
      releaseDate: dayString(r.releaseDate),
      artworkSrc: await artworkSrc(r),
      trackCount: r.tracks.length,
      fromSpotify: r.spotifyId !== null,
      streams12m: r.tracks.reduce((s, t) => s + (streams.get(t.id) ?? 0), 0),
    })),
  );

  return {
    releases: summaries,
    looseTracks: looseTracks.map((t) => toTrackView(t, streams, popularity)),
  };
});

/** One release with its tracks, or null when it isn't this band's. */
export async function getRelease(bandId: string, releaseId: string): Promise<ReleaseDetail | null> {
  const release = await prisma.release.findFirst({
    where: { id: releaseId, bandId },
    include: { artworkAsset: true, tracks: { orderBy: TRACK_ORDER } },
  });
  if (!release) return null;
  const [streams, popularity] = await Promise.all([streamsLastYear(bandId), latestPopularity(bandId)]);
  const tracks = release.tracks.map((t) => toTrackView(t, streams, popularity));

  return {
    id: release.id,
    title: release.title,
    type: release.type,
    releaseDate: dayString(release.releaseDate),
    artworkSrc: await artworkSrc(release),
    trackCount: tracks.length,
    fromSpotify: release.spotifyId !== null,
    streams12m: tracks.reduce((s, t) => s + t.streams12m, 0),
    upc: release.upc,
    label: release.label,
    notes: release.notes,
    spotifyUrl: release.spotifyUrl,
    artworkAssetId: release.artworkAssetId,
    tracks,
  };
}

/** Every track with its release title, for pickers (stats comparison, import, AI tools). */
export async function listTrackOptions(bandId: string) {
  const tracks = await prisma.track.findMany({
    where: { bandId },
    orderBy: [{ release: { releaseDate: { sort: 'desc', nulls: 'first' } } }, ...TRACK_ORDER],
    select: { id: true, title: true, isrc: true, release: { select: { title: true } } },
  });
  return tracks.map((t) => ({ id: t.id, title: t.title, isrc: t.isrc, releaseTitle: t.release?.title ?? null }));
}

export type TrackOption = Awaited<ReturnType<typeof listTrackOptions>>[number];

/** Image files in the media library, for the artwork picker. */
export async function listImageAssets(bandId: string) {
  const storage = getStorage();
  const assets = await prisma.mediaAsset.findMany({
    where: { bandId, status: 'ready', kind: { in: ['photo', 'logo'] } },
    orderBy: { createdAt: 'desc' },
  });
  return Promise.all(
    assets.map(async (a) => ({
      id: a.id,
      fileName: a.fileName,
      viewUrl: storage ? await storage.getDownloadUrl(a.storageKey, { contentType: a.contentType }) : null,
    })),
  );
}

export type ImageAssetOption = Awaited<ReturnType<typeof listImageAssets>>[number];

/** Stat inputs for the Stats tab and the AI tools, for a number of months back. */
export async function loadStatsForRange(bandId: string, months: number, now = new Date()) {
  return loadStatInputs(bandId, { since: rangeStart(months, now) });
}

/** The band's Spotify link, or null. */
export async function getSpotifyConnection(bandId: string) {
  return prisma.platformConnection.findUnique({
    where: { bandId_platform: { bandId, platform: SPOTIFY_PLATFORM_ID } },
  });
}

/** Latest artist-level Spotify numbers, when Spotify shares them. */
export async function latestPlatformStats(bandId: string) {
  return prisma.platformStatSnapshot.findFirst({
    where: { bandId, platform: SPOTIFY_PLATFORM_ID },
    orderBy: { date: 'desc' },
  });
}

/** True when the band has any stats rows at all. */
export async function hasAnyStats(bandId: string): Promise<boolean> {
  return (await prisma.trackStatSnapshot.findFirst({ where: { bandId }, select: { id: true } })) !== null;
}

/** Recent CSV imports, newest first. */
export async function listImports(bandId: string) {
  return prisma.statImport.findMany({
    where: { bandId },
    orderBy: { createdAt: 'desc' },
    take: IMPORT_LIMITS.historyShown,
    include: { createdBy: { select: { name: true, email: true } } },
  });
}

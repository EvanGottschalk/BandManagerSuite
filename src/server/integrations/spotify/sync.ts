import {
  SPOTIFY_ALBUM_TYPES,
  SPOTIFY_EP_MIN_TRACKS,
  SPOTIFY_INCLUDE_GROUPS,
  SPOTIFY_LIMITS,
  SPOTIFY_PLATFORM_ID,
} from '@config/integrations';
import { RELEASE_FORM_LIMITS, TRACK_FORM_LIMITS, UPC_PATTERN } from '@config/music';
import type { ReleaseType } from '@/generated/prisma/enums';
import { normalizeIsrc, normalizeTitle } from '@/lib/music/importer';
import { prisma } from '@/server/db/client';
import {
  SpotifyError,
  getAlbum,
  getArtist,
  getArtistAlbums,
  getTrack,
  largestImage,
  spotifyAll,
  type SpotifyAlbum,
  type SpotifySimpleAlbum,
} from './client';

// Syncs a band's catalog from its linked Spotify artist.
// - New Spotify releases are created; releases the band added by hand are linked instead when
//   the UPC or title matches. Tracks likewise (including tracks a stats import created).
// - Fields the band edited are kept: the sync only fills empty ones, except Spotify links and artwork URLs.
// - ISRCs come from single-track lookups (the album track list doesn't include them).
// - Followers and popularity are stored only when Spotify sends them (not for Development Mode apps).

export type SyncResult = { releases: number; tracks: number; updated: number };

const todayUtc = () => new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);

/** Spotify release_date ("2026", "2026-03", "2026-03-14") → a UTC date. */
export function spotifyReleaseDate(album: Pick<SpotifySimpleAlbum, 'release_date' | 'release_date_precision'>): Date | null {
  const parts = album.release_date.split('-');
  const year = parts[0];
  if (!year || !/^\d{4}$/.test(year)) return null;
  const month = album.release_date_precision === 'year' ? '01' : (parts[1] ?? '01');
  const day = album.release_date_precision === 'day' ? (parts[2] ?? '01') : '01';
  const date = new Date(`${year}-${month}-${day}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Spotify album_type → our release type ("single" with several tracks → EP). */
export function spotifyReleaseType(album: Pick<SpotifySimpleAlbum, 'album_type' | 'total_tracks'>): ReleaseType {
  const mapped = SPOTIFY_ALBUM_TYPES[album.album_type as keyof typeof SPOTIFY_ALBUM_TYPES] ?? 'album';
  return mapped === 'single' && album.total_tracks >= SPOTIFY_EP_MIN_TRACKS ? 'ep' : mapped;
}

/** Runs `fn` over items with at most `limit` in flight. */
async function mapLimit<T>(items: readonly T[], limit: number, fn: (item: T) => Promise<void>) {
  let index = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (index < items.length) await fn(items[index++]!);
  });
  await Promise.all(workers);
}

async function syncAlbumTracks(bandId: string, releaseId: string, album: SpotifyAlbum, result: SyncResult) {
  const spotifyTracks = await spotifyAll(album.tracks, TRACK_FORM_LIMITS.maxTracksPerRelease);
  spotifyTracks.sort((a, b) => a.disc_number - b.disc_number || a.track_number - b.track_number);

  // Candidates to link: this release's tracks and tracks with no release (e.g. from an import).
  const candidates = await prisma.track.findMany({
    where: { bandId, spotifyId: null, OR: [{ releaseId }, { releaseId: null }] },
    select: { id: true, title: true, durationSec: true },
  });
  const byTitle = new Map(candidates.map((t) => [normalizeTitle(t.title), t]));
  const total = await prisma.track.count({ where: { bandId } });
  let created = 0;

  for (const [index, st] of spotifyTracks.entries()) {
    const existing = await prisma.track.findUnique({ where: { bandId_spotifyId: { bandId, spotifyId: st.id } } });
    if (existing) continue;
    const durationSec = Math.round(st.duration_ms / 1000);
    const spotifyUrl = st.external_urls?.spotify ?? null;
    const match = byTitle.get(normalizeTitle(st.name));
    if (match) {
      byTitle.delete(normalizeTitle(st.name));
      await prisma.track.update({
        where: { id: match.id },
        data: { spotifyId: st.id, spotifyUrl, releaseId, position: index, durationSec: match.durationSec ?? durationSec },
      });
      result.updated++;
      continue;
    }
    if (total + created >= TRACK_FORM_LIMITS.maxTracks) break;
    await prisma.track.create({
      data: {
        bandId,
        releaseId,
        title: st.name.slice(0, TRACK_FORM_LIMITS.titleMaxLength),
        durationSec,
        position: index,
        spotifyId: st.id,
        spotifyUrl,
      },
    });
    created++;
    result.tracks++;
  }
}

async function syncRelease(bandId: string, simple: SpotifySimpleAlbum, result: SyncResult) {
  const artworkUrl = largestImage(simple.images);
  const spotifyUrl = simple.external_urls?.spotify ?? null;

  const linked = await prisma.release.findUnique({ where: { bandId_spotifyId: { bandId, spotifyId: simple.id } } });
  if (linked) {
    // Keep links and artwork current. Track lists of known releases rarely change, so
    // they're only re-read when the release has no tracks yet.
    await prisma.release.update({ where: { id: linked.id }, data: { artworkUrl, spotifyUrl } });
    const hasTracks = await prisma.track.count({ where: { releaseId: linked.id } });
    if (!hasTracks) await syncAlbumTracks(bandId, linked.id, await getAlbum(simple.id), result);
    return;
  }

  const album = await getAlbum(simple.id);
  const upcRaw = album.external_ids?.upc ?? album.external_ids?.ean ?? null;
  const upc = upcRaw && UPC_PATTERN.test(upcRaw) ? upcRaw : null;
  const releaseDate = spotifyReleaseDate(album);

  // A release the band added by hand: same UPC, or same title.
  const manual = await prisma.release.findMany({ where: { bandId, spotifyId: null } });
  const match =
    (upc && manual.find((r) => r.upc === upc)) || manual.find((r) => normalizeTitle(r.title) === normalizeTitle(album.name));

  let releaseId: string;
  if (match) {
    await prisma.release.update({
      where: { id: match.id },
      data: {
        spotifyId: album.id,
        spotifyUrl,
        artworkUrl,
        upc: match.upc ?? upc,
        releaseDate: match.releaseDate ?? releaseDate,
        label: match.label ?? album.label ?? null,
      },
    });
    releaseId = match.id;
    result.updated++;
  } else {
    const count = await prisma.release.count({ where: { bandId } });
    if (count >= RELEASE_FORM_LIMITS.maxReleases) return;
    const created = await prisma.release.create({
      data: {
        bandId,
        title: album.name.slice(0, RELEASE_FORM_LIMITS.titleMaxLength),
        type: spotifyReleaseType(album),
        releaseDate,
        upc,
        label: album.label?.slice(0, RELEASE_FORM_LIMITS.labelMaxLength) ?? null,
        artworkUrl,
        spotifyId: album.id,
        spotifyUrl,
      },
    });
    releaseId = created.id;
    result.releases++;
  }
  await syncAlbumTracks(bandId, releaseId, album, result);
}

/** Fills ISRCs (and records popularity when Spotify shares it) with single-track lookups. */
async function lookUpTracks(bandId: string, result: SyncResult) {
  const missingIsrc = await prisma.track.findMany({
    where: { bandId, spotifyId: { not: null }, isrc: null },
    select: { id: true, spotifyId: true },
    take: SPOTIFY_LIMITS.maxTrackLookups,
  });
  const date = todayUtc();
  let popularityShared = false;

  const lookUp = async (t: { id: string; spotifyId: string | null }) => {
    const track = await getTrack(t.spotifyId!);
    const isrc = normalizeIsrc(track.external_ids?.isrc);
    if (isrc) {
      await prisma.track.updateMany({ where: { id: t.id, isrc: null }, data: { isrc } });
      result.updated++;
    }
    if (typeof track.popularity === 'number') {
      popularityShared = true;
      await prisma.trackStatSnapshot.upsert({
        where: {
          trackId_platform_granularity_date_source: {
            trackId: t.id,
            platform: SPOTIFY_PLATFORM_ID,
            granularity: 'day',
            date,
            source: 'spotify_api',
          },
        },
        create: {
          bandId,
          trackId: t.id,
          platform: SPOTIFY_PLATFORM_ID,
          granularity: 'day',
          date,
          source: 'spotify_api',
          popularity: track.popularity,
        },
        update: { popularity: track.popularity },
      });
    }
  };
  await mapLimit(missingIsrc, SPOTIFY_LIMITS.lookupConcurrency, lookUp);

  // With extended Spotify access, look up the rest too so popularity is tracked daily.
  const remaining = SPOTIFY_LIMITS.maxTrackLookups - missingIsrc.length;
  const probe = missingIsrc.length > 0 ? popularityShared : await probePopularity(bandId);
  if (probe && remaining > 0) {
    const others = await prisma.track.findMany({
      where: { bandId, spotifyId: { not: null }, id: { notIn: missingIsrc.map((t) => t.id) } },
      select: { id: true, spotifyId: true },
      take: remaining,
    });
    await mapLimit(others, SPOTIFY_LIMITS.lookupConcurrency, lookUp);
  }
}

/** One lookup to see whether Spotify sends popularity to this app. */
async function probePopularity(bandId: string): Promise<boolean> {
  const one = await prisma.track.findFirst({ where: { bandId, spotifyId: { not: null } }, select: { spotifyId: true } });
  if (!one?.spotifyId) return false;
  return typeof (await getTrack(one.spotifyId)).popularity === 'number';
}

/** Syncs the band's linked Spotify artist. Records the outcome on the connection; rethrows errors. */
export async function syncSpotifyCatalog(bandId: string): Promise<SyncResult | null> {
  const connection = await prisma.platformConnection.findUnique({
    where: { bandId_platform: { bandId, platform: SPOTIFY_PLATFORM_ID } },
  });
  if (!connection) return null;
  const result: SyncResult = { releases: 0, tracks: 0, updated: 0 };

  try {
    const artist = await getArtist(connection.accountId);
    await prisma.platformConnection.update({
      where: { id: connection.id },
      data: {
        accountName: artist.name,
        imageUrl: largestImage(artist.images),
        accountUrl: artist.external_urls?.spotify ?? connection.accountUrl,
      },
    });

    const followers = artist.followers?.total ?? null;
    const popularity = typeof artist.popularity === 'number' ? artist.popularity : null;
    if (followers !== null || popularity !== null) {
      const date = todayUtc();
      await prisma.platformStatSnapshot.upsert({
        where: { bandId_platform_date: { bandId, platform: SPOTIFY_PLATFORM_ID, date } },
        create: { bandId, platform: SPOTIFY_PLATFORM_ID, date, followers, popularity },
        update: { followers, popularity },
      });
    }

    const albums = await getArtistAlbums(connection.accountId, SPOTIFY_INCLUDE_GROUPS, SPOTIFY_LIMITS.maxReleases);
    const seen = new Set<string>();
    for (const album of albums) {
      if (seen.has(album.id)) continue;
      seen.add(album.id);
      await syncRelease(bandId, album, result);
    }
    await lookUpTracks(bandId, result);

    await prisma.platformConnection.update({
      where: { id: connection.id },
      data: { lastSyncedAt: new Date(), lastSyncOk: true, lastSyncDetail: null },
    });
    return result;
  } catch (error) {
    const detail = error instanceof SpotifyError ? error.kind : 'failed';
    await prisma.platformConnection
      .update({ where: { id: connection.id }, data: { lastSyncedAt: new Date(), lastSyncOk: false, lastSyncDetail: detail } })
      .catch(() => undefined);
    throw error;
  }
}

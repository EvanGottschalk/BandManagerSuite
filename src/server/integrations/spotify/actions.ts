'use server';

import { revalidatePath } from 'next/cache';
import { SPOTIFY_COPY, VALIDATION_COPY } from '@config/copy';
import { SPOTIFY_API, SPOTIFY_ID_PATTERN, SPOTIFY_PLATFORM_ID } from '@config/integrations';
import { MUSIC_TABS } from '@config/music';
import { authorizeBand } from '@/server/auth/guard';
import { prisma } from '@/server/db/client';
import type { ActionResult } from '@/server/forms';
import {
  SpotifyError,
  getArtist,
  largestImage,
  parseArtistReference,
  searchArtists,
  type SpotifyArtist,
} from './client';
import { syncSpotifyCatalog, type SyncResult } from './sync';

export type ArtistOption = { id: string; name: string; imageUrl: string | null; url: string; followers: number | null };

const SEARCH_MAX_CHARS = 200;

function toOption(a: SpotifyArtist): ArtistOption {
  return {
    id: a.id,
    name: a.name,
    imageUrl: largestImage(a.images),
    url: a.external_urls?.spotify ?? `${SPOTIFY_API.artistUrlPrefix}${a.id}`,
    followers: a.followers?.total ?? null,
  };
}

function errorMessage(error: unknown): string {
  if (error instanceof SpotifyError) return SPOTIFY_COPY.errors[error.kind];
  console.error('[spotify]', error);
  return SPOTIFY_COPY.errors.failed;
}

export async function searchSpotifyArtistsAction(
  bandId: string,
  query: string,
): Promise<{ ok: true; artists: ArtistOption[] } | { ok: false; error: string }> {
  const access = await authorizeBand(bandId, 'member');
  if (!access) return { ok: false, error: VALIDATION_COPY.notAllowed };
  const text = String(query).trim().slice(0, SEARCH_MAX_CHARS);
  if (!text) return { ok: true, artists: [] };
  try {
    const id = parseArtistReference(text);
    const artists = id ? [await getArtist(id)] : await searchArtists(text);
    return { ok: true, artists: artists.map(toOption) };
  } catch (error) {
    if (error instanceof SpotifyError && error.kind === 'notFound') return { ok: true, artists: [] };
    return { ok: false, error: errorMessage(error) };
  }
}

function revalidateMusic() {
  revalidatePath(MUSIC_TABS[0].href, 'layout');
}

/** Links the band to a Spotify artist, then runs the first sync. */
export async function linkSpotifyArtistAction(
  bandId: string,
  artistId: string,
): Promise<{ ok: true; result: SyncResult | null; syncError?: string } | { ok: false; error: string }> {
  const access = await authorizeBand(bandId, 'member');
  if (!access) return { ok: false, error: VALIDATION_COPY.notAllowed };
  if (!SPOTIFY_ID_PATTERN.test(artistId)) return { ok: false, error: SPOTIFY_COPY.errors.notFound };

  const existing = await prisma.platformConnection.findUnique({
    where: { bandId_platform: { bandId, platform: SPOTIFY_PLATFORM_ID } },
  });
  if (existing) return { ok: false, error: SPOTIFY_COPY.errors.alreadyLinked };

  let artist: SpotifyArtist;
  try {
    artist = await getArtist(artistId);
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }

  await prisma.platformConnection.create({
    data: {
      bandId,
      platform: SPOTIFY_PLATFORM_ID,
      accountId: artist.id,
      accountName: artist.name,
      accountUrl: artist.external_urls?.spotify ?? `${SPOTIFY_API.artistUrlPrefix}${artist.id}`,
      imageUrl: largestImage(artist.images),
    },
  });

  try {
    const result = await syncSpotifyCatalog(bandId);
    revalidateMusic();
    return { ok: true, result };
  } catch (error) {
    // The link stays; the page shows the failed sync and offers "Sync now".
    revalidateMusic();
    return { ok: true, result: null, syncError: errorMessage(error) };
  }
}

export async function syncSpotifyNowAction(
  bandId: string,
): Promise<{ ok: true; result: SyncResult | null } | { ok: false; error: string }> {
  const access = await authorizeBand(bandId, 'member');
  if (!access) return { ok: false, error: VALIDATION_COPY.notAllowed };
  try {
    const result = await syncSpotifyCatalog(bandId);
    revalidateMusic();
    return { ok: true, result };
  } catch (error) {
    revalidateMusic();
    return { ok: false, error: errorMessage(error) };
  }
}

/** Removes the link. Releases and tracks stay (with their Spotify ids, so relinking doesn't duplicate them). */
export async function unlinkSpotifyAction(bandId: string): Promise<ActionResult> {
  const access = await authorizeBand(bandId, 'member');
  if (!access) return { ok: false, error: VALIDATION_COPY.notAllowed };
  await prisma.platformConnection.deleteMany({ where: { bandId, platform: SPOTIFY_PLATFORM_ID } });
  revalidateMusic();
  return { ok: true };
}

import {
  SPOTIFY_API,
  SPOTIFY_ARTIST_URL_PATTERN,
  SPOTIFY_ID_PATTERN,
  SPOTIFY_LIMITS,
  SPOTIFY_URI_PATTERN,
} from '@config/integrations';

// Minimal Spotify Web API client (Client Credentials flow: an app token, no user sign-in).
// Only the endpoints the catalog sync needs. Fields Spotify stopped sending to Development
// Mode apps in February 2026 (followers, popularity) are optional in these types.

export class SpotifyError extends Error {
  constructor(
    public readonly kind: 'notConfigured' | 'rateLimited' | 'notFound' | 'failed',
    message: string,
  ) {
    super(message);
    this.name = 'SpotifyError';
  }
}

export type SpotifyImage = { url: string; width: number | null; height: number | null };

export type SpotifyArtist = {
  id: string;
  name: string;
  images?: SpotifyImage[];
  external_urls?: { spotify?: string };
  followers?: { total: number | null };
  popularity?: number;
  genres?: string[];
};

export type SpotifySimpleAlbum = {
  id: string;
  name: string;
  album_type: string;
  release_date: string;
  release_date_precision: 'year' | 'month' | 'day';
  total_tracks: number;
  images?: SpotifyImage[];
  external_urls?: { spotify?: string };
};

export type SpotifySimpleTrack = {
  id: string;
  name: string;
  track_number: number;
  disc_number: number;
  duration_ms: number;
  external_urls?: { spotify?: string };
};

export type SpotifyAlbum = SpotifySimpleAlbum & {
  external_ids?: { upc?: string; ean?: string };
  label?: string;
  popularity?: number;
  tracks: SpotifyPage<SpotifySimpleTrack>;
};

export type SpotifyTrack = SpotifySimpleTrack & {
  external_ids?: { isrc?: string };
  popularity?: number;
};

export type SpotifyPage<T> = { items: T[]; next: string | null; total: number };

/** True when the server has Spotify app credentials. */
export function isSpotifyConfigured(): boolean {
  return Boolean(process.env.SPOTIFY_CLIENT_ID && process.env.SPOTIFY_CLIENT_SECRET);
}

let token: { value: string; expiresAt: number } | null = null;
const MS_PER_SECOND = 1000;
const HTTP_UNAUTHORIZED = 401;
const HTTP_NOT_FOUND = 404;
const HTTP_TOO_MANY = 429;
const HTTP_SERVER_ERROR = 500;

async function getToken(): Promise<string> {
  const id = process.env.SPOTIFY_CLIENT_ID;
  const secret = process.env.SPOTIFY_CLIENT_SECRET;
  if (!id || !secret) throw new SpotifyError('notConfigured', 'Spotify credentials are missing');
  if (token && token.expiresAt > Date.now()) return token.value;

  const response = await fetch(SPOTIFY_API.tokenUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`,
    },
    body: new URLSearchParams({ grant_type: 'client_credentials' }),
    signal: AbortSignal.timeout(SPOTIFY_LIMITS.requestTimeoutMs),
    cache: 'no-store',
  });
  if (!response.ok) throw new SpotifyError('failed', `Token request failed (${response.status})`);
  const body = (await response.json()) as { access_token: string; expires_in: number };
  token = {
    value: body.access_token,
    expiresAt: Date.now() + (body.expires_in - SPOTIFY_LIMITS.tokenRefreshMarginSeconds) * MS_PER_SECOND,
  };
  return token.value;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** GET a Spotify API path (or a full `next` URL from a page), retrying on 429 and 5xx. */
export async function spotifyGet<T>(pathOrUrl: string, params?: Record<string, string | number>): Promise<T> {
  const url = new URL(pathOrUrl.startsWith(SPOTIFY_API.baseUrl) ? pathOrUrl : `${SPOTIFY_API.baseUrl}${pathOrUrl}`);
  for (const [key, value] of Object.entries(params ?? {})) url.searchParams.set(key, String(value));

  for (let attempt = 0; ; attempt++) {
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${await getToken()}` },
      signal: AbortSignal.timeout(SPOTIFY_LIMITS.requestTimeoutMs),
      cache: 'no-store',
    });
    if (response.ok) return (await response.json()) as T;

    if (response.status === HTTP_UNAUTHORIZED && attempt === 0) {
      token = null; // Expired or revoked: get a fresh token once.
      continue;
    }
    if (response.status === HTTP_NOT_FOUND) throw new SpotifyError('notFound', `Not found: ${url.pathname}`);

    const retryable = response.status === HTTP_TOO_MANY || response.status >= HTTP_SERVER_ERROR;
    if (retryable && attempt < SPOTIFY_LIMITS.maxRetries) {
      const retryAfter = Number(response.headers.get('retry-after')) || SPOTIFY_LIMITS.retryFallbackSeconds;
      if (retryAfter <= SPOTIFY_LIMITS.maxRetryWaitSeconds) {
        await sleep(retryAfter * MS_PER_SECOND);
        continue;
      }
    }
    if (response.status === HTTP_TOO_MANY) throw new SpotifyError('rateLimited', 'Rate limited');
    throw new SpotifyError('failed', `Spotify request failed (${response.status}) ${url.pathname}`);
  }
}

/** Every item of a paged list, following `next` links, up to `max` items. */
export async function spotifyAll<T>(first: SpotifyPage<T>, max: number): Promise<T[]> {
  const items = [...first.items];
  let next = first.next;
  while (next && items.length < max) {
    const page = await spotifyGet<SpotifyPage<T>>(next);
    items.push(...page.items);
    next = page.next;
  }
  return items.slice(0, max);
}

export async function searchArtists(query: string): Promise<SpotifyArtist[]> {
  const result = await spotifyGet<{ artists: SpotifyPage<SpotifyArtist> }>('/search', {
    q: query,
    type: 'artist',
    limit: SPOTIFY_LIMITS.searchResults,
  });
  return result.artists.items;
}

export const getArtist = (id: string) => spotifyGet<SpotifyArtist>(`/artists/${encodeURIComponent(id)}`);
export const getAlbum = (id: string) => spotifyGet<SpotifyAlbum>(`/albums/${encodeURIComponent(id)}`);
export const getTrack = (id: string) => spotifyGet<SpotifyTrack>(`/tracks/${encodeURIComponent(id)}`);

export async function getArtistAlbums(artistId: string, includeGroups: string, max: number) {
  const first = await spotifyGet<SpotifyPage<SpotifySimpleAlbum>>(`/artists/${encodeURIComponent(artistId)}/albums`, {
    include_groups: includeGroups,
    limit: SPOTIFY_LIMITS.pageSize,
  });
  return spotifyAll(first, max);
}

/** An artist id from a pasted link, URI, or bare id; null when the text is a name to search. */
export function parseArtistReference(text: string): string | null {
  const trimmed = text.trim();
  return (
    trimmed.match(SPOTIFY_ARTIST_URL_PATTERN)?.[1] ??
    trimmed.match(SPOTIFY_URI_PATTERN)?.[1] ??
    (SPOTIFY_ID_PATTERN.test(trimmed) ? trimmed : null)
  );
}

/** The largest image (Spotify lists them largest first, but don't rely on it). */
export function largestImage(images: SpotifyImage[] | undefined): string | null {
  if (!images?.length) return null;
  return [...images].sort((a, b) => (b.width ?? 0) - (a.width ?? 0))[0]!.url;
}

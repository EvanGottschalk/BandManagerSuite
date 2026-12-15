// Outside platforms and background jobs. Secrets (client ids, keys) live in .env, see .env.example.

// ---------------------------------------------------------------------------
// Spotify Web API (catalog sync). Uses the Client Credentials flow: an app token, no user sign-in.
//
// Since February 2026, apps in Spotify's Development Mode no longer receive artist `followers`
// or `popularity`, or track/album `popularity`, and search returns at most 10 results per page.
// The sync stores those numbers only when Spotify includes them (apps with extended access).
// ---------------------------------------------------------------------------
export const SPOTIFY_PLATFORM_ID = 'spotify';

export const SPOTIFY_API = {
  tokenUrl: 'https://accounts.spotify.com/api/token',
  baseUrl: 'https://api.spotify.com/v1',
  artistUrlPrefix: 'https://open.spotify.com/artist/',
} as const;

// Accepted forms of an artist link pasted into the search box (the id is the last path segment).
export const SPOTIFY_ARTIST_URL_PATTERN = /open\.spotify\.com\/(?:intl-[a-z-]+\/)?artist\/([A-Za-z0-9]{22})/;
export const SPOTIFY_URI_PATTERN = /^spotify:artist:([A-Za-z0-9]{22})$/;
export const SPOTIFY_ID_PATTERN = /^[A-Za-z0-9]{22}$/;

export const SPOTIFY_LIMITS = {
  searchResults: 10, // Spotify's maximum page size for search since Feb 2026
  pageSize: 10, // Albums per page when listing an artist's releases
  maxReleases: 100, // Stop after this many releases per sync
  maxTrackLookups: 250, // Single-track lookups per sync (for ISRCs and popularity)
  lookupConcurrency: 4,
  maxRetries: 3, // Retries after a 429 (rate limited) or 5xx
  retryFallbackSeconds: 2, // When a 429 has no Retry-After header
  maxRetryWaitSeconds: 30, // Give up rather than wait longer than this
  requestTimeoutMs: 15_000,
  tokenRefreshMarginSeconds: 60, // Renew the app token this long before it expires
} as const;

// Which of an artist's releases to import (Spotify `include_groups`). "appears_on" is left out on purpose.
export const SPOTIFY_INCLUDE_GROUPS = 'album,single,compilation';

// Spotify album_type → our release type.
export const SPOTIFY_ALBUM_TYPES = {
  album: 'album',
  single: 'single',
  compilation: 'compilation',
} as const;

// Spotify calls an EP a "single"; releases with at least this many tracks become EPs instead.
export const SPOTIFY_EP_MIN_TRACKS = 4;

// ---------------------------------------------------------------------------
// Inngest (background jobs). Runs the daily Spotify sync.
// Local development: run the Inngest dev server on a port in our range, e.g.
//   npx inngest-cli@latest dev --port 18020 -u http://localhost:18000/api/inngest
// and set INNGEST_DEV=http://localhost:18020 in .env.
// ---------------------------------------------------------------------------
export const INNGEST_APP_ID = 'band-manager-suite';
export const INNGEST_ROUTE = '/api/inngest';

export const JOB_EVENTS = {
  spotifySyncBand: 'music/spotify.sync-band',
  outreachSendMessage: 'outreach/message.send', // One scheduled email that is due
  socialPublishPost: 'social/post.publish', // One scheduled post that is due (or still processing)
  socialSyncBand: 'social/sync-band', // One band's followers and post numbers
} as const;

export const JOB_SCHEDULES = {
  spotifyDailySync: 'TZ=UTC 0 6 * * *', // Every day at 06:00 UTC
  outreachScheduledSends: '*/10 * * * *', // Every 10 minutes: send scheduled outreach emails that are due
  socialScheduledPosts: '*/5 * * * *', // Every 5 minutes: publish scheduled posts that are due
  socialDailySync: 'TZ=UTC 0 7 * * *', // Every day at 07:00 UTC: followers and post numbers
  notifyDailyDigest: 'TZ=UTC 0 8 * * *', // Every day at 08:00 UTC: follow-ups due, tomorrow's gigs
} as const;

export const JOB_LIMITS = {
  spotifySyncConcurrency: 2, // Bands synced at the same time
  spotifySyncRetries: 2,
  outreachDueBatch: 200, // Scheduled emails picked up per run
  outreachSendConcurrency: 5,
  outreachSendRetries: 2,
  socialDueBatch: 100, // Posts picked up per run
  socialPublishConcurrency: 5,
  // Publishing does its own retries (SOCIAL_PUBLISH in config/social.ts), so a platform never
  // gets the same post twice from a blind retry.
  socialPublishRetries: 0,
  socialSyncConcurrency: 3,
  socialSyncRetries: 1,
} as const;

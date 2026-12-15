// Social Media Promotion (Phase 7): routes, platforms and their post rules, goals, tones,
// statuses, publishing, analytics, and the platforms' API settings. Interface text:
// config/copy.ts (SOCIAL_*_COPY). AI prompts: config/ai_prompts.ts. Secrets (app ids, client
// secrets, the token key) live in .env, see .env.example.
import type { SocialPostStatus } from '@/generated/prisma/enums';

// ---------------------------------------------------------------------------
// Routes and URL params
// ---------------------------------------------------------------------------
export const SOCIAL_ROUTE_PREFIX = '/promotion/social';
export const SOCIAL_POST_ROUTE_PREFIX = `${SOCIAL_ROUTE_PREFIX}/posts`;
export const SOCIAL_CALENDAR_ROUTE = `${SOCIAL_ROUTE_PREFIX}/calendar`;
export const SOCIAL_CREATE_ROUTE = `${SOCIAL_ROUTE_PREFIX}/create`;
export const SOCIAL_ANALYTICS_ROUTE = `${SOCIAL_ROUTE_PREFIX}/analytics`;
export const SOCIAL_CONNECTIONS_ROUTE = `${SOCIAL_ROUTE_PREFIX}/connections`;

// Section tabs. Post pages sit under Posts.
export const SOCIAL_TABS = [
  { id: 'posts', label: 'Posts', href: SOCIAL_ROUTE_PREFIX, activeUnder: SOCIAL_POST_ROUTE_PREFIX },
  { id: 'calendar', label: 'Calendar', href: SOCIAL_CALENDAR_ROUTE },
  { id: 'create', label: 'Create', href: SOCIAL_CREATE_ROUTE },
  { id: 'analytics', label: 'Analytics', href: SOCIAL_ANALYTICS_ROUTE },
  { id: 'connections', label: 'Connections', href: SOCIAL_CONNECTIONS_ROUTE },
] as const;

// Posts: /promotion/social?view=review&platform=instagram&batch=<id>&more=2
export const SOCIAL_POSTS_PARAMS = { view: 'view', platform: 'platform', batch: 'batch', more: 'more' } as const;
// Calendar: /promotion/social/calendar?view=week&date=2026-12-14 (any day in the month or week)
export const SOCIAL_CALENDAR_PARAMS = { view: 'view', date: 'date' } as const;
// Create: /promotion/social/create?goal=gig_promo&gig=<id> (from a gig or release page)
export const SOCIAL_CREATE_PARAMS = { goal: 'goal', release: 'release', gig: 'gig' } as const;
// Analytics: /promotion/social/analytics?range=90
export const SOCIAL_ANALYTICS_PARAMS = { range: 'range' } as const;
// Connections: set by the OAuth callback (?connected=instagram, ?error=denied, ?pick=facebook)
export const SOCIAL_CONNECTION_PARAMS = { connected: 'connected', error: 'error', pick: 'pick' } as const;

// ---------------------------------------------------------------------------
// Platforms
// ---------------------------------------------------------------------------
export const SOCIAL_PLATFORM_IDS = ['instagram', 'facebook', 'tiktok', 'youtube'] as const;
export type SocialPlatformId = (typeof SOCIAL_PLATFORM_IDS)[number];

// What a post is, from its media: no media, one image, several files, or one video.
export const SOCIAL_FORMATS = [
  { id: 'text', label: 'Text' },
  { id: 'photo', label: 'Photo' },
  { id: 'carousel', label: 'Carousel' },
  { id: 'video', label: 'Video' },
] as const;
export type SocialFormat = (typeof SOCIAL_FORMATS)[number]['id'];

export type SocialPlatform = {
  id: SocialPlatformId;
  label: string;
  formats: readonly SocialFormat[]; // What the platform takes (and the app can publish)
  captionMax: number; // Characters, hashtags included
  captionTarget: number; // What the AI aims for
  hashtagsMax: number;
  title: 'required' | 'photo' | 'none'; // YouTube needs a title; TikTok photo posts have one
  titleMax: number;
  mediaMax: number; // Files in one post
  carouselVideos: boolean; // Videos allowed inside a carousel
  bestHour: number; // Default local hour for planned posts (0–23)
  chartSlot: number; // Fixed chart color slot (config/theme.ts CHART_SERIES_KEYS)
  homeUrl: string; // "Open <platform>" when posting by hand
};

export const SOCIAL_PLATFORMS: readonly SocialPlatform[] = [
  {
    id: 'instagram',
    label: 'Instagram',
    formats: ['photo', 'carousel', 'video'],
    captionMax: 2200,
    captionTarget: 600,
    hashtagsMax: 30,
    title: 'none',
    titleMax: 0,
    mediaMax: 10,
    carouselVideos: true,
    bestHour: 18,
    chartSlot: 0,
    homeUrl: 'https://www.instagram.com/',
  },
  {
    id: 'facebook',
    label: 'Facebook',
    formats: ['text', 'photo', 'video'],
    captionMax: 5000,
    captionTarget: 400,
    hashtagsMax: 5,
    title: 'none',
    titleMax: 0,
    mediaMax: 1,
    carouselVideos: false,
    bestHour: 12,
    chartSlot: 1,
    homeUrl: 'https://www.facebook.com/',
  },
  {
    id: 'tiktok',
    label: 'TikTok',
    formats: ['video', 'photo', 'carousel'],
    captionMax: 2200,
    captionTarget: 300,
    hashtagsMax: 8,
    title: 'photo',
    titleMax: 90,
    mediaMax: 10,
    carouselVideos: false,
    bestHour: 19,
    chartSlot: 2,
    homeUrl: 'https://www.tiktok.com/upload',
  },
  {
    id: 'youtube',
    label: 'YouTube',
    formats: ['video'],
    captionMax: 5000,
    captionTarget: 800,
    hashtagsMax: 15,
    title: 'required',
    titleMax: 100,
    mediaMax: 1,
    carouselVideos: false,
    bestHour: 16,
    chartSlot: 3,
    homeUrl: 'https://studio.youtube.com/',
  },
];

// ---------------------------------------------------------------------------
// Goals, tones, statuses
// ---------------------------------------------------------------------------
export const SOCIAL_GOALS = [
  { id: 'release_hype', label: 'Release hype', hint: 'Build up to a release, then keep it going after it’s out.', needs: 'release' },
  { id: 'gig_promo', label: 'Gig promo', hint: 'Sell tickets and get people to a show.', needs: 'gig' },
  { id: 'behind_scenes', label: 'Behind the scenes', hint: 'Rehearsals, studio days, the van, the people.', needs: null },
  { id: 'announcement', label: 'Announcement', hint: 'News: a signing, a tour, a video, a lineup change.', needs: null },
  { id: 'fan_engagement', label: 'Fan engagement', hint: 'Questions, polls, thank-yous, and fan shout-outs.', needs: null },
  { id: 'throwback', label: 'Throwback', hint: 'Old photos, early songs, and band history.', needs: null },
] as const;
export type SocialGoalId = (typeof SOCIAL_GOALS)[number]['id'];

export const SOCIAL_TONES = [
  { id: 'hype', label: 'Hype' },
  { id: 'warm', label: 'Warm' },
  { id: 'funny', label: 'Funny' },
  { id: 'artsy', label: 'Artsy' },
  { id: 'straight', label: 'Straight to the point' },
] as const;
export type SocialToneId = (typeof SOCIAL_TONES)[number]['id'];

// Status chips. `tone` picks the chip style (src/components/ui/ToneChip.tsx).
export const SOCIAL_POST_STATUSES: readonly {
  id: SocialPostStatus;
  label: string;
  hint: string;
  tone: 'muted' | 'outline' | 'accent' | 'positive' | 'danger';
}[] = [
  { id: 'draft', label: 'Needs review', hint: 'A draft. Edit it, then approve it.', tone: 'muted' },
  { id: 'approved', label: 'Approved', hint: 'Ready to go. Schedule it, or post it yourself.', tone: 'outline' },
  { id: 'scheduled', label: 'Scheduled', hint: 'The app publishes it at the time set.', tone: 'accent' },
  { id: 'publishing', label: 'Publishing', hint: 'On its way to the platform.', tone: 'accent' },
  { id: 'posted', label: 'Posted', hint: 'Live on the platform.', tone: 'positive' },
  { id: 'failed', label: 'Didn’t publish', hint: 'The platform refused it or couldn’t be reached.', tone: 'danger' },
];

// Posts tab views (?view=).
export const SOCIAL_POST_VIEWS = [
  { id: 'upcoming', label: 'Upcoming', statuses: ['approved', 'scheduled', 'publishing'] },
  { id: 'review', label: 'Needs review', statuses: ['draft'] },
  { id: 'posted', label: 'Posted', statuses: ['posted'] },
  { id: 'failed', label: 'Didn’t publish', statuses: ['failed'] },
] as const;
export type SocialPostViewId = (typeof SOCIAL_POST_VIEWS)[number]['id'];

// ---------------------------------------------------------------------------
// Limits
// ---------------------------------------------------------------------------
export const SOCIAL_LIMITS = {
  bodyMaxLength: 5000, // Longest caption on any platform we publish to
  titleMaxLength: 100,
  maxPosts: 5000, // Per band
  scheduleMaxDaysAhead: 180,
  scheduleDefaultMinutes: 60, // The schedule picker starts this far from now
  externalUrlMaxLength: 500,
  notesMaxLength: 1000, // Extra notes for the generator
  platformsMax: SOCIAL_PLATFORM_IDS.length,
  perPlatformMax: 5, // Posts per platform in one batch
  perPlatformDefault: 3,
  spreadDaysDefault: 14, // Generator: plan the batch over this many days
  spreadDaysMax: 90,
  listPageSize: 50,
  followersMax: 1_000_000_000,
  metricMax: 10_000_000_000,
  mediaPickerItems: 200, // Library files shown in the media picker
} as const;

// ---------------------------------------------------------------------------
// Generator (batch AI drafts)
// ---------------------------------------------------------------------------
export const SOCIAL_GENERATOR = {
  mediaListed: 40, // Library photos and videos the AI may attach (newest first)
  recentPosts: 12, // Recent captions shown to the AI, so it doesn't repeat itself
  recentPostChars: 300,
  statsMonths: 6,
  topTracks: 3,
} as const;

// ---------------------------------------------------------------------------
// Calendar
// ---------------------------------------------------------------------------
export const SOCIAL_CALENDAR = {
  maxPerDay: 3, // More collapse into "+N more"
  weekStartsOn: 1 as 0 | 1, // 0 = Sunday, 1 = Monday
} as const;
export const SOCIAL_CALENDAR_VIEWS = [
  { id: 'month', label: 'Month' },
  { id: 'week', label: 'Week' },
] as const;

// ---------------------------------------------------------------------------
// Publishing (src/server/social/publish.ts, Inngest jobs)
// ---------------------------------------------------------------------------
export const SOCIAL_PUBLISH = {
  leaseSeconds: 300, // A run holds a post this long; after that another run may pick it up
  pollSeconds: 60, // Wait between checks while a platform processes a video
  maxAttempts: 5, // Tries (including checks while processing) before giving up
  retryBackoffSeconds: 300, // Wait before retrying after a temporary error (times the attempt number)
  requestTimeoutMs: 30_000,
  uploadTimeoutMs: 15 * 60_000, // Uploading a video file to YouTube or TikTok
  youtubePrivacy: 'public', // Note: uploads from unverified Google API projects stay private
  youtubeCategoryId: '10', // Music
  // TikTok: apps that haven't passed TikTok's audit may only post privately. Switch to
  // 'PUBLIC_TO_EVERYONE' once the audit is approved.
  tiktokPrivacy: 'SELF_ONLY',
  tiktokMaxUploadBytes: 64 * 1024 * 1024, // One-piece upload limit
} as const;

// Media files platforms download: served from our own domain (TikTok only pulls from a
// verified domain) through a short-lived signed link.
export const SOCIAL_MEDIA_ROUTE = '/api/social/media';
export const SOCIAL_MEDIA_LINK_TTL_SECONDS = 60 * 60 * 6;

// ---------------------------------------------------------------------------
// Analytics
// ---------------------------------------------------------------------------
export const SOCIAL_ANALYTICS = {
  ranges: [30, 90, 365] as const, // Days
  defaultRange: 90,
  followerMonths: 12,
  projectionDays: 90, // "At this pace" looks this far ahead
  projectionWindowDays: 90, // Trend fitted on this many recent days
  projectionMinSpanDays: 14, // Need at least this much history to project
  minPostsForTiming: 6, // Posts needed before "best time to post" shows
  topPosts: 10,
  metricSyncDays: 60, // Posts this recent get their numbers synced daily
} as const;

// Time-of-day blocks for "best time to post" (local hours, start inclusive).
export const SOCIAL_TIME_BLOCKS = [
  { id: 'night', label: 'Night (0–6)', from: 0, to: 6 },
  { id: 'morning', label: 'Morning (6–12)', from: 6, to: 12 },
  { id: 'afternoon', label: 'Afternoon (12–17)', from: 12, to: 17 },
  { id: 'evening', label: 'Evening (17–21)', from: 17, to: 21 },
  { id: 'late', label: 'Late (21–24)', from: 21, to: 24 },
] as const;

// ---------------------------------------------------------------------------
// OAuth and platform APIs
// ---------------------------------------------------------------------------
export const SOCIAL_CONNECT_ROUTE = '/api/social/connect'; // /<platform>?bandId=
export const SOCIAL_CALLBACK_ROUTE = '/api/social/callback'; // /<platform>
export const SOCIAL_OAUTH_COOKIE = 'bms-social-oauth';
export const SOCIAL_OAUTH_COOKIE_MAX_AGE_SECONDS = 60 * 10;
export const SOCIAL_PAGES_COOKIE = 'bms-social-pages'; // Facebook Pages to choose from
export const SOCIAL_PAGES_COOKIE_MAX_AGE_SECONDS = 60 * 15;
export const SOCIAL_PAGES_MAX = 6; // Kept small: the choices travel in a cookie (4 KB limit)

// Meta (Facebook Pages, and Instagram with Instagram Login). Graph API v26.0 (July 2026).
export const META_GRAPH_VERSION = 'v26.0';

export const FACEBOOK_API = {
  authorizeUrl: `https://www.facebook.com/${META_GRAPH_VERSION}/dialog/oauth`,
  graphUrl: `https://graph.facebook.com/${META_GRAPH_VERSION}`,
  scopes: ['pages_show_list', 'pages_manage_posts', 'pages_read_engagement', 'read_insights'],
  pageUrlPrefix: 'https://www.facebook.com/',
} as const;

export const INSTAGRAM_API = {
  authorizeUrl: 'https://www.instagram.com/oauth/authorize',
  tokenUrl: 'https://api.instagram.com/oauth/access_token',
  graphUrl: `https://graph.instagram.com/${META_GRAPH_VERSION}`,
  longLivedUrl: 'https://graph.instagram.com/access_token',
  refreshUrl: 'https://graph.instagram.com/refresh_access_token',
  scopes: ['instagram_business_basic', 'instagram_business_content_publish', 'instagram_business_manage_insights'],
  profileUrlPrefix: 'https://www.instagram.com/',
  tokenDays: 60, // Long-lived tokens last this long
  refreshAfterDays: 7, // Renew a token once it's this old (during the daily sync or before publishing)
} as const;

export const YOUTUBE_API = {
  authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
  tokenUrl: 'https://oauth2.googleapis.com/token',
  revokeUrl: 'https://oauth2.googleapis.com/revoke',
  apiUrl: 'https://www.googleapis.com/youtube/v3',
  uploadUrl: 'https://www.googleapis.com/upload/youtube/v3/videos',
  scopes: ['https://www.googleapis.com/auth/youtube.upload', 'https://www.googleapis.com/auth/youtube.readonly'],
  channelUrlPrefix: 'https://www.youtube.com/channel/',
  videoUrlPrefix: 'https://www.youtube.com/watch?v=',
  statsBatch: 50, // Videos per statistics request
} as const;

export const TIKTOK_API = {
  authorizeUrl: 'https://www.tiktok.com/v2/auth/authorize/',
  tokenUrl: 'https://open.tiktokapis.com/v2/oauth/token/',
  revokeUrl: 'https://open.tiktokapis.com/v2/oauth/revoke/',
  apiUrl: 'https://open.tiktokapis.com/v2',
  scopes: ['user.info.basic', 'user.info.profile', 'user.info.stats', 'video.list', 'video.publish', 'video.upload'],
  profileUrlPrefix: 'https://www.tiktok.com/@', // Video links: <profile>/video/<id>
  statsBatch: 20, // Videos per query
} as const;

// Refresh an access token this long before it expires.
export const TOKEN_REFRESH_MARGIN_SECONDS = 300;

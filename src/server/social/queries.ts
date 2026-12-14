import { AI_CONTEXT_LIMITS } from '@config/ai';
import { GIG_ROUTE_PREFIX } from '@config/gigs';
import { RELEASE_ROUTE_PREFIX } from '@config/music';
import {
  SOCIAL_ANALYTICS,
  SOCIAL_LIMITS,
  SOCIAL_PLATFORMS,
  SOCIAL_POST_VIEWS,
  type SocialPlatformId,
  type SocialPostViewId,
} from '@config/social';
import type { Prisma } from '@/generated/prisma/client';
import type { MediaKind, SocialPostStatus } from '@/generated/prisma/enums';
import { gigName } from '@/lib/gigs/gigs';
import { engagementOf, type FollowerPoint, type MetricValues, type PostPoint } from '@/lib/social/analytics';
import { checkPost, postFormat, publishProblems, type PostProblem, type PublishProblem } from '@/lib/social/posts';
import { prisma } from '@/server/db/client';
import { getStorage } from '@/server/storage';
import { connectedPlatforms, listSocialConnections } from './connections';

// Reads for the Social Media Promotion pages and the chat.

const socialPlatformIds = SOCIAL_PLATFORMS.map((p) => p.id);
const DAY_MS = 24 * 60 * 60 * 1000;
const iso = (d: Date | null) => (d ? d.toISOString() : null);

export type MediaView = {
  id: string;
  kind: MediaKind;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  viewUrl: string | null;
  downloadUrl: string | null;
};

async function mediaViews(bandId: string, ids: readonly string[], withDownload = false): Promise<Map<string, MediaView>> {
  if (ids.length === 0) return new Map();
  const storage = getStorage();
  const assets = await prisma.mediaAsset.findMany({ where: { bandId, status: 'ready', id: { in: [...new Set(ids)] } } });
  const views = await Promise.all(
    assets.map(async (a) => ({
      id: a.id,
      kind: a.kind,
      fileName: a.fileName,
      contentType: a.contentType,
      sizeBytes: a.sizeBytes,
      viewUrl: storage ? await storage.getDownloadUrl(a.storageKey, { contentType: a.contentType }) : null,
      downloadUrl:
        storage && withDownload ? await storage.getDownloadUrl(a.storageKey, { contentType: a.contentType, downloadName: a.fileName }) : null,
    })),
  );
  return new Map(views.map((v) => [v.id, v]));
}

// --- Posts list ------------------------------------------------------------------------------

export type PostRow = {
  id: string;
  platform: SocialPlatformId;
  status: SocialPostStatus;
  title: string | null;
  body: string;
  scheduledFor: string | null;
  postedAt: string | null;
  externalUrl: string | null;
  error: string | null;
  aiDrafted: boolean;
  batchId: string | null;
  goal: string | null;
  thumb: { kind: MediaKind; viewUrl: string | null } | null;
  mediaCount: number;
  problems: PostProblem[];
  views: number | null;
  engagement: number | null;
};

export type PostFilters = { view: SocialPostViewId; platform: SocialPlatformId | null; batch: string | null; more: number };

const viewStatuses = (view: SocialPostViewId) => [...(SOCIAL_POST_VIEWS.find((v) => v.id === view) ?? SOCIAL_POST_VIEWS[0]).statuses] as SocialPostStatus[];

function orderFor(view: SocialPostViewId): Prisma.SocialPostOrderByWithRelationInput[] {
  if (view === 'upcoming') return [{ scheduledFor: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }];
  if (view === 'posted') return [{ postedAt: 'desc' }];
  if (view === 'failed') return [{ updatedAt: 'desc' }];
  return [{ createdAt: 'asc' }];
}

export async function listPosts(bandId: string, f: PostFilters) {
  const where: Prisma.SocialPostWhereInput = {
    bandId,
    ...(f.batch ? {} : { status: { in: viewStatuses(f.view) } }),
    ...(f.platform ? { platform: f.platform } : {}),
    ...(f.batch ? { batchId: f.batch } : {}),
  };
  const take = SOCIAL_LIMITS.listPageSize * Math.max(1, f.more);
  const [posts, total, grouped] = await Promise.all([
    prisma.socialPost.findMany({
      where,
      orderBy: f.batch ? [{ createdAt: 'asc' }] : orderFor(f.view),
      take,
      include: { metrics: { orderBy: { date: 'desc' }, take: 1 } },
    }),
    prisma.socialPost.count({ where }),
    prisma.socialPost.groupBy({ by: ['status'], where: { bandId, ...(f.platform ? { platform: f.platform } : {}) }, _count: true }),
  ]);
  const media = await prisma.mediaAsset.findMany({
    where: { bandId, status: 'ready', id: { in: [...new Set(posts.flatMap((p) => p.mediaIds))] } },
    select: { id: true, kind: true, sizeBytes: true },
  });
  const byId = new Map(media.map((m) => [m.id, m]));
  const thumbs = await mediaViews(bandId, posts.flatMap((p) => p.mediaIds.slice(0, 1)));

  const rows: PostRow[] = posts.map((p) => {
    const files = p.mediaIds.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []));
    const first = thumbs.get(p.mediaIds[0] ?? '');
    const m = p.metrics[0] ?? null;
    return {
      id: p.id,
      platform: p.platform as SocialPlatformId,
      status: p.status,
      title: p.title,
      body: p.body,
      scheduledFor: iso(p.scheduledFor),
      postedAt: iso(p.postedAt),
      externalUrl: p.externalUrl,
      error: p.error,
      aiDrafted: p.aiDrafted,
      batchId: p.batchId,
      goal: p.goal,
      thumb: first ? { kind: first.kind, viewUrl: first.viewUrl } : null,
      mediaCount: files.length,
      problems: p.status === 'posted' ? [] : checkPost({ platform: p.platform, title: p.title, body: p.body, media: files }),
      views: m?.views ?? null,
      engagement: m ? engagementOf(m) : null,
    };
  });
  const counts = Object.fromEntries(
    SOCIAL_POST_VIEWS.map((v) => [v.id, grouped.filter((g) => (v.statuses as readonly string[]).includes(g.status)).reduce((s, g) => s + g._count, 0)]),
  ) as Record<SocialPostViewId, number>;
  return { rows, total, counts };
}

export async function countFailedPosts(bandId: string): Promise<number> {
  return prisma.socialPost.count({ where: { bandId, status: 'failed' } });
}

// --- One post --------------------------------------------------------------------------------

export async function getPostDetail(bandId: string, postId: string) {
  const post = await prisma.socialPost.findFirst({
    where: { id: postId, bandId },
    include: {
      metrics: { orderBy: { date: 'desc' }, take: SOCIAL_LIMITS.listPageSize },
      release: { select: { id: true, title: true } },
      gig: { select: { id: true, title: true, date: true, venue: { select: { name: true } } } },
    },
  });
  if (!post) return null;
  const [views, connected, batchCount] = await Promise.all([
    mediaViews(bandId, post.mediaIds, true),
    connectedPlatforms(bandId),
    post.batchId ? prisma.socialPost.count({ where: { bandId, batchId: post.batchId } }) : Promise.resolve(0),
  ]);
  const media = post.mediaIds.flatMap((id) => (views.has(id) ? [views.get(id)!] : []));
  const draft = { platform: post.platform, title: post.title, body: post.body, media };
  return {
    id: post.id,
    platform: post.platform as SocialPlatformId,
    status: post.status,
    title: post.title,
    body: post.body,
    media,
    missingMedia: post.mediaIds.length - media.length,
    mediaNote: post.mediaNote,
    goal: post.goal,
    tone: post.tone,
    batchId: post.batchId,
    batchCount,
    releaseId: post.releaseId,
    release: post.release,
    gigId: post.gigId,
    gig: post.gig ? { id: post.gig.id, label: gigName({ title: post.gig.title, venueName: post.gig.venue?.name ?? null }), date: post.gig.date.toISOString().slice(0, 10) } : null,
    scheduledFor: iso(post.scheduledFor),
    postedAt: iso(post.postedAt),
    postedVia: post.postedVia,
    externalUrl: post.externalUrl,
    error: post.error,
    aiDrafted: post.aiDrafted,
    format: postFormat(media),
    problems: checkPost(draft) as PostProblem[],
    publishProblems: publishProblems(draft) as PublishProblem[],
    connected: connected.includes(post.platform as SocialPlatformId),
    metrics: post.metrics.map((m) => ({
      date: m.date.toISOString().slice(0, 10),
      views: m.views,
      likes: m.likes,
      comments: m.comments,
      shares: m.shares,
      saves: m.saves,
      engagement: engagementOf(m),
      source: m.source,
    })),
    createdAt: post.createdAt.toISOString(),
  };
}
export type PostDetail = NonNullable<Awaited<ReturnType<typeof getPostDetail>>>;

/** Library files for the media picker (photos, logos, videos), newest first. */
export async function listPickerMedia(bandId: string): Promise<MediaView[]> {
  const assets = await prisma.mediaAsset.findMany({
    where: { bandId, status: 'ready', kind: { in: ['photo', 'logo', 'video'] } },
    orderBy: { createdAt: 'desc' },
    take: SOCIAL_LIMITS.mediaPickerItems,
    select: { id: true },
  });
  const views = await mediaViews(bandId, assets.map((a) => a.id));
  return assets.flatMap((a) => (views.has(a.id) ? [views.get(a.id)!] : []));
}

/** Releases and gigs a post (or batch) can be about. */
export async function linkOptions(bandId: string, now: Date = new Date()) {
  const since = new Date(now.getTime() - SOCIAL_ANALYTICS.metricSyncDays * DAY_MS);
  const [releases, gigs] = await Promise.all([
    prisma.release.findMany({
      where: { bandId },
      orderBy: [{ releaseDate: { sort: 'desc', nulls: 'first' } }, { title: 'asc' }],
      select: { id: true, title: true, releaseDate: true },
    }),
    prisma.gig.findMany({
      where: { bandId, status: { not: 'cancelled' }, date: { gte: since } },
      orderBy: { date: 'asc' },
      select: { id: true, title: true, date: true, venue: { select: { name: true } } },
    }),
  ]);
  return {
    releases: releases.map((r) => ({ id: r.id, label: r.title, date: r.releaseDate?.toISOString().slice(0, 10) ?? null })),
    gigs: gigs.map((g) => ({ id: g.id, label: gigName({ title: g.title, venueName: g.venue?.name ?? null }), date: g.date.toISOString().slice(0, 10) })),
  };
}
export type LinkOptions = Awaited<ReturnType<typeof linkOptions>>;

// --- Calendar --------------------------------------------------------------------------------

export type CalendarPost = { id: string; platform: SocialPlatformId; status: SocialPostStatus; at: string; label: string };
export type CalendarRef = { id: string; kind: 'gig' | 'release'; date: string; label: string; href: string };

/** Posts with a time between two days (a day of slack each side for time zones), plus gigs and releases. */
export async function calendarData(bandId: string, from: string, to: string) {
  const start = new Date(new Date(`${from}T00:00:00Z`).getTime() - DAY_MS);
  const end = new Date(new Date(`${to}T00:00:00Z`).getTime() + 2 * DAY_MS);
  const [posts, gigs, releases] = await Promise.all([
    prisma.socialPost.findMany({
      where: {
        bandId,
        OR: [
          { status: 'posted', postedAt: { gte: start, lt: end } },
          { status: { not: 'posted' }, scheduledFor: { gte: start, lt: end } },
        ],
      },
      select: { id: true, platform: true, status: true, title: true, body: true, scheduledFor: true, postedAt: true },
    }),
    prisma.gig.findMany({
      where: { bandId, status: { not: 'cancelled' }, date: { gte: new Date(`${from}T00:00:00Z`), lte: new Date(`${to}T00:00:00Z`) } },
      select: { id: true, title: true, date: true, venue: { select: { name: true } } },
    }),
    prisma.release.findMany({
      where: { bandId, releaseDate: { gte: new Date(`${from}T00:00:00Z`), lte: new Date(`${to}T00:00:00Z`) } },
      select: { id: true, title: true, releaseDate: true },
    }),
  ]);
  const firstLine = (p: { title: string | null; body: string }) => (p.title || p.body.split('\n').find((l) => l.trim()) || '').trim();
  return {
    posts: posts.map(
      (p): CalendarPost => ({
        id: p.id,
        platform: p.platform as SocialPlatformId,
        status: p.status,
        at: (p.status === 'posted' ? p.postedAt! : p.scheduledFor!).toISOString(),
        label: firstLine(p),
      }),
    ),
    refs: [
      ...gigs.map((g): CalendarRef => ({
        id: `gig-${g.id}`,
        kind: 'gig',
        date: g.date.toISOString().slice(0, 10),
        label: gigName({ title: g.title, venueName: g.venue?.name ?? null }),
        href: `${GIG_ROUTE_PREFIX}/${g.id}`,
      })),
      ...releases.map((r): CalendarRef => ({
        id: `release-${r.id}`,
        kind: 'release',
        date: r.releaseDate!.toISOString().slice(0, 10),
        label: r.title,
        href: `${RELEASE_ROUTE_PREFIX}/${r.id}`,
      })),
    ],
  };
}

// --- Analytics -------------------------------------------------------------------------------

export type TopPost = { id: string; platform: SocialPlatformId; postedAt: string; label: string; views: number | null; engagement: number; url: string | null };

/** Followers (enough history for the chart and the trend) and published posts with their latest numbers. */
export async function analyticsData(bandId: string, rangeDays: number, now: Date = new Date()) {
  const since = new Date(now.getTime() - rangeDays * DAY_MS);
  const followerSince = new Date(now.getTime() - Math.max(rangeDays, SOCIAL_ANALYTICS.followerMonths * 31, SOCIAL_ANALYTICS.projectionWindowDays) * DAY_MS);
  const [snapshots, posts, connections, scheduled] = await Promise.all([
    prisma.platformStatSnapshot.findMany({
      where: { bandId, platform: { in: socialPlatformIds }, followers: { not: null }, date: { gte: followerSince } },
      orderBy: { date: 'asc' },
      select: { platform: true, date: true, followers: true },
    }),
    prisma.socialPost.findMany({
      where: { bandId, status: 'posted', postedAt: { gte: since } },
      orderBy: { postedAt: 'desc' },
      include: { metrics: { orderBy: { date: 'desc' }, take: 1 } },
    }),
    listSocialConnections(bandId),
    prisma.socialPost.count({ where: { bandId, status: { in: ['scheduled', 'approved'] }, scheduledFor: { gte: now } } }),
  ]);
  const media = await prisma.mediaAsset.findMany({
    where: { bandId, id: { in: [...new Set(posts.flatMap((p) => p.mediaIds))] } },
    select: { id: true, kind: true },
  });
  const kinds = new Map(media.map((m) => [m.id, m.kind]));
  const followers: FollowerPoint[] = snapshots.map((s) => ({ platform: s.platform, date: s.date.toISOString().slice(0, 10), followers: s.followers! }));
  const points: PostPoint[] = posts.map((p) => {
    const m: MetricValues | null = p.metrics[0] ?? null;
    return {
      id: p.id,
      platform: p.platform,
      format: postFormat(p.mediaIds.flatMap((id) => (kinds.has(id) ? [{ kind: kinds.get(id)! }] : []))),
      goal: p.goal,
      postedAt: p.postedAt!.toISOString(),
      views: m?.views ?? null,
      engagement: engagementOf(m),
      measured: m !== null,
    };
  });
  const top: TopPost[] = posts
    .filter((p) => p.metrics.length)
    .map((p) => ({
      id: p.id,
      platform: p.platform as SocialPlatformId,
      postedAt: p.postedAt!.toISOString(),
      label: (p.title || p.body.split('\n').find((l) => l.trim()) || '').trim(),
      views: p.metrics[0]!.views,
      engagement: engagementOf(p.metrics[0]!),
      url: p.externalUrl,
    }))
    .sort((a, b) => b.engagement - a.engagement)
    .slice(0, SOCIAL_ANALYTICS.topPosts);
  return { followers, points, top, connections, scheduled };
}

// --- Chat context ----------------------------------------------------------------------------

export type SocialContext = {
  connections: { platform: string; account: string; needsReconnect: boolean }[];
  followers: { platform: string; latest: number; change: number | null; date: string }[];
  drafts: number;
  scheduled: number;
  failed: number;
  postedRecently: number;
  recentDays: number;
  upcoming: { platform: string; at: string; status: string; text: string }[];
  engagement: { platform: string; posts: number; avg: number }[];
  engagementDays: number;
};

export async function loadSocialContext(bandId: string, now: Date = new Date()): Promise<SocialContext> {
  const recentSince = new Date(now.getTime() - AI_CONTEXT_LIMITS.socialRecentDays * DAY_MS);
  const engagementSince = new Date(now.getTime() - AI_CONTEXT_LIMITS.socialEngagementDays * DAY_MS);
  const [rows, snapshots, grouped, postedRecently, upcoming, measured] = await Promise.all([
    prisma.platformConnection.findMany({ where: { bandId, platform: { in: socialPlatformIds } }, select: { platform: true, accountName: true, needsReconnect: true } }),
    prisma.platformStatSnapshot.findMany({
      where: { bandId, platform: { in: socialPlatformIds }, followers: { not: null } },
      orderBy: { date: 'desc' },
      select: { platform: true, date: true, followers: true },
    }),
    prisma.socialPost.groupBy({ by: ['status'], where: { bandId }, _count: true }),
    prisma.socialPost.count({ where: { bandId, status: 'posted', postedAt: { gte: recentSince } } }),
    prisma.socialPost.findMany({
      where: { bandId, status: { in: ['approved', 'scheduled'] }, scheduledFor: { gte: now } },
      orderBy: { scheduledFor: 'asc' },
      take: AI_CONTEXT_LIMITS.socialUpcoming,
      select: { platform: true, scheduledFor: true, status: true, title: true, body: true },
    }),
    prisma.socialPost.findMany({
      where: { bandId, status: 'posted', postedAt: { gte: engagementSince }, metrics: { some: {} } },
      select: { platform: true, metrics: { orderBy: { date: 'desc' }, take: 1 } },
    }),
  ]);
  const count = (s: SocialPostStatus) => grouped.find((g) => g.status === s)?._count ?? 0;
  const recentDay = recentSince.toISOString().slice(0, 10);
  const followers = socialPlatformIds.flatMap((platform) => {
    const list = snapshots.filter((s) => s.platform === platform);
    const latest = list[0];
    if (!latest) return [];
    const before = list.find((s) => s.date.toISOString().slice(0, 10) <= recentDay);
    return [{ platform, latest: latest.followers!, change: before ? latest.followers! - before.followers! : null, date: latest.date.toISOString().slice(0, 10) }];
  });
  const engagement = socialPlatformIds.flatMap((platform) => {
    const list = measured.filter((p) => p.platform === platform);
    if (!list.length) return [];
    const total = list.reduce((s, p) => s + engagementOf(p.metrics[0]!), 0);
    return [{ platform, posts: list.length, avg: Math.round(total / list.length) }];
  });
  return {
    connections: rows.map((r) => ({ platform: r.platform, account: r.accountName, needsReconnect: r.needsReconnect })),
    followers,
    drafts: count('draft'),
    scheduled: count('scheduled'),
    failed: count('failed'),
    postedRecently,
    recentDays: AI_CONTEXT_LIMITS.socialRecentDays,
    upcoming: upcoming.map((p) => ({
      platform: p.platform,
      at: p.scheduledFor!.toISOString().slice(0, 16),
      status: p.status,
      text: (p.title || p.body).replace(/\s+/g, ' ').slice(0, AI_CONTEXT_LIMITS.messagePreviewChars),
    })),
    engagement,
    engagementDays: AI_CONTEXT_LIMITS.socialEngagementDays,
  };
}

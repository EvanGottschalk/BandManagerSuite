import { SOCIAL_LIMITS, type SocialPlatformId } from '@config/social';
import { Prisma } from '@/generated/prisma/client';
import type { SocialPostStatus } from '@/generated/prisma/enums';
import { checkPost, isEditable, platformInfo, publishProblems, type PostMedia } from '@/lib/social/posts';
import { prisma } from '@/server/db/client';
import { connectedPlatforms } from './connections';
import type { MetricsInput, PostInput } from './schema';

// Social posts: creating, editing, approving, scheduling, posting by hand, and numbers.
// Callers check the user's role; every function scopes to the band.

const startOfUtcDay = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
const DAY_MS = 24 * 60 * 60 * 1000;

export type PostError =
  | 'notFound'
  | 'limit'
  | 'status' // Not in a state that allows this
  | 'problems' // The platform wouldn't accept it as it is
  | 'publishProblems' // The app can't publish it (e.g. video too big for TikTok's one-piece upload)
  | 'notConnected' // Scheduling needs a connected account
  | 'past'
  | 'tooFar'
  | 'link'; // The release or gig doesn't belong to the band

export type PostResult<T = object> = ({ ok: true } & T) | { ok: false; error: PostError };

/** The band's ready library files for these ids, in the given order (missing ones dropped). */
export async function loadPostMedia(bandId: string, ids: readonly string[]) {
  if (ids.length === 0) return [];
  const assets = await prisma.mediaAsset.findMany({ where: { bandId, status: 'ready', id: { in: [...ids] } } });
  const byId = new Map(assets.map((a) => [a.id, a]));
  return ids.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []));
}

const asPostMedia = (assets: { id: string; kind: PostMedia['kind']; sizeBytes: number }[]): PostMedia[] =>
  assets.map((a) => ({ id: a.id, kind: a.kind, sizeBytes: a.sizeBytes }));

/** Release and gig ids that belong to the band (others become null; `ok` false if any didn't). */
async function checkLinks(bandId: string, releaseId: string | null, gigId: string | null) {
  const [release, gig] = await Promise.all([
    releaseId ? prisma.release.findFirst({ where: { id: releaseId, bandId }, select: { id: true } }) : null,
    gigId ? prisma.gig.findFirst({ where: { id: gigId, bandId }, select: { id: true } }) : null,
  ]);
  return { ok: (!releaseId || release !== null) && (!gigId || gig !== null), releaseId: release?.id ?? null, gigId: gig?.id ?? null };
}

export type NewPost = {
  platform: SocialPlatformId;
  title: string | null;
  body: string;
  mediaIds: string[];
  mediaNote?: string | null;
  goal?: string | null;
  tone?: string | null;
  batchId?: string | null;
  releaseId?: string | null;
  gigId?: string | null;
  plannedFor?: Date | null;
  aiDrafted?: boolean;
};

/** Saves new drafts (one or a batch). */
export async function createPosts(bandId: string, userId: string | null, posts: readonly NewPost[]): Promise<PostResult<{ ids: string[] }>> {
  const existing = await prisma.socialPost.count({ where: { bandId } });
  if (existing + posts.length > SOCIAL_LIMITS.maxPosts) return { ok: false, error: 'limit' };
  const allMedia = await loadPostMedia(bandId, [...new Set(posts.flatMap((p) => p.mediaIds))]);
  const ready = new Set(allMedia.map((m) => m.id));
  const ids: string[] = [];
  await prisma.$transaction(async (tx) => {
    for (const p of posts) {
      const links = await checkLinks(bandId, p.releaseId ?? null, p.gigId ?? null);
      const created = await tx.socialPost.create({
        data: {
          bandId,
          platform: p.platform,
          title: p.title,
          body: p.body,
          mediaIds: p.mediaIds.filter((id) => ready.has(id)),
          mediaNote: p.mediaNote ?? null,
          goal: p.goal ?? null,
          tone: p.tone ?? null,
          batchId: p.batchId ?? null,
          releaseId: links.releaseId,
          gigId: links.gigId,
          scheduledFor: p.plannedFor ?? null,
          aiDrafted: p.aiDrafted ?? false,
          createdById: userId,
        },
        select: { id: true },
      });
      ids.push(created.id);
    }
  });
  return { ok: true, ids };
}

async function findPost(bandId: string, postId: string) {
  return prisma.socialPost.findFirst({ where: { id: postId, bandId } });
}

/** The post's checks, with its media loaded. */
export async function postProblems(post: { bandId: string; platform: string; title: string | null; body: string; mediaIds: string[] }) {
  const media = asPostMedia(await loadPostMedia(post.bandId, post.mediaIds));
  const draft = { platform: post.platform, title: post.title, body: post.body, media };
  return { problems: checkPost(draft), publish: publishProblems(draft), missingMedia: media.length !== post.mediaIds.length };
}

/**
 * Saves the editor. An approved or scheduled post that no longer passes the checks goes back to
 * review; a scheduled post moved to a platform that isn't connected becomes a planned post.
 */
export async function updatePost(bandId: string, postId: string, input: PostInput): Promise<PostResult<{ status: SocialPostStatus }>> {
  const post = await findPost(bandId, postId);
  if (!post) return { ok: false, error: 'notFound' };
  if (!isEditable(post.status)) return { ok: false, error: 'status' };
  const links = await checkLinks(bandId, input.releaseId, input.gigId);
  if (!links.ok) return { ok: false, error: 'link' };
  const media = await loadPostMedia(bandId, input.mediaIds);
  const p = platformInfo(input.platform);
  const next = { ...post, platform: input.platform, title: p.title === 'none' ? null : input.title, body: input.body, mediaIds: media.map((m) => m.id) };
  let status = post.status === 'failed' ? 'approved' : post.status;
  if (status === 'approved' || status === 'scheduled') {
    const check = await postProblems(next);
    if (check.problems.length) status = 'draft';
    else if (status === 'scheduled' && (check.publish.length || !(await connectedPlatforms(bandId)).includes(input.platform))) status = 'approved';
  }
  await prisma.socialPost.update({
    where: { id: post.id },
    data: {
      platform: next.platform,
      title: next.title,
      body: next.body,
      mediaIds: next.mediaIds,
      releaseId: links.releaseId,
      gigId: links.gigId,
      status,
      ...(post.status === 'failed' ? { error: null, attempts: 0, publishState: Prisma.DbNull } : {}),
    },
  });
  return { ok: true, status };
}

/** Draft → approved, when the platform would take it. */
export async function approvePost(bandId: string, postId: string): Promise<PostResult> {
  const post = await findPost(bandId, postId);
  if (!post) return { ok: false, error: 'notFound' };
  if (post.status !== 'draft') return { ok: false, error: 'status' };
  if ((await postProblems(post)).problems.length) return { ok: false, error: 'problems' };
  await prisma.socialPost.update({ where: { id: post.id }, data: { status: 'approved' } });
  return { ok: true };
}

/** Approves every draft in a batch that passes its checks. */
export async function approveBatch(bandId: string, batchId: string): Promise<{ approved: number; skipped: number }> {
  const drafts = await prisma.socialPost.findMany({ where: { bandId, batchId, status: 'draft' } });
  let approved = 0;
  for (const post of drafts) {
    if ((await postProblems(post)).problems.length) continue;
    await prisma.socialPost.update({ where: { id: post.id }, data: { status: 'approved' } });
    approved += 1;
  }
  return { approved, skipped: drafts.length - approved };
}

function checkTime(at: Date, now: Date): PostError | null {
  if (at.getTime() <= now.getTime()) return 'past';
  if (at.getTime() - now.getTime() > SOCIAL_LIMITS.scheduleMaxDaysAhead * DAY_MS) return 'tooFar';
  return null;
}

/** The app publishes it at `at` (approving it if it was a draft that passes its checks). */
export async function schedulePost(bandId: string, postId: string, at: Date, now: Date = new Date()): Promise<PostResult> {
  const timeProblem = checkTime(at, now);
  if (timeProblem) return { ok: false, error: timeProblem };
  const post = await findPost(bandId, postId);
  if (!post) return { ok: false, error: 'notFound' };
  if (!['draft', 'approved', 'scheduled', 'failed'].includes(post.status)) return { ok: false, error: 'status' };
  const check = await postProblems(post);
  if (check.problems.length || check.missingMedia) return { ok: false, error: 'problems' };
  if (check.publish.length) return { ok: false, error: 'publishProblems' };
  if (!(await connectedPlatforms(bandId)).includes(post.platform as SocialPlatformId)) return { ok: false, error: 'notConnected' };
  await prisma.socialPost.update({
    where: { id: post.id },
    data: { status: 'scheduled', scheduledFor: at, error: null, attempts: 0, publishState: Prisma.DbNull, lockedUntil: null },
  });
  return { ok: true };
}

/** A planned time for posting by hand (or null to clear it). Scheduled posts stop auto-publishing. */
export async function planPost(bandId: string, postId: string, at: Date | null): Promise<PostResult> {
  const post = await findPost(bandId, postId);
  if (!post) return { ok: false, error: 'notFound' };
  if (!isEditable(post.status)) return { ok: false, error: 'status' };
  const status: SocialPostStatus = post.status === 'scheduled' || post.status === 'failed' ? 'approved' : post.status;
  await prisma.socialPost.update({ where: { id: post.id }, data: { scheduledFor: at, status, error: status === 'approved' ? null : post.error } });
  return { ok: true };
}

/** Calendar drag: a new time. Scheduled posts stay scheduled (so it must be in the future). */
export async function reschedulePost(bandId: string, postId: string, at: Date, now: Date = new Date()): Promise<PostResult> {
  const post = await findPost(bandId, postId);
  if (!post) return { ok: false, error: 'notFound' };
  if (!isEditable(post.status)) return { ok: false, error: 'status' };
  if (post.status === 'scheduled') {
    const timeProblem = checkTime(at, now);
    if (timeProblem) return { ok: false, error: timeProblem };
  }
  await prisma.socialPost.update({ where: { id: post.id }, data: { scheduledFor: at } });
  return { ok: true };
}

/** Scheduled → approved (the time stays as a plan). */
export async function unschedulePost(bandId: string, postId: string): Promise<PostResult> {
  const result = await prisma.socialPost.updateMany({ where: { id: postId, bandId, status: 'scheduled' }, data: { status: 'approved' } });
  return result.count ? { ok: true } : { ok: false, error: 'status' };
}

/** "Mark as posted": the band posted it themselves. */
export async function markPosted(bandId: string, postId: string, url: string | null, now: Date = new Date()): Promise<PostResult> {
  const result = await prisma.socialPost.updateMany({
    where: { id: postId, bandId, status: { in: ['draft', 'approved', 'scheduled', 'failed'] } },
    data: { status: 'posted', postedVia: 'manual', postedAt: now, externalUrl: url, error: null, lockedUntil: null },
  });
  return result.count ? { ok: true } : { ok: false, error: 'status' };
}

/** Deletes a post from the app (never from the platform). Not while it's being published. */
export async function deletePost(bandId: string, postId: string): Promise<PostResult> {
  const result = await prisma.socialPost.deleteMany({ where: { id: postId, bandId, status: { not: 'publishing' } } });
  return result.count ? { ok: true } : { ok: false, error: 'status' };
}

/** A new draft with the same content for another platform (title kept only where it's used). */
export async function copyPost(bandId: string, userId: string, postId: string, platform: SocialPlatformId): Promise<PostResult<{ id: string }>> {
  const post = await findPost(bandId, postId);
  if (!post) return { ok: false, error: 'notFound' };
  const p = platformInfo(platform);
  const created = await createPosts(bandId, userId, [
    {
      platform,
      title: p.title === 'none' ? null : post.title,
      body: [...post.body].slice(0, p.captionMax).join(''),
      mediaIds: post.mediaIds.slice(0, p.mediaMax),
      mediaNote: post.mediaNote,
      goal: post.goal,
      tone: post.tone,
      batchId: post.batchId,
      releaseId: post.releaseId,
      gigId: post.gigId,
      plannedFor: post.status === 'posted' ? null : post.scheduledFor,
      aiDrafted: post.aiDrafted,
    },
  ]);
  return created.ok ? { ok: true, id: created.ids[0]! } : created;
}

/** Numbers the band read off the platform, for today. */
export async function logMetrics(bandId: string, postId: string, m: MetricsInput, now: Date = new Date()): Promise<PostResult> {
  const post = await prisma.socialPost.findFirst({ where: { id: postId, bandId, status: 'posted' }, select: { id: true } });
  if (!post) return { ok: false, error: 'notFound' };
  const date = startOfUtcDay(now);
  await prisma.socialPostMetric.upsert({
    where: { postId_date: { postId: post.id, date } },
    create: { postId: post.id, date, ...m, source: 'manual' },
    update: { ...m, source: 'manual' },
  });
  return { ok: true };
}

/** Followers on a platform on a day, entered by hand. */
export async function setFollowers(bandId: string, platform: SocialPlatformId, followers: number, day: string): Promise<void> {
  const date = new Date(`${day}T00:00:00Z`);
  await prisma.platformStatSnapshot.upsert({
    where: { bandId_platform_date: { bandId, platform, date } },
    create: { bandId, platform, date, followers, manual: true },
    update: { followers, manual: true },
  });
}

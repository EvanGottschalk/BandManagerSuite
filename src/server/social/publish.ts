import { SOCIAL_PUBLISH } from '@config/social';
import { Prisma } from '@/generated/prisma/client';
import type { SocialPostStatus } from '@/generated/prisma/enums';
import { checkPost, isImage, postFormat } from '@/lib/social/posts';
import { prisma } from '@/server/db/client';
import { getStorage } from '@/server/storage';
import { flagReconnect, liveConnection } from './connections';
import { isPublicAppUrl, mediaLink } from './oauth';
import { connectorFor, type PublishMedia, type PublishOutcome, type PublishState } from './platforms';
import { loadPostMedia } from './posts';

// Publishing a post to its platform. Runs from the scheduled-post job, "Post now", and "Check
// again". Each run claims the post (status "publishing" plus a short lease) so two runs never
// work on it at once. Uploads that the platform processes (videos, TikTok) finish on a later
// run: their progress is kept in publishState. Retries only happen when nothing can have
// reached the audience yet; anything ambiguous stops as "didn't publish" for the band to check.

export type PublishMode = 'job' | 'now';

export type PublishRun =
  | { status: 'posted'; url: string | null }
  | { status: 'pending' } // Still processing, or will retry
  | { status: 'failed'; error: string }
  | { status: 'skipped' }; // Not due, not found, or another run has it

/** Stored as "code" or "code: detail" in SocialPost.error. */
export function errorText(code: string, detail?: string): string {
  return detail ? `${code}: ${detail}` : code;
}

/** "code: detail" → its parts. */
export function errorParts(error: string | null): { code: string; detail: string | null } | null {
  if (!error) return null;
  const at = error.indexOf(': ');
  return at === -1 ? { code: error, detail: null } : { code: error.slice(0, at), detail: error.slice(at + 2) };
}

const STARTABLE: Record<PublishMode, SocialPostStatus[]> = {
  job: ['scheduled', 'publishing'],
  now: ['approved', 'scheduled', 'publishing', 'failed'],
};

/** Platforms that download media from our link (must be public); YouTube and TikTok videos are uploaded. */
function needsPublicLinks(platform: string, media: readonly { kind: PublishMedia['kind'] }[]): boolean {
  if (media.length === 0) return false;
  if (platform === 'youtube') return false;
  if (platform === 'tiktok') return media.some((m) => isImage(m.kind));
  return true;
}

async function fail(postId: string, code: string, detail?: string): Promise<PublishRun> {
  const error = errorText(code, detail);
  await prisma.socialPost.update({
    where: { id: postId },
    data: { status: 'failed', error, lockedUntil: null, publishState: Prisma.DbNull },
  });
  return { status: 'failed', error };
}

/**
 * One step of publishing a post. `bandId` scopes it to a band (null for the job, which found the
 * post itself).
 */
export async function advancePublish(postId: string, bandId: string | null, mode: PublishMode, now: Date = new Date()): Promise<PublishRun> {
  const post = await prisma.socialPost.findFirst({ where: { id: postId, ...(bandId ? { bandId } : {}) } });
  if (!post || !STARTABLE[mode].includes(post.status)) return { status: 'skipped' };
  if (mode === 'job' && post.status === 'scheduled' && (!post.scheduledFor || post.scheduledFor > now)) return { status: 'skipped' };

  // Claim it.
  const claimed = await prisma.socialPost.updateMany({
    where: { id: post.id, status: post.status, OR: [{ lockedUntil: null }, { lockedUntil: { lte: now } }] },
    data: { status: 'publishing', lockedUntil: new Date(now.getTime() + SOCIAL_PUBLISH.leaseSeconds * 1000), attempts: { increment: 1 } },
  });
  if (claimed.count === 0) return { status: 'skipped' };
  // A fresh "Post now" or a newly due post starts over; a run in progress keeps its count.
  const starting = post.status !== 'publishing';
  const attempts = starting ? 1 : post.attempts + 1;
  if (starting && post.attempts !== 0) await prisma.socialPost.update({ where: { id: post.id }, data: { attempts: 1 } });
  if (attempts > SOCIAL_PUBLISH.maxAttempts) return fail(post.id, 'tooManyAttempts');

  // Everything needed: the account, the files, and a post the platform will take.
  const live = await liveConnection(post.bandId, post.platform, now);
  if (!live.ok) return fail(post.id, live.error);
  const assets = await loadPostMedia(post.bandId, post.mediaIds);
  if (assets.length !== post.mediaIds.length) return fail(post.id, 'mediaMissing');
  const problems = checkPost({ platform: post.platform, title: post.title, body: post.body, media: assets });
  if (problems.length) return fail(post.id, 'problems');
  const storage = getStorage();
  if (assets.length && !storage) return fail(post.id, 'mediaMissing');
  if (needsPublicLinks(post.platform, assets) && !isPublicAppUrl()) return fail(post.id, 'mediaNotPublic');

  const media: PublishMedia[] = assets.map((a) => ({
    id: a.id,
    kind: a.kind,
    contentType: a.contentType,
    sizeBytes: a.sizeBytes,
    fileName: a.fileName,
    url: mediaLink(a.storageKey, a.contentType, a.fileName, now),
    open: () => storage!.openRead(a.storageKey),
  }));
  const state = starting ? null : ((post.publishState as PublishState | null) ?? null);

  let outcome: PublishOutcome;
  try {
    outcome = await connectorFor(post.platform)!.publish(
      live.conn,
      { postId: post.id, title: post.title, body: post.body, format: postFormat(assets), media },
      state,
    );
  } catch (error) {
    console.error(`[social] publishing ${post.id} to ${post.platform} failed`, error);
    return fail(post.id, 'unavailable');
  }

  if (outcome.kind === 'done') {
    await prisma.socialPost.update({
      where: { id: post.id },
      data: {
        status: 'posted',
        postedAt: now,
        postedVia: 'api',
        externalId: outcome.externalId,
        externalUrl: outcome.url,
        error: null,
        lockedUntil: null,
        publishState: Prisma.DbNull,
      },
    });
    return { status: 'posted', url: outcome.url };
  }

  if (outcome.kind === 'pending') {
    await prisma.socialPost.update({
      where: { id: post.id },
      data: { publishState: outcome.state, error: null, lockedUntil: new Date(now.getTime() + SOCIAL_PUBLISH.pollSeconds * 1000) },
    });
    return { status: 'pending' };
  }

  if (outcome.code === 'auth') await flagReconnect(post.bandId, post.platform, outcome.detail ?? outcome.code);
  if (outcome.retryable && attempts < SOCIAL_PUBLISH.maxAttempts) {
    await prisma.socialPost.update({
      where: { id: post.id },
      data: {
        error: errorText(outcome.code, outcome.detail),
        publishState: outcome.state ?? Prisma.DbNull,
        lockedUntil: new Date(now.getTime() + SOCIAL_PUBLISH.retryBackoffSeconds * attempts * 1000),
      },
    });
    return { status: 'pending' };
  }
  return fail(post.id, outcome.code, outcome.detail);
}

/** Posts the job should work on: scheduled ones that are due, and runs waiting for their next step. */
export async function findDuePosts(limit: number, now: Date = new Date()): Promise<string[]> {
  const rows = await prisma.socialPost.findMany({
    where: {
      OR: [
        { status: 'scheduled', scheduledFor: { lte: now } },
        { status: 'publishing', OR: [{ lockedUntil: null }, { lockedUntil: { lte: now } }] },
      ],
    },
    orderBy: { scheduledFor: 'asc' },
    take: limit,
    select: { id: true },
  });
  return rows.map((r) => r.id);
}

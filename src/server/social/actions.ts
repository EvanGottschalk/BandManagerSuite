'use server';

import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { AI_ERROR_COPY, SOCIAL_CONNECTIONS_COPY, SOCIAL_ERROR_COPY, VALIDATION_COPY } from '@config/copy';
import { SOCIAL_GOALS, SOCIAL_ROUTE_PREFIX, type SocialPlatformId } from '@config/social';
import { aiErrorMessage } from '@/server/ai/client';
import { getBudgetStatus, recordUsage } from '@/server/ai/usage';
import { authorizeBand } from '@/server/auth/guard';
import { connectorFor } from './platforms';
import { disconnect, saveConnection, syncPlatform } from './connections';
import { generateSocialPosts, loadSocialMaterial } from './generate';
import { clearPendingPages, readPendingPages } from './pages';
import {
  approveBatch,
  approvePost,
  copyPost,
  createPosts,
  deletePost,
  logMetrics,
  markPosted,
  planPost,
  reschedulePost,
  schedulePost,
  setFollowers,
  unschedulePost,
  updatePost,
  type PostError,
} from './posts';
import { advancePublish, errorParts } from './publish';
import {
  externalUrlSchema,
  followersSchema,
  generateRequestSchema,
  idSchema,
  metricsSchema,
  momentSchema,
  platformSchema,
  postInputSchema,
} from './schema';

// Server actions for Social Media Promotion. Members and owners write; viewers only read.

type Fail = { ok: false; error: string };
const fail = (error: string): Fail => ({ ok: false, error });
const denied = () => fail(VALIDATION_COPY.notAllowed);
const postError = (e: PostError) => fail(SOCIAL_ERROR_COPY[e]);

function revalidateSocial() {
  revalidatePath(SOCIAL_ROUTE_PREFIX, 'layout');
}

/** A stored publish error ("code: detail") as text for the user. */
function publishErrorText(error: string): string {
  const parts = errorParts(error);
  if (!parts) return SOCIAL_ERROR_COPY.generic;
  const base = parts.code in SOCIAL_ERROR_COPY ? SOCIAL_ERROR_COPY[parts.code as keyof typeof SOCIAL_ERROR_COPY] : SOCIAL_ERROR_COPY.generic;
  return parts.detail ? `${base} (${parts.detail})` : base;
}

async function member(bandId: string) {
  return authorizeBand(String(bandId), 'member');
}

// --- Posts ---------------------------------------------------------------------------------

export async function createBlankPostAction(bandId: string, platform: string): Promise<{ ok: true; id: string } | Fail> {
  const access = await member(bandId);
  if (!access) return denied();
  const parsed = platformSchema.safeParse(platform);
  if (!parsed.success) return fail(VALIDATION_COPY.generic);
  const created = await createPosts(bandId, access.user.id, [{ platform: parsed.data, title: null, body: '', mediaIds: [] }]);
  if (!created.ok) return postError(created.error);
  revalidateSocial();
  return { ok: true, id: created.ids[0]! };
}

export async function savePostAction(bandId: string, postId: string, input: unknown): Promise<{ ok: true; status: string } | Fail> {
  if (!(await member(bandId))) return denied();
  const parsed = postInputSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? VALIDATION_COPY.generic);
  const result = await updatePost(bandId, String(postId), parsed.data);
  if (!result.ok) return postError(result.error);
  revalidateSocial();
  return { ok: true, status: result.status };
}

export async function approvePostAction(bandId: string, postId: string): Promise<{ ok: true } | Fail> {
  if (!(await member(bandId))) return denied();
  const result = await approvePost(bandId, String(postId));
  if (!result.ok) return postError(result.error);
  revalidateSocial();
  return { ok: true };
}

export async function approveBatchAction(bandId: string, batchId: string): Promise<{ ok: true; approved: number; skipped: number } | Fail> {
  if (!(await member(bandId))) return denied();
  const id = idSchema.safeParse(batchId);
  if (!id.success) return fail(VALIDATION_COPY.notFound);
  const result = await approveBatch(bandId, id.data);
  revalidateSocial();
  return { ok: true, ...result };
}

function parseMoment(at: string): Date | null {
  const parsed = momentSchema.safeParse(at);
  return parsed.success ? parsed.data : null;
}

export async function schedulePostAction(bandId: string, postId: string, at: string): Promise<{ ok: true } | Fail> {
  if (!(await member(bandId))) return denied();
  const when = parseMoment(at);
  if (!when) return fail(VALIDATION_COPY.invalidDate);
  const result = await schedulePost(bandId, String(postId), when);
  if (!result.ok) return postError(result.error);
  revalidateSocial();
  return { ok: true };
}

export async function planPostAction(bandId: string, postId: string, at: string | null): Promise<{ ok: true } | Fail> {
  if (!(await member(bandId))) return denied();
  const when = at === null ? null : parseMoment(at);
  if (at !== null && !when) return fail(VALIDATION_COPY.invalidDate);
  const result = await planPost(bandId, String(postId), when);
  if (!result.ok) return postError(result.error);
  revalidateSocial();
  return { ok: true };
}

/** Calendar drag. */
export async function reschedulePostAction(bandId: string, postId: string, at: string): Promise<{ ok: true } | Fail> {
  if (!(await member(bandId))) return denied();
  const when = parseMoment(at);
  if (!when) return fail(VALIDATION_COPY.invalidDate);
  const result = await reschedulePost(bandId, String(postId), when);
  if (!result.ok) return postError(result.error);
  revalidateSocial();
  return { ok: true };
}

export async function unschedulePostAction(bandId: string, postId: string): Promise<{ ok: true } | Fail> {
  if (!(await member(bandId))) return denied();
  const result = await unschedulePost(bandId, String(postId));
  if (!result.ok) return postError(result.error);
  revalidateSocial();
  return { ok: true };
}

/** "Post now" (and "Check again" / "Try again"): one publishing step right away. Drafts are approved first. */
export async function postNowAction(
  bandId: string,
  postId: string,
): Promise<{ ok: true; result: 'posted' | 'pending'; url: string | null } | Fail> {
  if (!(await member(bandId))) return denied();
  const id = String(postId);
  const approved = await approvePost(bandId, id);
  if (!approved.ok && approved.error !== 'status') return postError(approved.error);
  const run = await advancePublish(id, bandId, 'now');
  revalidateSocial();
  if (run.status === 'posted') return { ok: true, result: 'posted', url: run.url };
  if (run.status === 'pending') return { ok: true, result: 'pending', url: null };
  if (run.status === 'failed') return fail(publishErrorText(run.error));
  return postError('status');
}

export async function markPostedAction(bandId: string, postId: string, url: string): Promise<{ ok: true } | Fail> {
  if (!(await member(bandId))) return denied();
  const parsed = externalUrlSchema.safeParse(url);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? VALIDATION_COPY.invalidUrl);
  const result = await markPosted(bandId, String(postId), parsed.data);
  if (!result.ok) return postError(result.error);
  revalidateSocial();
  return { ok: true };
}

export async function deletePostAction(bandId: string, postId: string): Promise<{ ok: true } | Fail> {
  if (!(await member(bandId))) return denied();
  const result = await deletePost(bandId, String(postId));
  if (!result.ok) return postError(result.error);
  revalidateSocial();
  return { ok: true };
}

export async function copyPostAction(bandId: string, postId: string, platform: string): Promise<{ ok: true; id: string } | Fail> {
  const access = await member(bandId);
  if (!access) return denied();
  const parsed = platformSchema.safeParse(platform);
  if (!parsed.success) return fail(VALIDATION_COPY.generic);
  const result = await copyPost(bandId, access.user.id, String(postId), parsed.data);
  if (!result.ok) return postError(result.error);
  revalidateSocial();
  return { ok: true, id: result.id };
}

// --- Numbers -------------------------------------------------------------------------------

export async function logMetricsAction(bandId: string, postId: string, values: unknown): Promise<{ ok: true } | Fail> {
  if (!(await member(bandId))) return denied();
  const parsed = metricsSchema.safeParse(values);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? VALIDATION_COPY.invalidNumber);
  const result = await logMetrics(bandId, String(postId), parsed.data);
  if (!result.ok) return postError(result.error);
  revalidateSocial();
  return { ok: true };
}

export async function setFollowersAction(bandId: string, input: unknown): Promise<{ ok: true } | Fail> {
  if (!(await member(bandId))) return denied();
  const parsed = followersSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? VALIDATION_COPY.invalidNumber);
  await setFollowers(bandId, parsed.data.platform, parsed.data.followers, parsed.data.date);
  revalidateSocial();
  return { ok: true };
}

// --- Generator -----------------------------------------------------------------------------

/** Writes a batch of drafts with AI. Returns the batch id (the Posts tab shows it). */
export async function generatePostsAction(bandId: string, request: unknown): Promise<{ ok: true; batchId: string; count: number } | Fail> {
  const access = await member(bandId);
  if (!access) return denied();
  const parsed = generateRequestSchema.safeParse(request);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? VALIDATION_COPY.generic);
  const r = parsed.data;
  const needs = SOCIAL_GOALS.find((g) => g.id === r.goal)?.needs ?? null;
  const releaseId = needs === 'release' ? r.releaseId : null;
  const gigId = needs === 'gig' ? r.gigId : null;
  if ((needs === 'release' && !releaseId) || (needs === 'gig' && !gigId)) return fail(VALIDATION_COPY.generic);
  if ((await getBudgetStatus(bandId)).exhausted) return fail(AI_ERROR_COPY.budgetExhausted);

  const loaded = await loadSocialMaterial(bandId, { goal: r.goal, tone: r.tone, releaseId, gigId, platforms: r.platforms, notes: r.notes });
  if (!loaded.ok) return fail(SOCIAL_ERROR_COPY[loaded.error]);
  try {
    const result = await generateSocialPosts(loaded.material, (model, usage) =>
      recordUsage({ bandId, userId: access.user.id, task: 'social', model, usage }),
    );
    if (!result.ok) return result;
    const batchId = randomUUID();
    const used = new Map<string, number>();
    const created = await createPosts(
      bandId,
      access.user.id,
      result.posts.map((p) => {
        const i = used.get(p.platform) ?? 0;
        used.set(p.platform, i + 1);
        return {
          ...p,
          goal: r.goal,
          tone: r.tone,
          batchId,
          releaseId,
          gigId,
          plannedFor: r.slots[p.platform]?.[i] ?? null,
          aiDrafted: true,
        };
      }),
    );
    if (!created.ok) return postError(created.error);
    revalidateSocial();
    return { ok: true, batchId, count: created.ids.length };
  } catch (error) {
    return fail(aiErrorMessage(error));
  }
}

// --- Connections ---------------------------------------------------------------------------

export async function disconnectAction(bandId: string, platform: string): Promise<{ ok: true } | Fail> {
  if (!(await member(bandId))) return denied();
  const parsed = platformSchema.safeParse(platform);
  if (!parsed.success) return fail(VALIDATION_COPY.generic);
  await disconnect(bandId, parsed.data);
  revalidateSocial();
  return { ok: true };
}

export async function syncNowAction(bandId: string, platform: string): Promise<{ ok: true } | Fail> {
  if (!(await member(bandId))) return denied();
  const parsed = platformSchema.safeParse(platform);
  if (!parsed.success) return fail(VALIDATION_COPY.generic);
  const result = await syncPlatform(bandId, parsed.data);
  revalidateSocial();
  return result.ok ? { ok: true } : fail(SOCIAL_CONNECTIONS_COPY.syncFailed);
}

/** Saves the Facebook Page the band picked after signing in. */
export async function choosePageAction(bandId: string, pageId: string): Promise<{ ok: true } | Fail> {
  const access = await member(bandId);
  if (!access) return denied();
  const pending = await readPendingPages(bandId, access.user.id);
  const page = pending?.pages.find((p) => p.id === z.string().parse(String(pageId)));
  if (!page) return fail(SOCIAL_CONNECTIONS_COPY.pickExpired);
  const platform: SocialPlatformId = 'facebook';
  const connector = connectorFor(platform)!;
  const conn = { accountId: page.id, accountName: page.name, accountUrl: null, accessToken: page.token, refreshToken: null, tokenExpiresAt: null };
  try {
    const account = await connector.account(conn);
    await saveConnection(bandId, access.user.id, platform, { accessToken: page.token, refreshToken: null, expiresAt: null, scopes: [] }, account);
  } catch (error) {
    console.error('[social] saving the Facebook Page failed', error);
    return fail(SOCIAL_CONNECTIONS_COPY.errors.failed);
  }
  await clearPendingPages();
  revalidateSocial();
  return { ok: true };
}

import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { AI_CHAT_LIMITS, AI_CONTEXT_LIMITS } from '@config/ai';
import { TOOL_DESCRIPTIONS, TOOL_FIELD_DESCRIPTIONS as F, TOOL_RESULT_TEXT } from '@config/ai_prompts';
import {
  SOCIAL_GOALS,
  SOCIAL_LIMITS,
  SOCIAL_PLATFORM_IDS,
  SOCIAL_POST_ROUTE_PREFIX,
  SOCIAL_POSTS_PARAMS,
  SOCIAL_ROUTE_PREFIX,
  SOCIAL_TONES,
  type SocialGoalId,
  type SocialPlatformId,
  type SocialToneId,
} from '@config/social';
import type { SocialPostStatus } from '@/generated/prisma/enums';
import { normalizeTitle } from '@/lib/music/importer';
import { engagementOf, followerSummary } from '@/lib/social/analytics';
import { checkPost, platformInfo, postFormat } from '@/lib/social/posts';
import { roleAtLeast } from '@/server/auth/access';
import { prisma } from '@/server/db/client';
import { loadSocialMaterial } from '@/server/social/generate';
import { createPosts, loadPostMedia } from '@/server/social/posts';
import { defineTool } from './types';

// Social Media Promotion tools (Phase 7): read posts and numbers, gather the facts for writing
// posts, and (after the user confirms) save posts as drafts. Nothing here publishes or schedules:
// saved posts wait in Needs review, and only the user approves and publishes.

const DAY_MS = 24 * 60 * 60 * 1000;
const STATUSES = ['draft', 'approved', 'scheduled', 'publishing', 'posted', 'failed'] as const satisfies readonly SocialPostStatus[];
const platforms = SOCIAL_PLATFORM_IDS as unknown as [SocialPlatformId, ...SocialPlatformId[]];
const goals = SOCIAL_GOALS.map((g) => g.id) as [SocialGoalId, ...SocialGoalId[]];
const tones = SOCIAL_TONES.map((t) => t.id) as [SocialToneId, ...SocialToneId[]];
const id = z.string().trim().min(1).max(AI_CHAT_LIMITS.idMaxChars);
const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max)}…` : text);
const days = z.number().int().min(1).max(AI_CONTEXT_LIMITS.socialDaysMax);

export const getSocialPostsTool = defineTool({
  name: 'get_social_posts',
  kind: 'read',
  description: TOOL_DESCRIPTIONS.get_social_posts,
  schema: z.object({
    status: z.enum(STATUSES).optional().describe(F.socialStatus),
    platform: z.enum(platforms).optional().describe(F.socialPlatform),
    days: days.optional().describe(F.socialDays),
    limit: z.number().int().min(1).max(AI_CONTEXT_LIMITS.socialPostsMax).optional().describe(F.socialLimit),
  }),
  run: async (ctx, input) => {
    const span = (input.days ?? AI_CONTEXT_LIMITS.socialDaysDefault) * DAY_MS;
    const now = Date.now();
    const from = new Date(now - span);
    const to = new Date(now + span);
    const posts = await prisma.socialPost.findMany({
      where: {
        bandId: ctx.bandId,
        ...(input.status ? { status: input.status } : {}),
        ...(input.platform ? { platform: input.platform } : {}),
        OR: [
          { postedAt: { gte: from, lte: to } },
          { scheduledFor: { gte: from, lte: to } },
          { postedAt: null, scheduledFor: null, createdAt: { gte: from } },
        ],
      },
      orderBy: { updatedAt: 'desc' },
      take: input.limit ?? AI_CONTEXT_LIMITS.socialPostsDefault,
      include: { metrics: { orderBy: { date: 'desc' }, take: 1 } },
    });
    if (!posts.length) return { status: 'ok', data: TOOL_RESULT_TEXT.noSocialPosts };
    return {
      status: 'ok',
      data: posts.map((p) => ({
        id: p.id,
        platform: p.platform,
        status: p.status,
        title: p.title,
        caption: clip(p.body, AI_CONTEXT_LIMITS.socialCaptionChars),
        files: p.mediaIds.length,
        goal: p.goal,
        plannedFor: p.scheduledFor?.toISOString() ?? null,
        postedAt: p.postedAt?.toISOString() ?? null,
        url: p.externalUrl,
        error: p.status === 'failed' ? p.error : null,
        numbers: p.metrics[0]
          ? { date: p.metrics[0].date.toISOString().slice(0, 10), views: p.metrics[0].views, engagement: engagementOf(p.metrics[0]) }
          : null,
      })),
    };
  },
});

export const getSocialStatsTool = defineTool({
  name: 'get_social_stats',
  kind: 'read',
  description: TOOL_DESCRIPTIONS.get_social_stats,
  schema: z.object({
    days: days.optional().describe(F.socialDays),
    platform: z.enum(platforms).optional().describe(F.socialPlatform),
  }),
  run: async (ctx, input) => {
    const period = input.days ?? AI_CONTEXT_LIMITS.socialDaysDefault;
    const since = new Date(Date.now() - period * DAY_MS);
    const only = input.platform ? [input.platform] : [...SOCIAL_PLATFORM_IDS];
    const [snapshots, posts] = await Promise.all([
      prisma.platformStatSnapshot.findMany({
        where: { bandId: ctx.bandId, platform: { in: only }, followers: { not: null } },
        orderBy: { date: 'asc' },
        select: { platform: true, date: true, followers: true },
      }),
      prisma.socialPost.findMany({
        where: { bandId: ctx.bandId, platform: { in: only }, status: 'posted', postedAt: { gte: since } },
        select: { platform: true, mediaIds: true, goal: true, postedAt: true, metrics: { orderBy: { date: 'desc' }, take: 1 } },
      }),
    ]);
    if (!snapshots.length && !posts.length) return { status: 'ok', data: TOOL_RESULT_TEXT.noSocialStats };
    const media = await prisma.mediaAsset.findMany({
      where: { bandId: ctx.bandId, id: { in: [...new Set(posts.flatMap((p) => p.mediaIds))] } },
      select: { id: true, kind: true },
    });
    const kinds = new Map(media.map((m) => [m.id, m.kind]));
    const followers = followerSummary(
      snapshots.map((s) => ({ platform: s.platform, date: s.date.toISOString().slice(0, 10), followers: s.followers! })),
      since.toISOString().slice(0, 10),
    );
    const byPlatform = only.flatMap((platform) => {
      const list = posts.filter((p) => p.platform === platform);
      if (!list.length) return [];
      const measured = list.filter((p) => p.metrics.length);
      const total = measured.reduce((s, p) => s + engagementOf(p.metrics[0]!), 0);
      const formats: Record<string, number> = {};
      for (const p of list) {
        const f = postFormat(p.mediaIds.flatMap((m) => (kinds.has(m) ? [{ kind: kinds.get(m)! }] : [])));
        formats[f] = (formats[f] ?? 0) + 1;
      }
      return [{ platform, posted: list.length, measured: measured.length, avgEngagement: measured.length ? Math.round(total / measured.length) : null, formats }];
    });
    return {
      status: 'ok',
      data: { periodDays: period, followers, posts: byPlatform, note: TOOL_RESULT_TEXT.socialStatsNote },
    };
  },
});

export const getPostFactsTool = defineTool({
  name: 'get_post_facts',
  kind: 'read',
  description: TOOL_DESCRIPTIONS.get_post_facts,
  schema: z.object({
    goal: z.enum(goals).describe(F.socialGoal),
    platforms: z.array(z.enum(platforms)).min(1).max(SOCIAL_LIMITS.platformsMax).describe(F.socialPlatforms),
    release: z.string().trim().max(SOCIAL_LIMITS.titleMaxLength).optional().describe(F.socialRelease),
    gigId: id.optional().describe(F.socialGig),
    tone: z.enum(tones).optional(),
  }),
  run: async (ctx, input) => {
    let releaseId: string | null = null;
    if (input.release) {
      const releases = await prisma.release.findMany({ where: { bandId: ctx.bandId }, select: { id: true, title: true } });
      const key = normalizeTitle(input.release);
      const found = releases.find((r) => r.id === input.release) ?? releases.find((r) => normalizeTitle(r.title) === key);
      if (!found) return { status: 'error', data: { message: TOOL_RESULT_TEXT.releaseNotFound, releases: releases.map((r) => r.title) } };
      releaseId = found.id;
    }
    const loaded = await loadSocialMaterial(ctx.bandId, {
      goal: input.goal,
      tone: input.tone ?? null,
      releaseId,
      gigId: input.gigId ?? null,
      platforms: [...new Set(input.platforms)].map((p) => ({ id: p, count: 1 })),
      notes: '',
    });
    if (!loaded.ok) return { status: 'error', data: TOOL_RESULT_TEXT.failed };
    // The band's profile is already in the chat context, so it's left out here.
    const facts: Partial<typeof loaded.material> = { ...loaded.material };
    delete facts.bandContext;
    const rules = [...new Set(input.platforms)].map((p) => {
      const info = platformInfo(p);
      return {
        platform: p,
        formats: info.formats,
        captionMax: info.captionMax,
        captionTarget: info.captionTarget,
        hashtagsMax: info.hashtagsMax,
        title: info.title,
        titleMax: info.titleMax,
        mediaMax: info.mediaMax,
      };
    });
    return { status: 'ok', data: { instructions: TOOL_RESULT_TEXT.postFacts, rules, releaseId, gigId: input.gigId ?? null, ...facts } };
  },
});

export const saveSocialPostsTool = defineTool({
  name: 'save_social_posts',
  kind: 'write',
  description: TOOL_DESCRIPTIONS.save_social_posts,
  schema: z.object({
    goal: z.enum(goals).optional().describe(F.socialGoal),
    releaseId: id.optional().describe(F.socialRelease),
    gigId: id.optional().describe(F.socialGig),
    posts: z
      .array(
        z.object({
          platform: z.enum(platforms).describe(F.postPlatform),
          title: z.string().trim().max(SOCIAL_LIMITS.titleMaxLength).optional().describe(F.postTitle),
          caption: z.string().trim().min(1).max(SOCIAL_LIMITS.bodyMaxLength).describe(F.postCaption),
          mediaIds: z.array(id).max(SOCIAL_LIMITS.perPlatformMax * 2).optional().describe(F.postMedia),
          plannedFor: z.string().trim().max(AI_CHAT_LIMITS.idMaxChars).optional().describe(F.postPlannedFor),
        }),
      )
      .min(1)
      .max(AI_CONTEXT_LIMITS.socialSaveMax)
      .describe(F.socialPosts),
  }),
  run: async (ctx, input) => {
    if (!roleAtLeast(ctx.role, 'member')) return { status: 'error', data: TOOL_RESULT_TEXT.notAllowed };
    const now = Date.now();
    const planned = input.posts.map((p) => (p.plannedFor ? new Date(p.plannedFor) : null));
    if (planned.some((d) => d && (Number.isNaN(d.getTime()) || d.getTime() <= now))) {
      return { status: 'error', data: TOOL_RESULT_TEXT.plannedInPast };
    }
    const media = await loadPostMedia(ctx.bandId, [...new Set(input.posts.flatMap((p) => p.mediaIds ?? []))]);
    const byId = new Map(media.map((m) => [m.id, m]));
    const problems = input.posts.flatMap((p, i) => {
      const files = (p.mediaIds ?? []).flatMap((m) => (byId.has(m) ? [byId.get(m)!] : []));
      const found = checkPost({ platform: p.platform, title: p.title ?? null, body: p.caption, media: files });
      return found.length ? [{ post: i + 1, platform: p.platform, problems: found.map((f) => f.code) }] : [];
    });
    if (problems.length) return { status: 'error', data: { message: TOOL_RESULT_TEXT.socialPostProblems, problems } };

    const batchId = input.posts.length > 1 ? randomUUID() : null;
    const created = await createPosts(
      ctx.bandId,
      ctx.userId,
      input.posts.map((p, i) => ({
        platform: p.platform,
        title: p.title || null,
        body: p.caption,
        mediaIds: (p.mediaIds ?? []).filter((m) => byId.has(m)),
        goal: input.goal ?? null,
        batchId,
        releaseId: input.releaseId ?? null,
        gigId: input.gigId ?? null,
        plannedFor: planned[i] ?? null,
        aiDrafted: true,
      })),
    );
    if (!created.ok) return { status: 'error', data: created.error === 'limit' ? TOOL_RESULT_TEXT.socialPostLimit : TOOL_RESULT_TEXT.failed };
    const href = batchId ? `${SOCIAL_ROUTE_PREFIX}?${SOCIAL_POSTS_PARAMS.batch}=${batchId}` : `${SOCIAL_POST_ROUTE_PREFIX}/${created.ids[0]}`;
    return { status: 'ok', data: { saved: created.ids.length, status: 'draft', href } };
  },
});

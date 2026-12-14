import { z } from 'zod';
import { VALIDATION_COPY } from '@config/copy';
import {
  SOCIAL_GOALS,
  SOCIAL_LIMITS,
  SOCIAL_PLATFORM_IDS,
  SOCIAL_PLATFORMS,
  SOCIAL_TONES,
  type SocialGoalId,
  type SocialToneId,
} from '@config/social';
import { isAllowedUrl } from '@/lib/profile/links';
import { daySchema } from '@/server/gigs/schema';

// Input checks for Social Media Promotion actions and chat tools.

const ID_MAX = 100;
export const idSchema = z.string().trim().min(1).max(ID_MAX);
export const platformSchema = z.enum(SOCIAL_PLATFORM_IDS);
export const goalSchema = z.enum(SOCIAL_GOALS.map((g) => g.id) as [SocialGoalId, ...SocialGoalId[]]);
export const toneSchema = z.enum(SOCIAL_TONES.map((t) => t.id) as [SocialToneId, ...SocialToneId[]]);
const MEDIA_MAX = Math.max(...SOCIAL_PLATFORMS.map((p) => p.mediaMax));

/** An ISO moment (from the browser, or the AI with an offset). */
export const momentSchema = z
  .string()
  .trim()
  .refine((v) => !Number.isNaN(new Date(v).getTime()), VALIDATION_COPY.invalidDate)
  .transform((v) => new Date(v));

/** A post's content, as the editor saves it. */
export const postInputSchema = z.object({
  platform: platformSchema,
  title: z
    .string()
    .trim()
    .max(SOCIAL_LIMITS.titleMaxLength, VALIDATION_COPY.tooLong)
    .transform((v) => v || null),
  body: z.string().max(SOCIAL_LIMITS.bodyMaxLength, VALIDATION_COPY.tooLong),
  mediaIds: z.array(idSchema).max(MEDIA_MAX),
  releaseId: idSchema.nullable(),
  gigId: idSchema.nullable(),
});
export type PostInput = z.infer<typeof postInputSchema>;

/** The batch generator form. `slots`: planned times per platform, worked out in the browser. */
export const generateRequestSchema = z
  .object({
    goal: goalSchema,
    releaseId: idSchema.nullable(),
    gigId: idSchema.nullable(),
    platforms: z
      .array(z.object({ id: platformSchema, count: z.number().int().min(1).max(SOCIAL_LIMITS.perPlatformMax) }))
      .min(1)
      .max(SOCIAL_LIMITS.platformsMax),
    tone: toneSchema,
    notes: z.string().trim().max(SOCIAL_LIMITS.notesMaxLength, VALIDATION_COPY.tooLong),
    slots: z.record(z.string(), z.array(momentSchema).max(SOCIAL_LIMITS.perPlatformMax)),
  })
  .refine((v) => new Set(v.platforms.map((p) => p.id)).size === v.platforms.length);
export type GenerateRequest = z.infer<typeof generateRequestSchema>;

const count = z.number().int().min(0).max(SOCIAL_LIMITS.metricMax).nullable();
export const metricsSchema = z
  .object({ views: count, likes: count, comments: count, shares: count, saves: count })
  .refine((m) => Object.values(m).some((v) => v !== null), VALIDATION_COPY.numbersRequired);
export type MetricsInput = z.infer<typeof metricsSchema>;

export const followersSchema = z.object({
  platform: platformSchema,
  followers: z.number().int().min(0).max(SOCIAL_LIMITS.followersMax),
  date: daySchema,
});

export const externalUrlSchema = z
  .string()
  .trim()
  .max(SOCIAL_LIMITS.externalUrlMaxLength, VALIDATION_COPY.tooLong)
  .refine((v) => !v || isAllowedUrl(v), VALIDATION_COPY.invalidUrl)
  .transform((v) => v || null);

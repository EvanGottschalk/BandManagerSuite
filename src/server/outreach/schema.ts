import { z } from 'zod';
import { CONTACT_TYPES } from '@config/contacts';
import { VALIDATION_COPY } from '@config/copy';
import {
  CAMPAIGN_GOALS,
  LIST_SEPARATOR,
  OUTREACH_LIMITS,
  OUTREACH_MESSAGE_KINDS,
  OUTREACH_PITCH,
  OUTREACH_STAGES,
} from '@config/outreach';
import type { CampaignGoal, ContactType, OutreachMessageKind, OutreachStage } from '@/generated/prisma/enums';
import { splitList } from '@/lib/outreach/outreach';
import { optionalText } from '@/server/forms';
import { contactFormSchema, daySchema } from '@/server/gigs/schema';

const contactTypes = CONTACT_TYPES.map((c) => c.id) as [ContactType, ...ContactType[]];
const goals = CAMPAIGN_GOALS.map((g) => g.id) as [CampaignGoal, ...CampaignGoal[]];
const stages = OUTREACH_STAGES.map((s) => s.id) as [OutreachStage, ...OutreachStage[]];
const kinds = OUTREACH_MESSAGE_KINDS.map((k) => k.id) as [OutreachMessageKind, ...OutreachMessageKind[]];

export const contactTypeSchema = z.enum(contactTypes);
export const outreachStageSchema = z.enum(stages);
export const messageKindSchema = z.enum(kinds);

/** "indie, shoegaze" → ["indie", "shoegaze"]. */
const listField = (max: number) =>
  z
    .string()
    .trim()
    .transform((v) => splitList(v, LIST_SEPARATOR, max, OUTREACH_LIMITS.tagMaxLength));

/** The full contact form (Direct Promotion): the booking contact fields plus CRM fields. */
export const outreachContactFormSchema = contactFormSchema.extend({
  location: optionalText(OUTREACH_LIMITS.locationMaxLength),
  genres: listField(OUTREACH_LIMITS.genresMax),
  tags: listField(OUTREACH_LIMITS.tagsMax),
  optedOut: z.string().transform((v) => v === 'on' || v === 'true'),
});

export type OutreachContactInput = z.infer<typeof outreachContactFormSchema>;
export const OUTREACH_CONTACT_FORM_FIELDS = [
  'type',
  'name',
  'organization',
  'email',
  'phone',
  'website',
  'location',
  'genres',
  'tags',
  'notes',
  'optedOut',
] as const;
export type OutreachContactFormField = (typeof OUTREACH_CONTACT_FORM_FIELDS)[number];

export type OutreachContactFormState = {
  fieldErrors?: Partial<Record<OutreachContactFormField, string>>;
  formError?: string;
  values?: Record<OutreachContactFormField, string>;
  savedAt?: number;
  contactId?: string;
};

const optionalDay = z
  .string()
  .trim()
  .refine((v) => v === '' || daySchema.safeParse(v).success, VALIDATION_COPY.invalidDate)
  .transform((v) => v || null);

export const campaignFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, VALIDATION_COPY.campaignNameRequired)
      .max(OUTREACH_LIMITS.campaignNameMaxLength, VALIDATION_COPY.tooLong),
    goal: z.enum(goals),
    releaseId: z.string().trim(),
    gigId: z.string().trim(),
    brief: optionalText(OUTREACH_LIMITS.briefMaxLength),
    startDate: optionalDay,
    endDate: optionalDay,
  })
  .refine((v) => !v.startDate || !v.endDate || v.endDate >= v.startDate, {
    message: VALIDATION_COPY.endBeforeStart,
    path: ['endDate'],
  })
  .transform((v) => ({
    ...v,
    // Only the link that matches the goal is kept.
    releaseId: v.goal === 'release' && v.releaseId ? v.releaseId : null,
    gigId: v.goal === 'gig' && v.gigId ? v.gigId : null,
  }));

export type CampaignInput = z.infer<typeof campaignFormSchema>;
export const CAMPAIGN_FORM_FIELDS = ['name', 'goal', 'releaseId', 'gigId', 'brief', 'startDate', 'endDate'] as const;
export type CampaignFormField = (typeof CAMPAIGN_FORM_FIELDS)[number];

export type CampaignFormState = {
  fieldErrors?: Partial<Record<CampaignFormField, string>>;
  formError?: string;
  values?: Record<CampaignFormField, string>;
  savedAt?: number;
  campaignId?: string;
};

/** An email being written (draft) or a reply being logged. */
export const emailSchema = z.object({
  subject: z.string().trim().min(1, VALIDATION_COPY.subjectRequired).max(OUTREACH_LIMITS.subjectMaxLength, VALIDATION_COPY.tooLong),
  body: z.string().trim().min(1, VALIDATION_COPY.bodyRequired).max(OUTREACH_LIMITS.bodyMaxLength, VALIDATION_COPY.tooLong),
});

export const draftSchema = emailSchema.extend({ kind: z.enum(['pitch', 'follow_up']) });
export type DraftInput = z.infer<typeof draftSchema>;

export const pitchRequestSchema = z.object({
  kind: z.enum(['pitch', 'follow_up']),
  notes: z.string().trim().max(OUTREACH_PITCH.notesMaxLength, VALIDATION_COPY.tooLong),
});

export const threadNotesSchema = optionalText(OUTREACH_LIMITS.threadNotesMaxLength);
export const followUpDaySchema = z.union([daySchema, z.literal('').transform(() => null)]);

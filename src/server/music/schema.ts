import { z } from 'zod';
import { VALIDATION_COPY } from '@config/copy';
import {
  RELEASE_FORM_LIMITS,
  RELEASE_TYPES,
  STAT_PLATFORMS,
  TRACK_FORM_LIMITS,
  UPC_PATTERN,
} from '@config/music';
import type { ReleaseType } from '@/generated/prisma/enums';
import { parseDuration } from '@/lib/format';
import { normalizeIsrc } from '@/lib/music/importer';
import { optionalText } from '@/server/forms';

const releaseTypes = RELEASE_TYPES.map((t) => t.id) as [ReleaseType, ...ReleaseType[]];
const platformIds = STAT_PLATFORMS.map((p) => p.id) as [string, ...string[]];

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

/** YYYY-MM-DD from a date input → a UTC Date; '' → null. */
const optionalDay = z
  .string()
  .trim()
  .refine((v) => v === '' || (DAY_PATTERN.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`))), VALIDATION_COPY.invalidDate)
  .transform((v) => (v ? new Date(`${v}T00:00:00Z`) : null));

/** Optional non-negative number field ('' → null). */
const optionalAmount = (integer: boolean) =>
  z
    .string()
    .trim()
    .transform((v) => v.replace(/,/g, ''))
    .refine((v) => v === '' || (Number.isFinite(Number(v)) && Number(v) >= 0), VALIDATION_COPY.invalidNumber)
    .transform((v) => (v === '' ? null : integer ? Math.round(Number(v)) : Number(v)));

export const releaseFormSchema = z.object({
  title: z.string().trim().min(1, VALIDATION_COPY.titleRequired).max(RELEASE_FORM_LIMITS.titleMaxLength, VALIDATION_COPY.tooLong),
  type: z.enum(releaseTypes),
  releaseDate: optionalDay,
  upc: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s-]/g, ''))
    .refine((v) => v === '' || UPC_PATTERN.test(v), VALIDATION_COPY.invalidUpc)
    .transform((v) => v || null),
  label: optionalText(RELEASE_FORM_LIMITS.labelMaxLength),
  notes: optionalText(RELEASE_FORM_LIMITS.notesMaxLength),
});

export const RELEASE_FORM_FIELDS = ['title', 'type', 'releaseDate', 'upc', 'label', 'notes'] as const;
export type ReleaseFormField = (typeof RELEASE_FORM_FIELDS)[number];

export type ReleaseFormState = {
  fieldErrors?: Partial<Record<ReleaseFormField, string>>;
  formError?: string;
  values?: Record<ReleaseFormField, string>;
  savedAt?: number;
  releaseId?: string; // Set after creating, so the form can open the new release
};

export const trackFormSchema = z.object({
  title: z.string().trim().min(1, VALIDATION_COPY.titleRequired).max(TRACK_FORM_LIMITS.titleMaxLength, VALIDATION_COPY.tooLong),
  isrc: z
    .string()
    .trim()
    .refine((v) => v === '' || normalizeIsrc(v) !== null, VALIDATION_COPY.invalidIsrc)
    .transform((v) => (v ? normalizeIsrc(v) : null)),
  duration: z
    .string()
    .trim()
    .refine((v) => {
      if (v === '') return true;
      const seconds = parseDuration(v);
      return seconds !== null && seconds > 0 && seconds <= TRACK_FORM_LIMITS.maxDurationSec;
    }, VALIDATION_COPY.invalidDuration)
    .transform((v) => (v ? parseDuration(v) : null)),
  releaseId: z.string().trim().transform((v) => v || null),
});

export const TRACK_FORM_FIELDS = ['title', 'isrc', 'duration', 'releaseId'] as const;
export type TrackFormField = (typeof TRACK_FORM_FIELDS)[number];

export type TrackFormState = {
  fieldErrors?: Partial<Record<TrackFormField, string>>;
  formError?: string;
  values?: Record<TrackFormField, string>;
  savedAt?: number;
};

export const manualStatSchema = z
  .object({
    platform: z.enum(platformIds),
    month: z.string().trim().regex(MONTH_PATTERN, VALIDATION_COPY.invalidMonth),
    streams: optionalAmount(true),
    sales: optionalAmount(true),
    revenue: optionalAmount(false),
  })
  .refine((v) => v.streams !== null || v.sales !== null || v.revenue !== null, {
    message: VALIDATION_COPY.numbersRequired,
    path: ['streams'],
  });

export const MANUAL_STAT_FIELDS = ['platform', 'month', 'streams', 'sales', 'revenue'] as const;
export type ManualStatField = (typeof MANUAL_STAT_FIELDS)[number];

export type ManualStatState = {
  fieldErrors?: Partial<Record<ManualStatField, string>>;
  formError?: string;
  values?: Record<ManualStatField, string>;
  savedAt?: number;
};

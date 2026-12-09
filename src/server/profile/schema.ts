import { z } from 'zod';
import { LINK_PLATFORMS, PROFILE_FORM_LIMITS } from '@config/band_profile';
import { VALIDATION_COPY } from '@config/copy';
import { BAND_FORM_LIMITS } from '@config/ui_config';
import { parseGenres } from '@/lib/genres';
import { isAllowedUrl, linkFieldName, type ProfileLinks } from '@/lib/profile/links';
import { firstErrorPerField, optionalText } from '@/server/forms';

/** Text fields of the Band Profile details form (links are validated separately). */
export const profileFieldsSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, VALIDATION_COPY.bandNameRequired)
    .max(BAND_FORM_LIMITS.nameMaxLength, VALIDATION_COPY.bandNameTooLong),
  tagline: optionalText(PROFILE_FORM_LIMITS.taglineMaxLength),
  location: optionalText(BAND_FORM_LIMITS.locationMaxLength),
  formedYear: z
    .string()
    .trim()
    .refine((v) => {
      if (!v) return true;
      const year = Number(v);
      return Number.isInteger(year) && year >= PROFILE_FORM_LIMITS.formedYearMin && year <= new Date().getFullYear();
    }, VALIDATION_COPY.formedYearRange)
    .transform((v) => (v ? Number(v) : null)),
  genres: z
    .string()
    .transform(parseGenres)
    .pipe(
      z
        .array(z.string().max(BAND_FORM_LIMITS.genreMaxLength, VALIDATION_COPY.genreTooLong))
        .max(BAND_FORM_LIMITS.genresMax, VALIDATION_COPY.tooManyGenres),
    ),
  bioShort: optionalText(PROFILE_FORM_LIMITS.bioShortMaxLength),
  bioLong: optionalText(PROFILE_FORM_LIMITS.bioLongMaxLength),
  influences: optionalText(PROFILE_FORM_LIMITS.influencesMaxLength),
  goals: optionalText(PROFILE_FORM_LIMITS.goalsMaxLength),
  contactEmail: z
    .string()
    .trim()
    .max(PROFILE_FORM_LIMITS.emailMaxLength, VALIDATION_COPY.tooLong)
    .refine((v) => !v || z.email().safeParse(v).success, VALIDATION_COPY.invalidEmail)
    .transform((v) => v || null),
});

export type ProfileFields = z.infer<typeof profileFieldsSchema>;

const linkSchema = z
  .string()
  .trim()
  .max(PROFILE_FORM_LIMITS.urlMaxLength, VALIDATION_COPY.tooLong)
  .refine((v) => !v || isAllowedUrl(v), VALIDATION_COPY.invalidUrl);

/** Every field name the form submits (text fields, then links). */
export const PROFILE_FORM_FIELDS: readonly string[] = [
  ...Object.keys(profileFieldsSchema.shape),
  ...LINK_PLATFORMS.map((p) => linkFieldName(p.id)),
];

export type ProfileFormValues = Record<string, string>;

export type ParsedProfileForm =
  | { success: true; data: ProfileFields & { links: ProfileLinks } }
  | { success: false; fieldErrors: Record<string, string> };

/** Validates the whole form. Field errors are keyed by form field name. */
export function parseProfileForm(values: ProfileFormValues): ParsedProfileForm {
  const fieldErrors: Record<string, string> = {};
  const links: ProfileLinks = {};

  for (const platform of LINK_PLATFORMS) {
    const field = linkFieldName(platform.id);
    const result = linkSchema.safeParse(values[field] ?? '');
    if (!result.success) fieldErrors[field] = result.error.issues[0]?.message ?? VALIDATION_COPY.invalidUrl;
    else if (result.data) links[platform.id] = result.data;
  }

  const fields = profileFieldsSchema.safeParse(values);
  if (!fields.success) Object.assign(fieldErrors, firstErrorPerField(fields.error));

  if (!fields.success || Object.keys(fieldErrors).length > 0) return { success: false, fieldErrors };
  return { success: true, data: { ...fields.data, links } };
}

export type ProfileFormState = {
  fieldErrors?: Record<string, string>;
  formError?: string;
  values?: ProfileFormValues;
  /** Set on success, so the form can show "Saved" once per save. */
  savedAt?: number;
};

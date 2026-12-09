import { z } from 'zod';
import { MEMBER_FORM_LIMITS } from '@config/band_profile';
import { VALIDATION_COPY } from '@config/copy';
import { optionalText } from '@/server/forms';

export const memberFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, VALIDATION_COPY.memberNameRequired)
    .max(MEMBER_FORM_LIMITS.nameMaxLength, VALIDATION_COPY.tooLong),
  role: optionalText(MEMBER_FORM_LIMITS.roleMaxLength),
  bio: optionalText(MEMBER_FORM_LIMITS.bioMaxLength),
});

export const MEMBER_FORM_FIELDS = ['name', 'role', 'bio'] as const;
export type MemberFormField = (typeof MEMBER_FORM_FIELDS)[number];

export type MemberFormState = {
  fieldErrors?: Partial<Record<MemberFormField, string>>;
  formError?: string;
  values?: Record<MemberFormField, string>;
  savedAt?: number;
};

import { z } from 'zod';
import { VALIDATION_COPY } from '@config/copy';
import { MEDIA_FORM_LIMITS, MEDIA_KINDS, MEDIA_TAG_SEPARATOR } from '@config/media';
import { parseList } from '@/lib/genres';
import { optionalText } from '@/server/forms';

export const parseTags = (input: string) => parseList(input, MEDIA_TAG_SEPARATOR);

/** The edit-file dialog. `inEpk` arrives as the checkbox value ("on") or ''. */
export const mediaEditSchema = z.object({
  kind: z.enum(MEDIA_KINDS as [string, ...string[]]),
  caption: optionalText(MEDIA_FORM_LIMITS.captionMaxLength),
  tags: z
    .string()
    .transform(parseTags)
    .pipe(
      z
        .array(z.string().max(MEDIA_FORM_LIMITS.tagMaxLength, VALIDATION_COPY.tagTooLong))
        .max(MEDIA_FORM_LIMITS.tagsMax, VALIDATION_COPY.tooManyTags),
    ),
  inEpk: z.string().transform((v) => v !== ''),
});

export const MEDIA_EDIT_FIELDS = ['kind', 'caption', 'tags', 'inEpk'] as const;
export type MediaEditField = (typeof MEDIA_EDIT_FIELDS)[number];

export type MediaEditState = {
  fieldErrors?: Partial<Record<MediaEditField, string>>;
  formError?: string;
  values?: Record<MediaEditField, string>;
  savedAt?: number;
};

export type UploadRequest = { fileName: string; contentType: string; sizeBytes: number };

import { z } from 'zod';
import { VALIDATION_COPY } from '@config/copy';
import { BAND_FORM_LIMITS } from '@config/ui_config';
import { parseGenres } from '@/lib/genres';

/** Validates the onboarding "create band" form. Genres arrive as one comma-separated string. */
export const createBandSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, VALIDATION_COPY.bandNameRequired)
    .max(BAND_FORM_LIMITS.nameMaxLength, VALIDATION_COPY.bandNameTooLong),
  location: z
    .string()
    .trim()
    .max(BAND_FORM_LIMITS.locationMaxLength, VALIDATION_COPY.locationTooLong)
    .transform((v) => v || null),
  genres: z
    .string()
    .transform(parseGenres)
    .pipe(
      z
        .array(z.string().max(BAND_FORM_LIMITS.genreMaxLength, VALIDATION_COPY.genreTooLong))
        .max(BAND_FORM_LIMITS.genresMax, VALIDATION_COPY.tooManyGenres),
    ),
});

export type CreateBandInput = z.infer<typeof createBandSchema>;

export type CreateBandFormState = {
  fieldErrors?: Partial<Record<'name' | 'location' | 'genres', string>>;
  formError?: string;
  values?: { name: string; location: string; genres: string };
};

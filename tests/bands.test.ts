import { describe, expect, it } from 'vitest';
import { VALIDATION_COPY } from '@config/copy';
import { BAND_FORM_LIMITS } from '@config/ui_config';
import { parseGenres } from '@/lib/genres';
import { createBandSchema } from '@/server/bands/schema';

describe('parseGenres', () => {
  it('trims, drops empties, and de-duplicates case-insensitively', () => {
    expect(parseGenres(' indie rock, Synth-pop , ,Indie Rock,  dream   pop')).toEqual([
      'indie rock',
      'Synth-pop',
      'dream pop',
    ]);
  });

  it('returns an empty list for blank input', () => {
    expect(parseGenres('')).toEqual([]);
  });
});

describe('createBandSchema', () => {
  it('accepts a name only, normalizing optional fields', () => {
    const result = createBandSchema.parse({ name: '  Night Delay ', location: ' ', genres: '' });
    expect(result).toEqual({ name: 'Night Delay', location: null, genres: [] });
  });

  it('requires a name', () => {
    const result = createBandSchema.safeParse({ name: '   ', location: '', genres: '' });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(VALIDATION_COPY.bandNameRequired);
  });

  it('limits the number of genres', () => {
    const genres = Array.from({ length: BAND_FORM_LIMITS.genresMax + 1 }, (_, i) => `g${i}`).join(',');
    const result = createBandSchema.safeParse({ name: 'X', location: '', genres });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(VALIDATION_COPY.tooManyGenres);
  });
});

import { describe, expect, it } from 'vitest';
import { COMPLETENESS_CHECKS } from '@config/band_profile';
import { VALIDATION_COPY } from '@config/copy';
import { computeCompleteness, type CompletenessInput } from '@/lib/profile/completeness';
import { isAllowedUrl, linkFieldName, orderedLinks, readProfileLinks } from '@/lib/profile/links';
import { PROFILE_FORM_FIELDS, parseProfileForm } from '@/server/profile/schema';

const EMPTY: CompletenessInput = {
  tagline: null,
  bioShort: null,
  bioLong: null,
  genres: [],
  location: null,
  influences: null,
  goals: null,
  contactEmail: null,
  links: {},
  memberCount: 0,
  photoCount: 0,
  logoCount: 0,
};

const FULL: CompletenessInput = {
  tagline: 'Dark synth from the night shift',
  bioShort: 'Short.',
  bioLong: 'Long.',
  genres: ['synth-pop'],
  location: 'Somewhere',
  influences: 'Things',
  goals: 'More shows',
  contactEmail: 'band@example.com',
  links: { website: 'https://example.com', spotify: 'https://open.spotify.com/artist/x' },
  memberCount: 3,
  photoCount: 1,
  logoCount: 1,
};

describe('computeCompleteness', () => {
  it('scores an empty profile at 0 with every check missing', () => {
    const result = computeCompleteness(EMPTY);
    expect(result.percent).toBe(0);
    expect(result.checks.every((c) => !c.done)).toBe(true);
    expect(result.checks).toHaveLength(COMPLETENESS_CHECKS.length);
  });

  it('scores a full profile at 100', () => {
    expect(computeCompleteness(FULL).percent).toBe(100);
  });

  it('treats whitespace-only text as missing', () => {
    const result = computeCompleteness({ ...FULL, bioShort: '   ' });
    expect(result.checks.find((c) => c.id === 'bioShort')?.done).toBe(false);
    expect(result.percent).toBeLessThan(100);
  });

  it('needs at least two links', () => {
    const result = computeCompleteness({ ...FULL, links: { website: 'https://example.com' } });
    expect(result.checks.find((c) => c.id === 'links')?.done).toBe(false);
  });
});

describe('profile links', () => {
  it('accepts only absolute http(s) URLs', () => {
    expect(isAllowedUrl('https://example.com/x')).toBe(true);
    expect(isAllowedUrl('http://example.com')).toBe(true);
    expect(isAllowedUrl('javascript:alert(1)')).toBe(false);
    expect(isAllowedUrl('example.com')).toBe(false);
    expect(isAllowedUrl('')).toBe(false);
  });

  it('reads stored JSON defensively', () => {
    expect(readProfileLinks(null)).toEqual({});
    expect(readProfileLinks(['https://example.com'])).toEqual({});
    expect(
      readProfileLinks({ website: 'https://example.com', unknown: 'https://x.com', spotify: 'javascript:x', x: 5 }),
    ).toEqual({ website: 'https://example.com' });
  });

  it('orders links by the platform list in config', () => {
    const ordered = orderedLinks({ instagram: 'https://instagram.com/a', website: 'https://a.com' });
    expect(ordered.map((l) => l.id)).toEqual(['website', 'instagram']);
  });
});

function formValues(overrides: Record<string, string> = {}) {
  return { ...Object.fromEntries(PROFILE_FORM_FIELDS.map((f) => [f, ''])), name: 'Night Delay', ...overrides };
}

describe('parseProfileForm', () => {
  it('normalizes blanks to null and collects links', () => {
    const result = parseProfileForm(
      formValues({
        genres: 'synth-pop, darkwave',
        formedYear: '2019',
        [linkFieldName('website')]: ' https://example.com ',
      }),
    );
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data).toMatchObject({
      name: 'Night Delay',
      tagline: null,
      formedYear: 2019,
      genres: ['synth-pop', 'darkwave'],
      contactEmail: null,
      links: { website: 'https://example.com' },
    });
  });

  it('reports field errors by form field name', () => {
    const result = parseProfileForm(
      formValues({
        name: ' ',
        contactEmail: 'not-an-email',
        formedYear: '1800',
        [linkFieldName('spotify')]: 'spotify.com/artist',
      }),
    );
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.fieldErrors).toMatchObject({
      name: VALIDATION_COPY.bandNameRequired,
      contactEmail: VALIDATION_COPY.invalidEmail,
      formedYear: VALIDATION_COPY.formedYearRange,
      [linkFieldName('spotify')]: VALIDATION_COPY.invalidUrl,
    });
  });

  it('rejects a formed year in the future', () => {
    const result = parseProfileForm(formValues({ formedYear: String(new Date().getFullYear() + 1) }));
    expect(result.success).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import { BAND_FORM_LIMITS, BAND_SLUG_FALLBACK } from '@config/ui_config';
import { slugify, uniqueSlug } from '@/lib/slug';

describe('slugify', () => {
  it('lowercases and hyphenates', () => {
    expect(slugify('Night Delay')).toBe('night-delay');
  });

  it('strips accents and punctuation, and trims hyphens', () => {
    expect(slugify('  Mötley Crüe!! ')).toBe('motley-crue');
    expect(slugify('AC/DC')).toBe('ac-dc');
  });

  it('caps length without leaving a trailing hyphen', () => {
    const slug = slugify(`${'a'.repeat(BAND_FORM_LIMITS.slugMaxLength - 1)} band`);
    expect(slug.length).toBeLessThanOrEqual(BAND_FORM_LIMITS.slugMaxLength);
    expect(slug.endsWith('-')).toBe(false);
  });
});

describe('uniqueSlug', () => {
  it('returns the base slug when free', async () => {
    expect(await uniqueSlug('Night Delay', async () => false)).toBe('night-delay');
  });

  it('appends the first free number when taken', async () => {
    const taken = new Set(['night-delay', 'night-delay-2']);
    expect(await uniqueSlug('Night Delay', async (s) => taken.has(s))).toBe('night-delay-3');
  });

  it('falls back when the name has no slug-able characters', async () => {
    expect(await uniqueSlug('🎸🎸', async () => false)).toBe(BAND_SLUG_FALLBACK);
  });
});

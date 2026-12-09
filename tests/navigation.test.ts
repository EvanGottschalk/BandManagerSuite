import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_ROUTE, NAV_SECTIONS } from '@config/navigation';
import { findSectionForPath } from '@/lib/navigation';

describe('navigation config', () => {
  it('has unique ids and routes', () => {
    expect(new Set(NAV_SECTIONS.map((s) => s.id)).size).toBe(NAV_SECTIONS.length);
    expect(new Set(NAV_SECTIONS.map((s) => s.href)).size).toBe(NAV_SECTIONS.length);
  });

  it('has a page file for every section', () => {
    for (const section of NAV_SECTIONS) {
      const page = new URL(`../src/app/(app)${section.href}/page.tsx`, import.meta.url);
      expect(existsSync(page), `missing page for ${section.href}`).toBe(true);
    }
  });

  it('fits the mobile tab bar: 4 tabs + "More"', () => {
    expect(NAV_SECTIONS.filter((s) => s.mobile === 'tab')).toHaveLength(4);
  });

  it('defaults to an existing section', () => {
    expect(NAV_SECTIONS.some((s) => s.href === DEFAULT_ROUTE)).toBe(true);
  });
});

describe('findSectionForPath', () => {
  it('matches exact routes and sub-routes', () => {
    expect(findSectionForPath('/music')?.id).toBe('music');
    expect(findSectionForPath('/music/release-123')?.id).toBe('music');
    expect(findSectionForPath('/promotion/social')?.id).toBe('social');
  });

  it('does not match on a shared prefix', () => {
    expect(findSectionForPath('/musician')).toBeUndefined();
    expect(findSectionForPath('/promotion')).toBeUndefined();
  });
});

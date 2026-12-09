import { BAND_FORM_LIMITS, BAND_SLUG_FALLBACK } from '@config/ui_config';

/** "Night Delay!" -> "night-delay". Strips accents and anything that isn't a-z / 0-9. */
export function slugify(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, BAND_FORM_LIMITS.slugMaxLength)
    .replace(/-+$/g, '');
}

/**
 * Returns `base`, or `base-2`, `base-3`, … — the first one `isTaken` says is free.
 * Falls back to BAND_SLUG_FALLBACK when the name has no slug-able characters (e.g. only emoji).
 */
export async function uniqueSlug(
  name: string,
  isTaken: (slug: string) => Promise<boolean>,
): Promise<string> {
  const base = slugify(name) || BAND_SLUG_FALLBACK;
  if (!(await isTaken(base))) return base;
  for (let n = 2; ; n++) {
    const candidate = `${base}-${n}`;
    if (!(await isTaken(candidate))) return candidate;
  }
}

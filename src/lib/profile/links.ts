import { ALLOWED_LINK_PROTOCOLS, LINK_PLATFORMS, type LinkPlatformId } from '@config/band_profile';

export type ProfileLinks = Partial<Record<LinkPlatformId, string>>;

const PLATFORM_IDS = new Set<string>(LINK_PLATFORMS.map((p) => p.id));

/** Form field name for a platform link input. */
export const linkFieldName = (id: LinkPlatformId) => `link_${id}`;

/** True for an absolute http(s) URL. */
export function isAllowedUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (ALLOWED_LINK_PROTOCOLS as readonly string[]).includes(url.protocol) && Boolean(url.hostname);
  } catch {
    return false;
  }
}

/**
 * Reads the `links` JSON column defensively: keeps only known platforms with valid URLs.
 * The column is user-controlled data, so never trust its shape.
 */
export function readProfileLinks(value: unknown): ProfileLinks {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const links: ProfileLinks = {};
  for (const [key, url] of Object.entries(value)) {
    if (PLATFORM_IDS.has(key) && typeof url === 'string' && isAllowedUrl(url)) {
      links[key as LinkPlatformId] = url;
    }
  }
  return links;
}

/** Links in config order, with their platform labels. */
export function orderedLinks(links: ProfileLinks): { id: LinkPlatformId; label: string; url: string }[] {
  return LINK_PLATFORMS.flatMap((p) => {
    const url = links[p.id];
    return url ? [{ id: p.id, label: p.label, url }] : [];
  });
}

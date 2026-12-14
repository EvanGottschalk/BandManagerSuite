import { randomBytes } from 'node:crypto';
import { SITE_URL } from '@config/site_metadata';
import { SOCIAL_CALLBACK_ROUTE, SOCIAL_MEDIA_LINK_TTL_SECONDS, SOCIAL_MEDIA_ROUTE, type SocialPlatformId } from '@config/social';
import { openJson, sealJson } from '@/server/crypto/tokens';

// OAuth and public links for social platforms: the app's public address, redirect URIs, the
// state cookie that ties a sign-in to the band that started it, and signed media links.

/** The app's public address: APP_PUBLIC_URL (e.g. a tunnel during development) or SITE_URL. */
export function appUrl(): string {
  return (process.env.APP_PUBLIC_URL || SITE_URL).replace(/\/+$/, '');
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

/** Platforms download media from appUrl(), so it must be reachable from the internet. */
export function isPublicAppUrl(url: string = appUrl()): boolean {
  try {
    const { hostname, protocol } = new URL(url);
    return protocol === 'https:' && !LOCAL_HOSTS.has(hostname);
  } catch {
    return false;
  }
}

/** Where a platform sends the user back after sign-in (register this in each platform's app settings). */
export const redirectUriFor = (platform: SocialPlatformId) => `${appUrl()}${SOCIAL_CALLBACK_ROUTE}/${platform}`;

export type OAuthState = { state: string; platform: SocialPlatformId; bandId: string; userId: string; exp: number };

/** A new sign-in attempt: the random `state` sent to the platform, and the sealed cookie value. */
export function newOAuthState(platform: SocialPlatformId, bandId: string, userId: string, ttlSeconds: number, now: Date = new Date()) {
  const state = randomBytes(24).toString('base64url');
  const value: OAuthState = { state, platform, bandId, userId, exp: now.getTime() + ttlSeconds * 1000 };
  return { state, cookie: sealJson(value) };
}

/** The sign-in this callback belongs to, if the cookie is valid, unexpired, and matches. */
export function checkOAuthState(cookie: string | undefined, platform: string, state: string | null, userId: string, now: Date = new Date()): OAuthState | null {
  const value = openJson<OAuthState>(cookie);
  if (!value || !state) return null;
  if (value.state !== state || value.platform !== platform || value.userId !== userId || value.exp < now.getTime()) return null;
  return value;
}

type MediaLink = { k: string; t: string; exp: number };

/** A signed link to one media file, served by SOCIAL_MEDIA_ROUTE (for platforms that download it). */
export function mediaLink(storageKey: string, contentType: string, fileName: string, now: Date = new Date()): string {
  const token = sealJson({ k: storageKey, t: contentType, exp: now.getTime() + SOCIAL_MEDIA_LINK_TTL_SECONDS * 1000 } satisfies MediaLink);
  return `${appUrl()}${SOCIAL_MEDIA_ROUTE}/${token}/${encodeURIComponent(fileName)}`;
}

/** The file a media link points to, if the link is valid and unexpired. */
export function openMediaLink(token: string, now: Date = new Date()): { storageKey: string; contentType: string } | null {
  const value = openJson<MediaLink>(token);
  if (!value || typeof value.k !== 'string' || typeof value.t !== 'string' || value.exp < now.getTime()) return null;
  return { storageKey: value.k, contentType: value.t };
}

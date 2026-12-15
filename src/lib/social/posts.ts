import {
  SOCIAL_CREATE_PARAMS,
  SOCIAL_CREATE_ROUTE,
  SOCIAL_GOALS,
  SOCIAL_PLATFORMS,
  SOCIAL_POST_STATUSES,
  SOCIAL_PUBLISH,
  SOCIAL_TONES,
  type SocialFormat,
  type SocialPlatform,
  type SocialPlatformId,
} from '@config/social';
import type { MediaKind, SocialPostStatus } from '@/generated/prisma/enums';

// Social posts: what format a post is, whether a platform takes it, and caption helpers.
// Pure, so the editor, the server checks, the generator, and tests share it.

export const isSocialPlatform = (id: string): id is SocialPlatformId => SOCIAL_PLATFORMS.some((p) => p.id === id);

export function platformInfo(id: string): SocialPlatform {
  return SOCIAL_PLATFORMS.find((p) => p.id === id) ?? SOCIAL_PLATFORMS[0]!;
}

export function postStatusInfo(id: SocialPostStatus) {
  return SOCIAL_POST_STATUSES.find((s) => s.id === id) ?? SOCIAL_POST_STATUSES[0]!;
}

/** Social → Create, pre-filled for a release (release hype) or a gig (gig promo). */
export function socialCreateHref(kind: 'release' | 'gig', id: string): string {
  const goal = kind === 'release' ? 'release_hype' : 'gig_promo';
  const key = kind === 'release' ? SOCIAL_CREATE_PARAMS.release : SOCIAL_CREATE_PARAMS.gig;
  return `${SOCIAL_CREATE_ROUTE}?${new URLSearchParams({ [SOCIAL_CREATE_PARAMS.goal]: goal, [key]: id })}`;
}

export const goalLabel =(id: string | null) => SOCIAL_GOALS.find((g) => g.id === id)?.label ?? null;
export const toneLabel = (id: string | null) => SOCIAL_TONES.find((t) => t.id === id)?.label ?? null;

/** Media as the checks see it. */
export type PostMedia = { id: string; kind: MediaKind; sizeBytes: number };

const IMAGE_KINDS: readonly MediaKind[] = ['photo', 'logo'];
export const isImage = (kind: MediaKind) => IMAGE_KINDS.includes(kind);
export const isVideo = (kind: MediaKind) => kind === 'video';
export const isPostable = (kind: MediaKind) => isImage(kind) || isVideo(kind);

/** What the post is, from its media. */
export function postFormat(media: readonly { kind: MediaKind }[]): SocialFormat {
  if (media.length === 0) return 'text';
  if (media.length > 1) return 'carousel';
  return isVideo(media[0]!.kind) ? 'video' : 'photo';
}

const HASHTAG_PATTERN = /(^|\s)#[\p{L}\p{N}_]+/gu;

/** Characters as people count them (emoji count once). */
export const charCount = (text: string) => [...text].length;

export function countHashtags(text: string): number {
  return text.match(HASHTAG_PATTERN)?.length ?? 0;
}

/** "#Tag" from "tag", "#tag", or "# tag" (letters, numbers, and underscores only); null if nothing's left. */
export function normalizeHashtag(tag: string): string | null {
  const clean = tag.replace(/^#+/, '').replace(/[^\p{L}\p{N}_]/gu, '');
  return clean ? `#${clean}` : null;
}

/** A caption with hashtags on their own line at the end (at most `max`, no repeats). */
export function composeCaption(caption: string, hashtags: readonly string[], max: number): string {
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const raw of hashtags) {
    const tag = normalizeHashtag(raw);
    if (!tag || seen.has(tag.toLowerCase())) continue;
    seen.add(tag.toLowerCase());
    tags.push(tag);
  }
  const room = Math.max(0, max - countHashtags(caption));
  const kept = tags.slice(0, room);
  const text = caption.trim();
  return kept.length ? `${text}${text ? '\n\n' : ''}${kept.join(' ')}` : text;
}

export type PostProblem =
  | { code: 'empty' }
  | { code: 'needsMedia' }
  | { code: 'format'; format: SocialFormat }
  | { code: 'mediaType' }
  | { code: 'tooManyFiles'; max: number }
  | { code: 'carouselVideo' }
  | { code: 'captionTooLong'; max: number }
  | { code: 'tooManyHashtags'; max: number }
  | { code: 'titleRequired' }
  | { code: 'titleTooLong'; max: number };

export type PostDraft = { platform: string; title: string | null; body: string; media: readonly PostMedia[] };

/** Why this post can't go on its platform as it is (empty when it can). */
export function checkPost(post: PostDraft): PostProblem[] {
  const p = platformInfo(post.platform);
  const problems: PostProblem[] = [];
  const format = postFormat(post.media);
  const body = post.body.trim();

  if (post.media.some((m) => !isPostable(m.kind))) problems.push({ code: 'mediaType' });
  if (format === 'text') {
    if (!p.formats.includes('text')) problems.push({ code: 'needsMedia' });
    else if (!body) problems.push({ code: 'empty' });
  } else if (!p.formats.includes(format)) {
    problems.push({ code: 'format', format });
  }
  if (post.media.length > p.mediaMax) problems.push({ code: 'tooManyFiles', max: p.mediaMax });
  if (format === 'carousel' && !p.carouselVideos && post.media.some((m) => isVideo(m.kind))) {
    problems.push({ code: 'carouselVideo' });
  }
  if (charCount(body) > p.captionMax) problems.push({ code: 'captionTooLong', max: p.captionMax });
  if (countHashtags(body) > p.hashtagsMax) problems.push({ code: 'tooManyHashtags', max: p.hashtagsMax });

  const title = post.title?.trim() ?? '';
  const needsTitle = p.title === 'required' || (p.title === 'photo' && format !== 'video' && format !== 'text');
  if (p.title === 'required' && !title) problems.push({ code: 'titleRequired' });
  if (needsTitle && charCount(title) > p.titleMax) problems.push({ code: 'titleTooLong', max: p.titleMax });
  return problems;
}

/** Whether the platform shows a title field for this post. */
export function usesTitle(platform: string, format: SocialFormat): boolean {
  const p = platformInfo(platform);
  return p.title === 'required' || (p.title === 'photo' && (format === 'photo' || format === 'carousel'));
}

export type PublishProblem = { code: 'videoTooBig'; maxBytes: number };

/** Extra limits when the app publishes the post itself (posting by hand has no such limit). */
export function publishProblems(post: PostDraft): PublishProblem[] {
  if (post.platform === 'tiktok') {
    const video = post.media.find((m) => isVideo(m.kind));
    if (video && video.sizeBytes > SOCIAL_PUBLISH.tiktokMaxUploadBytes) {
      return [{ code: 'videoTooBig', maxBytes: SOCIAL_PUBLISH.tiktokMaxUploadBytes }];
    }
  }
  return [];
}

/** Statuses a post can still be edited in. */
export const EDITABLE_STATUSES: readonly SocialPostStatus[] = ['draft', 'approved', 'scheduled', 'failed'];
export const isEditable = (status: SocialPostStatus) => EDITABLE_STATUSES.includes(status);

/** Title used when a platform needs one and the post has none: the first line of the caption. */
export function titleFromBody(body: string, max: number): string {
  const first = body.split('\n').find((line) => line.trim())?.trim() ?? '';
  const chars = [...first.replace(HASHTAG_PATTERN, '').trim()];
  return chars.length > max ? `${chars.slice(0, max - 1).join('')}…` : chars.join('');
}

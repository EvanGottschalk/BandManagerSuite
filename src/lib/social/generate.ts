import {
  SOCIAL_GENERATE_INSTRUCTIONS,
  SOCIAL_GOAL_GUIDANCE,
  SOCIAL_PLATFORM_GUIDANCE,
  SOCIAL_PROMPT_LABELS as L,
} from '@config/ai_prompts';
import { SOCIAL_LIMITS, SOCIAL_PLATFORM_IDS, type SocialGoalId, type SocialPlatformId } from '@config/social';
import type { MediaKind } from '@/generated/prisma/enums';
import { charCount, composeCaption, isImage, isVideo, platformInfo, titleFromBody } from './posts';

// The batch post generator: the facts the posts are written from, the prompt, the JSON shape
// Claude answers in (structured outputs), and turning the answer into drafts. Pure.

export type SocialMediaOption = { id: string; kind: MediaKind; fileName: string; caption: string | null; tags: string[] };

export type SocialMaterial = {
  bandContext: string; // From buildBandContext
  links: string[]; // "Label url"
  epkUrl: string | null;
  goal: { id: SocialGoalId; label: string };
  tone: string;
  release: { title: string; type: string; date: string | null; tracks: string[]; url: string | null } | null;
  gig: { date: string; name: string; place: string | null; doors: string | null; ticketPrice: string | null } | null;
  notes: string;
  platforms: { id: SocialPlatformId; count: number }[];
  media: SocialMediaOption[];
  recent: { platform: string; date: string; text: string }[];
  music: { months: number; streams: number | null; topTracks: string[] };
  today: string;
};

/** The user message for one batch. */
export function buildSocialPrompt(m: SocialMaterial): string {
  const lines: string[] = [m.bandContext, `${L.today}: ${m.today}`];
  lines.push(`${L.epk}: ${m.epkUrl ?? L.none}`);
  lines.push(`${L.links}: ${m.links.length ? m.links.join(', ') : L.none}`);
  if (m.music.streams) lines.push(L.streams(m.music.streams, m.music.months));
  if (m.music.topTracks.length) lines.push(`${L.topTracks}: ${m.music.topTracks.join(', ')}`);

  lines.push('', `## ${L.goal}`, `${m.goal.label}: ${SOCIAL_GOAL_GUIDANCE[m.goal.id]}`, `${L.tone}: ${m.tone}`);
  if (m.release) {
    const r = m.release;
    lines.push(`${L.release}: ${r.title} (${[r.type, r.date ? L.releaseDate(r.date, m.today) : null].filter(Boolean).join(', ')})`);
    if (r.tracks.length) lines.push(`${L.tracks}: ${r.tracks.join(', ')}`);
    if (r.url) lines.push(`${L.listen}: ${r.url}`);
  }
  if (m.gig) {
    const g = m.gig;
    lines.push(`${L.gig}: ${g.date}, ${[g.name, g.place].filter(Boolean).join(', ')}`);
    if (g.doors) lines.push(`${L.doors}: ${g.doors}`);
    if (g.ticketPrice) lines.push(`${L.tickets}: ${g.ticketPrice}`);
  }
  if (m.notes) lines.push(`${L.notes}: ${m.notes}`);

  lines.push('', `## ${L.platforms}`);
  for (const { id, count } of m.platforms) {
    const p = platformInfo(id);
    lines.push(`- ${id}: ${L.postCount(count)}. ${SOCIAL_PLATFORM_GUIDANCE[id]} ${L.lengths(p.captionTarget, p.captionMax, p.hashtagsMax)}`);
  }

  lines.push('', `## ${L.media}`);
  if (m.media.length) {
    for (const f of m.media) {
      const about = [f.caption, f.tags.length ? f.tags.join(', ') : null].filter(Boolean).join('; ');
      lines.push(`- ${f.id} (${f.kind}) ${f.fileName}${about ? `: ${about}` : ''}`);
    }
  } else {
    lines.push(L.noMedia);
  }

  if (m.recent.length) {
    lines.push('', `## ${L.recent}`, ...m.recent.map((r) => `- [${r.platform}, ${r.date}] ${r.text}`));
  }

  lines.push('', SOCIAL_GENERATE_INSTRUCTIONS);
  return lines.join('\n');
}

/** JSON Schema for the answer (structured outputs: every property required, no extras). */
export const SOCIAL_OUTPUT_SCHEMA = {
  type: 'object',
  properties: {
    posts: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          platform: { type: 'string', enum: [...SOCIAL_PLATFORM_IDS] },
          title: { type: 'string' },
          caption: { type: 'string' },
          hashtags: { type: 'array', items: { type: 'string' } },
          mediaIds: { type: 'array', items: { type: 'string' } },
          mediaNote: { type: 'string' },
        },
        required: ['platform', 'title', 'caption', 'hashtags', 'mediaIds', 'mediaNote'],
        additionalProperties: false,
      },
    },
  },
  required: ['posts'],
  additionalProperties: false,
} as const;

export type GeneratedPost = {
  platform: SocialPlatformId;
  title: string | null;
  body: string;
  mediaIds: string[];
  mediaNote: string | null;
};

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const clip = (value: string, max: number) => {
  const chars = [...value];
  return chars.length > max ? chars.slice(0, max).join('') : value;
};

/** Media the AI picked that exists and suits the platform (YouTube and TikTok video posts take one video). */
function pickMedia(platform: SocialPlatformId, ids: string[], media: readonly SocialMediaOption[]): string[] {
  const p = platformInfo(platform);
  const byId = new Map(media.map((m) => [m.id, m]));
  const chosen = [...new Set(ids)].flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []));
  const videos = chosen.filter((m) => isVideo(m.kind));
  const images = chosen.filter((m) => isImage(m.kind));
  if (platform === 'youtube') return videos.slice(0, 1).map((m) => m.id);
  if (platform === 'tiktok' && videos.length) return videos.slice(0, 1).map((m) => m.id);
  if (!p.carouselVideos && chosen.length > 1) return images.slice(0, p.mediaMax).map((m) => m.id);
  return chosen.slice(0, p.mediaMax).map((m) => m.id);
}

/** Turns Claude's answer into drafts: only the platforms and counts asked for, within each platform's limits. */
export function normalizeGenerated(raw: unknown, material: Pick<SocialMaterial, 'platforms' | 'media'>): GeneratedPost[] {
  const posts = raw && typeof raw === 'object' && Array.isArray((raw as { posts?: unknown }).posts) ? (raw as { posts: unknown[] }).posts : [];
  const wanted = new Map(material.platforms.map((p) => [p.id, p.count]));
  const taken = new Map<string, number>();
  const out: GeneratedPost[] = [];
  for (const item of posts) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const platform = text(r.platform) as SocialPlatformId;
    const limit = wanted.get(platform);
    if (!limit || (taken.get(platform) ?? 0) >= limit) continue;
    const p = platformInfo(platform);
    const body = clip(composeCaption(text(r.caption), strings(r.hashtags), p.hashtagsMax), Math.min(p.captionMax, SOCIAL_LIMITS.bodyMaxLength));
    if (!body) continue;
    let title: string | null = null;
    if (p.title !== 'none') {
      const given = text(r.title);
      title = given ? clip(given, p.titleMax) : p.title === 'required' ? titleFromBody(body, p.titleMax) : null;
    }
    const note = text(r.mediaNote);
    out.push({ platform, title, body, mediaIds: pickMedia(platform, strings(r.mediaIds), material.media), mediaNote: note ? clip(note, SOCIAL_LIMITS.notesMaxLength) : null });
    taken.set(platform, (taken.get(platform) ?? 0) + 1);
  }
  return out;
}

/** Whether a caption is over its platform's limit (shown in review). */
export const overLimit = (platform: string, body: string) => charCount(body) > platformInfo(platform).captionMax;

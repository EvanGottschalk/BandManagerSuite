import { AI_FALLBACK_BETA, AI_FALLBACKS, AI_MODEL, AI_TASKS } from '@config/ai';
import { SOCIAL_POST_SYSTEM_PROMPT } from '@config/ai_prompts';
import { EPK_ROUTE_PREFIX, LINK_PLATFORMS } from '@config/band_profile';
import { AI_ERROR_COPY } from '@config/copy';
import { DEFAULT_CURRENCY, RELEASE_TYPES } from '@config/music';
import { SOCIAL_GENERATOR, SOCIAL_GOALS, SOCIAL_TONES, type SocialGoalId, type SocialPlatformId, type SocialToneId } from '@config/social';
import { SITE_URL } from '@config/site_metadata';
import { gigName } from '@/lib/gigs/gigs';
import { formatMoney } from '@/lib/format';
import { bandVoice } from '@/lib/settings';
import { grandTotal, monthlyTotals, monthsBack, rangeStart, totalsByTrack } from '@/lib/music/stats';
import { SOCIAL_OUTPUT_SCHEMA, buildSocialPrompt, normalizeGenerated, type GeneratedPost, type SocialMaterial } from '@/lib/social/generate';
import { getAnthropic } from '@/server/ai/client';
import { buildBandContext } from '@/server/ai/context';
import type { TokenUsage } from '@/server/ai/usage';
import { prisma } from '@/server/db/client';
import { placeOf } from '@/server/gigs/queries';
import { dayString, loadStatInputs } from '@/server/music/queries';
import { getProfileData } from '@/server/profile/queries';

// The batch post generator: the facts (shared with the get_post_facts chat tool) and one
// structured-output call to Claude that writes every post in the batch.

export type MaterialRequest = {
  goal: SocialGoalId;
  tone: SocialToneId | null;
  releaseId: string | null;
  gigId: string | null;
  platforms: { id: SocialPlatformId; count: number }[];
  notes: string;
};

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max)}…` : text);

export async function loadSocialMaterial(
  bandId: string,
  request: MaterialRequest,
  now: Date = new Date(),
): Promise<{ ok: true; material: SocialMaterial } | { ok: false; error: 'release' | 'gig' }> {
  const months = SOCIAL_GENERATOR.statsMonths;
  const [{ band, profile, links, lineup }, release, gig, media, recent, stats, tracks] = await Promise.all([
    getProfileData(bandId),
    request.releaseId
      ? prisma.release.findFirst({
          where: { id: request.releaseId, bandId },
          include: { tracks: { orderBy: { position: 'asc' }, select: { title: true } } },
        })
      : null,
    request.gigId
      ? prisma.gig.findFirst({ where: { id: request.gigId, bandId }, include: { venue: { select: { name: true, city: true, region: true, country: true } } } })
      : null,
    prisma.mediaAsset.findMany({
      where: { bandId, status: 'ready', kind: { in: ['photo', 'logo', 'video'] } },
      orderBy: { createdAt: 'desc' },
      take: SOCIAL_GENERATOR.mediaListed,
      select: { id: true, kind: true, fileName: true, caption: true, tags: true },
    }),
    prisma.socialPost.findMany({
      where: { bandId },
      orderBy: { createdAt: 'desc' },
      take: SOCIAL_GENERATOR.recentPosts,
      select: { platform: true, body: true, createdAt: true, postedAt: true },
    }),
    loadStatInputs(bandId, { since: rangeStart(months, now) }),
    prisma.track.findMany({ where: { bandId }, select: { id: true, title: true } }),
  ]);
  if (request.releaseId && !release) return { ok: false, error: 'release' };
  if (request.gigId && !gig) return { ok: false, error: 'gig' };

  const cells = monthlyTotals(stats, 'streams', DEFAULT_CURRENCY);
  const range = monthsBack(months, now);
  const titles = new Map(tracks.map((t) => [t.id, t.title]));
  const goal = SOCIAL_GOALS.find((g) => g.id === request.goal)!;

  return {
    ok: true,
    material: {
      bandContext: buildBandContext(
        {
          name: band.name,
          tagline: profile?.tagline ?? null,
          genres: profile?.genres ?? [],
          location: profile?.location ?? null,
          formedYear: profile?.formedYear ?? null,
          influences: profile?.influences ?? null,
          goals: null, // Private goals don't belong in public posts
          bioShort: profile?.bioShort ?? null,
          bioLong: profile?.bioLong ?? null,
          members: lineup.map((m) => ({ name: m.name, role: m.role })),
          voice: bandVoice(band.aiTone, band.aiVoiceNotes),
        },
        { includeBios: true },
      ),
      links: LINK_PLATFORMS.flatMap((p) => (links[p.id] ? [`${p.label} ${links[p.id]}`] : [])),
      epkUrl: profile?.epkPublished ? `${SITE_URL}${EPK_ROUTE_PREFIX}/${band.slug}` : null,
      goal: { id: goal.id, label: goal.label },
      tone: SOCIAL_TONES.find((t) => t.id === request.tone)?.label ?? SOCIAL_TONES[0].label,
      release: release
        ? {
            title: release.title,
            type: RELEASE_TYPES.find((t) => t.id === release.type)?.label ?? release.type,
            date: dayString(release.releaseDate),
            tracks: release.tracks.map((t) => t.title),
            url: release.spotifyUrl,
          }
        : null,
      gig: gig
        ? {
            date: gig.date.toISOString().slice(0, 10),
            name: gigName({ title: gig.title, venueName: gig.venue?.name ?? null }),
            place: placeOf(gig.venue),
            doors: gig.doors,
            ticketPrice: gig.ticketPrice ? formatMoney(Number(gig.ticketPrice), gig.currency) : null,
          }
        : null,
      notes: request.notes,
      platforms: request.platforms,
      media: media.map((m) => ({ id: m.id, kind: m.kind, fileName: m.fileName, caption: m.caption, tags: m.tags })),
      recent: recent.map((r) => ({
        platform: r.platform,
        date: (r.postedAt ?? r.createdAt).toISOString().slice(0, 10),
        text: clip(r.body.replace(/\s+/g, ' '), SOCIAL_GENERATOR.recentPostChars),
      })),
      music: {
        months,
        streams: grandTotal(cells, range) || null,
        topTracks: totalsByTrack(cells, range)
          .filter((t) => t.value > 0)
          .slice(0, SOCIAL_GENERATOR.topTracks)
          .map((t) => titles.get(t.trackId) ?? t.trackId),
      },
      today: now.toISOString().slice(0, 10),
    },
  };
}

export type GenerateResult = { ok: true; posts: GeneratedPost[] } | { ok: false; error: string };

/** Writes the batch with Claude. Throws SDK errors; the caller maps them for the user. */
export async function generateSocialPosts(
  material: SocialMaterial,
  onUsage?: (model: string, usage: TokenUsage) => Promise<void>,
): Promise<GenerateResult> {
  const response = await getAnthropic().beta.messages.create({
    model: AI_MODEL,
    max_tokens: AI_TASKS.social.maxTokens,
    output_config: { effort: AI_TASKS.social.effort, format: { type: 'json_schema', schema: SOCIAL_OUTPUT_SCHEMA } },
    betas: [AI_FALLBACK_BETA],
    fallbacks: AI_FALLBACKS,
    system: SOCIAL_POST_SYSTEM_PROMPT,
    messages: [{ role: 'user', content: buildSocialPrompt(material) }],
  });
  await onUsage?.(response.model, response.usage);

  if (response.stop_reason === 'refusal') return { ok: false, error: AI_ERROR_COPY.refused };
  if (response.stop_reason === 'max_tokens') return { ok: false, error: AI_ERROR_COPY.truncated };
  const text = response.content.flatMap((block) => (block.type === 'text' ? [block.text] : [])).join('');
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: AI_ERROR_COPY.generic };
  }
  const posts = normalizeGenerated(raw, material);
  return posts.length ? { ok: true, posts } : { ok: false, error: AI_ERROR_COPY.generic };
}

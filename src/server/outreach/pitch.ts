import { AI_FALLBACK_BETA, AI_FALLBACKS, AI_MODEL, AI_TASKS } from '@config/ai';
import { OUTREACH_PITCH_SYSTEM_PROMPT } from '@config/ai_prompts';
import { EPK_ROUTE_PREFIX, LINK_PLATFORMS } from '@config/band_profile';
import { CONTACT_TYPES } from '@config/contacts';
import { AI_ERROR_COPY } from '@config/copy';
import { GIG_BILLINGS } from '@config/gigs';
import { DEFAULT_CURRENCY, RELEASE_TYPES } from '@config/music';
import { OUTREACH_PITCH } from '@config/outreach';
import { SITE_URL } from '@config/site_metadata';
import { gigName } from '@/lib/gigs/gigs';
import { parsePitch } from '@/lib/gigs/pitch';
import { grandTotal, monthlyTotals, monthsBack, rangeStart, totalsByTrack } from '@/lib/music/stats';
import { goalInfo } from '@/lib/outreach/outreach';
import { bandVoice } from '@/lib/settings';
import { buildOutreachPrompt, type OutreachMaterial } from '@/lib/outreach/pitch';
import { getAnthropic } from '@/server/ai/client';
import { buildBandContext } from '@/server/ai/context';
import type { TokenUsage } from '@/server/ai/usage';
import { prisma } from '@/server/db/client';
import { placeOf } from '@/server/gigs/queries';
import { dayString, loadStatInputs } from '@/server/music/queries';
import { getProfileData } from '@/server/profile/queries';

// The Direct Promotion pitch writer: the facts for one email to one contact in one campaign
// (shared with the get_outreach_facts chat tool), and writing it with Claude.

export type OutreachMaterialResult =
  | { ok: true; material: OutreachMaterial; contactEmail: string | null; optedOut: boolean }
  | { ok: false; error: 'notFound' };

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max)}…` : text);

export async function loadOutreachMaterial(
  bandId: string,
  threadId: string,
  request: { kind: 'pitch' | 'follow_up'; notes: string },
  now: Date = new Date(),
): Promise<OutreachMaterialResult> {
  const thread = await prisma.outreachThread.findFirst({
    where: { id: threadId, bandId },
    include: {
      contact: true,
      campaign: {
        include: {
          release: { include: { tracks: { orderBy: { position: 'asc' }, select: { title: true } } } },
          gig: { include: { venue: { select: { name: true, city: true, region: true, country: true } } } },
        },
      },
      messages: { where: { status: 'sent' }, orderBy: { createdAt: 'desc' }, take: OUTREACH_PITCH.historyMessages },
    },
  });
  if (!thread) return { ok: false, error: 'notFound' };

  const months = OUTREACH_PITCH.statsMonths;
  const [{ band, profile, links, lineup }, stats, tracks] = await Promise.all([
    getProfileData(bandId),
    loadStatInputs(bandId, { since: rangeStart(months, now) }),
    prisma.track.findMany({ where: { bandId }, select: { id: true, title: true } }),
  ]);
  const cells = monthlyTotals(stats, 'streams', DEFAULT_CURRENCY);
  const range = monthsBack(months, now);
  const titles = new Map(tracks.map((t) => [t.id, t.title]));
  const { campaign, contact } = thread;
  const release = campaign.release;
  const gig = campaign.gig;

  const material: OutreachMaterial = {
    kind: request.kind,
    bandContext: buildBandContext(
      {
        name: band.name,
        tagline: profile?.tagline ?? null,
        genres: profile?.genres ?? [],
        location: profile?.location ?? null,
        formedYear: profile?.formedYear ?? null,
        influences: profile?.influences ?? null,
        goals: null, // The band's private goals don't belong in a pitch
        bioShort: profile?.bioShort ?? null,
        bioLong: profile?.bioLong ?? null,
        members: lineup.map((m) => ({ name: m.name, role: m.role })),
        voice: bandVoice(band.aiTone, band.aiVoiceNotes),
      },
      { includeBios: true },
    ),
    bandEmail: profile?.contactEmail ?? null,
    epkUrl: profile?.epkPublished ? `${SITE_URL}${EPK_ROUTE_PREFIX}/${band.slug}` : null,
    links: LINK_PLATFORMS.flatMap((p) => (links[p.id] ? [`${p.label} ${links[p.id]}`] : [])),
    campaign: { name: campaign.name, goal: goalInfo(campaign.goal).label, brief: campaign.brief },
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
          billing: GIG_BILLINGS.find((b) => b.id === gig.billing)?.label ?? gig.billing,
        }
      : null,
    contact: {
      name: contact.name,
      type: contact.type,
      typeLabel: CONTACT_TYPES.find((t) => t.id === contact.type)?.label ?? contact.type,
      organization: contact.organization,
      location: contact.location,
      genres: contact.genres,
      notes: contact.notes,
    },
    music: {
      months,
      streams: grandTotal(cells, range) || null,
      topTracks: totalsByTrack(cells, range)
        .filter((t) => t.value > 0)
        .slice(0, OUTREACH_PITCH.topTracks)
        .map((t) => titles.get(t.trackId) ?? t.trackId),
    },
    history: thread.messages
      .slice()
      .reverse()
      .map((m) => ({
        kind: m.kind,
        date: m.sentAt ? m.sentAt.toISOString().slice(0, 10) : null,
        subject: m.subject,
        body: clip(m.body, OUTREACH_PITCH.historyCharsEach),
      })),
    notes: request.notes,
  };
  return { ok: true, material, contactEmail: contact.email, optedOut: contact.optedOut };
}

export type OutreachEmailResult = { ok: true; subject: string; body: string } | { ok: false; error: string };

/** Writes the email with Claude. Throws SDK errors; the caller maps them for the user. */
export async function generateOutreachEmail(
  material: OutreachMaterial,
  onUsage?: (model: string, usage: TokenUsage) => Promise<void>,
): Promise<OutreachEmailResult> {
  const response = await getAnthropic().beta.messages.create({
    model: AI_MODEL,
    max_tokens: AI_TASKS.outreach.maxTokens,
    output_config: { effort: AI_TASKS.outreach.effort },
    betas: [AI_FALLBACK_BETA],
    fallbacks: AI_FALLBACKS,
    system: OUTREACH_PITCH_SYSTEM_PROMPT,
    messages: [{ role: 'user', content: buildOutreachPrompt(material) }],
  });
  await onUsage?.(response.model, response.usage);

  if (response.stop_reason === 'refusal') return { ok: false, error: AI_ERROR_COPY.refused };
  if (response.stop_reason === 'max_tokens') return { ok: false, error: AI_ERROR_COPY.truncated };
  const text = response.content
    .flatMap((block) => (block.type === 'text' ? [block.text] : []))
    .join('')
    .trim();
  if (!text) return { ok: false, error: AI_ERROR_COPY.generic };
  const parsed = parsePitch(text);
  if (!parsed.subject || !parsed.body) return { ok: false, error: AI_ERROR_COPY.generic };
  return { ok: true, ...parsed };
}

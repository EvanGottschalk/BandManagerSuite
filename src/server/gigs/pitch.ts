import { AI_FALLBACK_BETA, AI_FALLBACKS, AI_MODEL, AI_TASKS } from '@config/ai';
import { BOOKING_PITCH_SYSTEM_PROMPT } from '@config/ai_prompts';
import { EPK_ROUTE_PREFIX, LINK_PLATFORMS } from '@config/band_profile';
import { CONTACT_TYPES } from '@config/contacts';
import { AI_ERROR_COPY, GIG_COPY } from '@config/copy';
import { BOOKING_PITCH, GIG_BILLINGS } from '@config/gigs';
import { DEFAULT_CURRENCY } from '@config/music';
import { SITE_URL } from '@config/site_metadata';
import { monthStart } from '@/lib/finance/summary';
import { dealInfo, similarDraw, summarizePerformance } from '@/lib/gigs/gigs';
import { buildPitchPrompt, parsePitch, type PitchMaterial } from '@/lib/gigs/pitch';
import { formatMoney } from '@/lib/format';
import { bandVoice } from '@/lib/settings';
import { grandTotal, monthlyTotals, monthsBack, rangeStart, totalsByTrack } from '@/lib/music/stats';
import { getAnthropic } from '@/server/ai/client';
import { buildBandContext } from '@/server/ai/context';
import type { TokenUsage } from '@/server/ai/usage';
import { prisma } from '@/server/db/client';
import { dayString, loadStatInputs } from '@/server/music/queries';
import { getProfileData } from '@/server/profile/queries';
import { getGig, loadPlayedGigs, placeOf } from './queries';

// Booking pitches: gathering the facts (shared with the draft_booking_pitch chat tool) and
// writing the email with Claude (the "Draft a booking pitch" button).

export type PitchTarget = { venueId: string; gigId: string | null; contactId: string | null; notes: string };
export type PitchMaterialResult =
  | { ok: true; material: PitchMaterial; recipientEmail: string | null }
  | { ok: false; error: 'venue' | 'gig' | 'contact' };

/** Everything a pitch to one venue is written from. */
export async function loadPitchMaterial(bandId: string, target: PitchTarget, now: Date = new Date()): Promise<PitchMaterialResult> {
  const venue = await prisma.venue.findFirst({ where: { id: target.venueId, bandId } });
  if (!venue) return { ok: false, error: 'venue' };
  const gig = target.gigId ? await getGig(bandId, target.gigId) : null;
  if (target.gigId && !gig) return { ok: false, error: 'gig' };
  const contact = target.contactId ? await prisma.contact.findFirst({ where: { id: target.contactId, bandId } }) : null;
  if (target.contactId && !contact) return { ok: false, error: 'contact' };

  const months = BOOKING_PITCH.statsMonths;
  const [{ band, profile, links, lineup }, stats, tracks, latest, recentPlayed, allPlayed] = await Promise.all([
    getProfileData(bandId),
    loadStatInputs(bandId, { since: rangeStart(months, now) }),
    prisma.track.findMany({ where: { bandId }, select: { id: true, title: true } }),
    prisma.release.findFirst({
      where: { bandId, releaseDate: { not: null, lte: now } },
      orderBy: { releaseDate: 'desc' },
      select: { title: true, releaseDate: true },
    }),
    loadPlayedGigs(bandId, monthStart(monthsBack(months, now))),
    loadPlayedGigs(bandId, null),
  ]);

  const cells = monthlyTotals(stats, 'streams', DEFAULT_CURRENCY);
  const range = monthsBack(months, now);
  const titles = new Map(tracks.map((t) => [t.id, t.title]));
  const performance = summarizePerformance(recentPlayed, months);
  const draw = similarDraw({ venueId: venue.id, city: venue.city, capacity: gig?.capacity ?? venue.capacity }, allPlayed);

  let deal: string | null = null;
  if (gig) {
    const info = dealInfo(gig.dealType);
    if (gig.dealType === 'guarantee' && gig.fee !== null) deal = GIG_COPY.dealSummary.guarantee(formatMoney(gig.fee, gig.currency));
    else if (info.percent && gig.dealPercent !== null) deal = GIG_COPY.dealSummary.split(info.label, gig.dealPercent);
    else deal = info.label;
  }

  const material: PitchMaterial = {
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
    contactEmail: profile?.contactEmail ?? null,
    epkUrl: profile?.epkPublished ? `${SITE_URL}${EPK_ROUTE_PREFIX}/${band.slug}` : null,
    links: LINK_PLATFORMS.flatMap((p) => (links[p.id] ? [`${p.label} ${links[p.id]}`] : [])),
    venue: { name: venue.name, place: placeOf(venue), capacity: gig?.capacity ?? venue.capacity },
    gig: gig
      ? { date: gig.date, billing: GIG_BILLINGS.find((b) => b.id === gig.billing)?.label ?? gig.billing, deal }
      : null,
    contact: contact
      ? { name: contact.name, organization: contact.organization, role: CONTACT_TYPES.find((t) => t.id === contact.type)?.label ?? contact.type }
      : null,
    music: {
      months,
      streams: grandTotal(cells, range) || null,
      topTracks: totalsByTrack(cells, range)
        .filter((t) => t.value > 0)
        .slice(0, BOOKING_PITCH.topTracks)
        .map((t) => titles.get(t.trackId) ?? t.trackId),
      latestRelease: latest ? { title: latest.title, date: dayString(latest.releaseDate) } : null,
    },
    performance: {
      played: performance.played,
      months,
      avgAttendance: performance.avgAttendance,
      avgSellThrough: performance.avgSellThrough,
    },
    draw: draw.map((d) => ({ date: d.date, venue: d.venueName ?? GIG_COPY.untitled, city: d.city, capacity: d.capacity, ticketsSold: d.ticketsSold! })),
    notes: target.notes,
  };
  return { ok: true, material, recipientEmail: contact?.email ?? null };
}

export type PitchResult = { ok: true; subject: string; body: string } | { ok: false; error: string };

/** Writes the pitch email with Claude. Throws SDK errors; the caller maps them for the user. */
export async function generatePitch(
  material: PitchMaterial,
  onUsage?: (model: string, usage: TokenUsage) => Promise<void>,
): Promise<PitchResult> {
  const response = await getAnthropic().beta.messages.create({
    model: AI_MODEL,
    max_tokens: AI_TASKS.pitch.maxTokens,
    output_config: { effort: AI_TASKS.pitch.effort },
    betas: [AI_FALLBACK_BETA],
    fallbacks: AI_FALLBACKS,
    system: BOOKING_PITCH_SYSTEM_PROMPT,
    messages: [{ role: 'user', content: buildPitchPrompt(material) }],
  });
  await onUsage?.(response.model, response.usage);

  if (response.stop_reason === 'refusal') return { ok: false, error: AI_ERROR_COPY.refused };
  if (response.stop_reason === 'max_tokens') return { ok: false, error: AI_ERROR_COPY.truncated };
  const text = response.content
    .flatMap((block) => (block.type === 'text' ? [block.text] : []))
    .join('')
    .trim();
  if (!text) return { ok: false, error: AI_ERROR_COPY.generic };
  return { ok: true, ...parsePitch(text) };
}

import { AI_CONTEXT_LIMITS } from '@config/ai';
import { BAND_CONTEXT_LABELS as B, CHAT_CONTEXT_LABELS as L } from '@config/ai_prompts';
import { LINK_PLATFORMS } from '@config/band_profile';
import { MEDIA_KINDS } from '@config/media';
import type { MediaKind } from '@/generated/prisma/client';
import { comingSoonSections, linkablePages } from '@/lib/ai/pages';
import type { ProfileLinks } from '@/lib/profile/links';
import type { CompletenessResult } from '@/lib/profile/completeness';
import { prisma } from '@/server/db/client';
import { getProfileData } from '@/server/profile/queries';
import { buildBandContext, type BandContextInput } from '../context';

/** Context slices a persona can ask for. Later phases add catalog, gigs, finances, and outreach. */
export type ContextSlice = 'profile' | 'media' | 'notes' | 'app';

export type ChatContextData = {
  today: string; // YYYY-MM-DD
  band: BandContextInput;
  contactEmail: string | null;
  links: ProfileLinks;
  epkPublished: boolean;
  completeness: CompletenessResult;
  mediaCounts: { kind: MediaKind; count: number; inEpk: number }[];
  notes: { kind: string; text: string; date: string }[];
};

/** The band data block for a chat request. Pure: exported for tests. */
export function renderChatContext(data: ChatContextData, slices: readonly ContextSlice[]): string {
  const sections: string[] = [`${L.today}: ${data.today}`];

  if (slices.includes('profile')) {
    const links = LINK_PLATFORMS.flatMap((p) => (data.links[p.id] ? [`${p.label} ${data.links[p.id]}`] : []));
    const missing = data.completeness.checks.filter((c) => !c.done).map((c) => c.label);
    sections.push(
      [
        buildBandContext(data.band, { includeBios: true }),
        `${B.contactEmail}: ${data.contactEmail ?? B.notProvided}`,
        `${B.links}: ${links.length ? links.join(', ') : B.notProvided}`,
        `${B.epk}: ${data.epkPublished ? B.epkLive : B.epkOff}`,
        `${L.completeness}: ${data.completeness.percent}%${missing.length ? ` (${L.missing}: ${missing.join(', ')})` : ''}`,
      ].join('\n'),
    );
  }

  if (slices.includes('media')) {
    const counts = data.mediaCounts.filter((m) => m.count > 0);
    const body = counts.length
      ? counts.map((m) => `- ${m.kind}: ${m.count} (${m.inEpk} ${L.mediaEpk})`).join('\n')
      : L.mediaEmpty;
    sections.push(`## ${L.media}\n${body}`);
  }

  if (slices.includes('notes')) {
    const body = data.notes.length
      ? data.notes.map((n) => `- [${n.kind}, ${n.date}] ${n.text}`).join('\n')
      : L.notesEmpty;
    sections.push(`## ${L.notes}\n${body}`);
  }

  if (slices.includes('app')) {
    const pages = linkablePages().map((p) => `- ${p.id}: ${p.label}`).join('\n');
    const soon = comingSoonSections().map((s) => `- ${s.label}: ${s.description}`).join('\n');
    sections.push(`## ${L.pages}\n${pages}`, `## ${L.comingSoon}\n${soon}`);
  }

  return sections.join('\n\n');
}

/** Loads everything the chat context needs for a band. */
export async function loadChatContext(bandId: string, now: Date = new Date()): Promise<ChatContextData> {
  const [{ band, profile, links, lineup, completeness }, media, notes] = await Promise.all([
    getProfileData(bandId),
    prisma.mediaAsset.groupBy({ by: ['kind', 'inEpk'], where: { bandId, status: 'ready' }, _count: true }),
    prisma.managerNote.findMany({
      where: { bandId },
      orderBy: { updatedAt: 'desc' },
      take: AI_CONTEXT_LIMITS.notes,
    }),
  ]);

  return {
    today: now.toISOString().slice(0, 10),
    band: {
      name: band.name,
      tagline: profile?.tagline ?? null,
      genres: profile?.genres ?? [],
      location: profile?.location ?? null,
      formedYear: profile?.formedYear ?? null,
      influences: profile?.influences ?? null,
      goals: profile?.goals ?? null,
      bioShort: profile?.bioShort ?? null,
      bioLong: profile?.bioLong ?? null,
      members: lineup.map((m) => ({ name: m.name, role: m.role })),
    },
    contactEmail: profile?.contactEmail ?? null,
    links,
    epkPublished: profile?.epkPublished ?? false,
    completeness,
    mediaCounts: MEDIA_KINDS.map((kind) => {
      const rows = media.filter((m) => m.kind === kind);
      return {
        kind,
        count: rows.reduce((s, r) => s + r._count, 0),
        inEpk: rows.filter((r) => r.inEpk).reduce((s, r) => s + r._count, 0),
      };
    }),
    // Oldest first reads more naturally; we fetched newest first to keep the most recent.
    notes: notes.reverse().map((n) => ({ kind: n.kind, text: n.text, date: n.updatedAt.toISOString().slice(0, 10) })),
  };
}

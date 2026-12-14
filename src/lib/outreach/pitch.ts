import {
  OUTREACH_PROMPT_LABELS as L,
  OUTREACH_TYPE_GUIDANCE,
  OUTREACH_WRITE_INSTRUCTIONS,
} from '@config/ai_prompts';
import type { ContactType } from '@/generated/prisma/enums';

// The AI pitch writer for Direct Promotion: the facts one email is written from, and the prompt.
// Pure, so the page action, the chat tool, and tests share it. Replies are read with
// parsePitch (src/lib/gigs/pitch.ts): "Subject: …" then the body.

export type OutreachHistoryItem = { kind: 'pitch' | 'follow_up' | 'reply'; date: string | null; subject: string; body: string };

export type OutreachMaterial = {
  kind: 'pitch' | 'follow_up';
  bandContext: string; // From buildBandContext (profile, lineup, bios)
  bandEmail: string | null;
  epkUrl: string | null;
  links: string[]; // "Label url"
  campaign: { name: string; goal: string; brief: string | null };
  release: { title: string; type: string; date: string | null; tracks: string[]; url: string | null } | null;
  gig: { date: string; name: string; place: string | null; billing: string } | null;
  contact: {
    name: string;
    type: ContactType;
    typeLabel: string;
    organization: string | null;
    location: string | null;
    genres: string[];
    notes: string | null;
  };
  music: { months: number; streams: number | null; topTracks: string[] };
  history: OutreachHistoryItem[]; // Oldest first
  notes: string;
};

/** The user message for one outreach email. */
export function buildOutreachPrompt(m: OutreachMaterial): string {
  const lines: string[] = [m.bandContext];
  lines.push(`${L.bandEmail}: ${m.bandEmail ?? L.none}`);
  lines.push(`${L.epk}: ${m.epkUrl ?? L.epkMissing}`);
  if (m.links.length) lines.push(`${L.links}: ${m.links.join(', ')}`);

  const c = m.contact;
  lines.push('', `## ${L.recipient}`, `${c.name} (${[c.typeLabel, c.organization].filter(Boolean).join(', ')})`);
  if (c.location) lines.push(`${L.location}: ${c.location}`);
  if (c.genres.length) lines.push(`${L.genres}: ${c.genres.join(', ')}`);
  if (c.notes) lines.push(`${L.contactNotes}: ${c.notes}`);
  lines.push(`${L.approach}: ${OUTREACH_TYPE_GUIDANCE[c.type]}`);

  lines.push('', `## ${L.campaign}`, `${m.campaign.name} (${m.campaign.goal})`);
  if (m.campaign.brief) lines.push(`${L.brief}: ${m.campaign.brief}`);
  if (m.release) {
    const r = m.release;
    lines.push(`${L.release}: ${r.title} (${[r.type, r.date].filter(Boolean).join(', ')})`);
    if (r.tracks.length) lines.push(`${L.tracks}: ${r.tracks.join(', ')}`);
    if (r.url) lines.push(`${L.listen}: ${r.url}`);
  }
  if (m.gig) lines.push(`${L.gig}: ${m.gig.date}, ${[m.gig.name, m.gig.place].filter(Boolean).join(', ')} (${m.gig.billing})`);

  lines.push('', `## ${L.music}`);
  if (m.music.streams) lines.push(L.streams(m.music.streams, m.music.months));
  if (m.music.topTracks.length) lines.push(`${L.topTracks}: ${m.music.topTracks.join(', ')}`);
  if (!m.music.streams && !m.music.topTracks.length) lines.push(L.noMusic);

  if (m.history.length) {
    lines.push('', `## ${L.history}`);
    for (const h of m.history) {
      lines.push(`### ${L.historyKind[h.kind]}${h.date ? ` (${h.date})` : ''}: ${h.subject}`, h.body);
    }
  }
  if (m.notes) lines.push('', `## ${L.notes}`, m.notes);
  lines.push('', OUTREACH_WRITE_INSTRUCTIONS[m.kind]);
  return lines.join('\n');
}

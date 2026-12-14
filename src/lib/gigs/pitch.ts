import { PITCH_PROMPT_LABELS as L, PITCH_INSTRUCTIONS } from '@config/ai_prompts';

// Booking pitches: the facts a pitch is written from, the prompt, and reading the reply.
// Pure, so the page action, the chat tool, and tests share it.

export type PitchMaterial = {
  bandContext: string; // From buildBandContext (profile, lineup, bios)
  contactEmail: string | null;
  epkUrl: string | null;
  links: string[]; // "Label url"
  venue: { name: string; place: string | null; capacity: number | null };
  gig: { date: string; billing: string; deal: string | null } | null;
  contact: { name: string; organization: string | null; role: string } | null;
  music: {
    months: number;
    streams: number | null;
    topTracks: string[];
    latestRelease: { title: string; date: string | null } | null;
  };
  performance: { played: number; months: number; avgAttendance: number | null; avgSellThrough: number | null };
  draw: { date: string; venue: string; city: string | null; capacity: number | null; ticketsSold: number }[];
  notes: string;
};

/** The user message for a pitch request. */
export function buildPitchPrompt(m: PitchMaterial): string {
  const lines: string[] = [m.bandContext];
  lines.push(`${L.contactEmail}: ${m.contactEmail ?? L.none}`);
  lines.push(`${L.epk}: ${m.epkUrl ?? L.epkMissing}`);
  if (m.links.length) lines.push(`${L.links}: ${m.links.join(', ')}`);

  const venue = [m.venue.name, m.venue.place, m.venue.capacity ? L.capacity(m.venue.capacity) : null].filter(Boolean).join(', ');
  lines.push('', `## ${L.target}`, `${L.venue}: ${venue}`);
  if (m.contact) {
    lines.push(`${L.recipient}: ${[m.contact.name, m.contact.role, m.contact.organization].filter(Boolean).join(', ')}`);
  }
  if (m.gig) {
    lines.push(`${L.date}: ${m.gig.date}`, `${L.billing}: ${m.gig.billing}`);
    if (m.gig.deal) lines.push(`${L.deal}: ${m.gig.deal}`);
  } else {
    lines.push(L.noDate);
  }

  lines.push('', `## ${L.music}`);
  if (m.music.streams) lines.push(L.streams(m.music.streams, m.music.months));
  if (m.music.topTracks.length) lines.push(`${L.topTracks}: ${m.music.topTracks.join(', ')}`);
  if (m.music.latestRelease) {
    lines.push(`${L.latestRelease}: ${m.music.latestRelease.title}${m.music.latestRelease.date ? ` (${m.music.latestRelease.date})` : ''}`);
  }
  if (!m.music.streams && !m.music.topTracks.length && !m.music.latestRelease) lines.push(L.noMusic);

  lines.push('', `## ${L.live}`);
  if (m.performance.played > 0) {
    lines.push(L.played(m.performance.played, m.performance.months));
    if (m.performance.avgAttendance !== null) lines.push(L.avgAttendance(m.performance.avgAttendance));
    if (m.performance.avgSellThrough !== null) lines.push(L.avgSellThrough(m.performance.avgSellThrough));
  } else {
    lines.push(L.noShows);
  }
  if (m.draw.length) {
    lines.push(`${L.draw}:`);
    for (const d of m.draw) {
      lines.push(`- ${d.date}: ${d.venue}${d.city ? `, ${d.city}` : ''}: ${L.drawLine(d.ticketsSold, d.capacity)}`);
    }
  }

  if (m.notes) lines.push('', `## ${L.notes}`, m.notes);
  lines.push('', PITCH_INSTRUCTIONS);
  return lines.join('\n');
}

const SUBJECT_LINE = /^\s*\**\s*subject\s*:\s*\**\s*(.+?)\s*\**\s*$/i;

/** Splits the model's reply into a subject line and a body. */
export function parsePitch(text: string): { subject: string; body: string } {
  const lines = text.trim().split('\n');
  const first = lines.findIndex((l) => l.trim() !== '');
  const match = first >= 0 ? SUBJECT_LINE.exec(lines[first]!) : null;
  if (!match) return { subject: '', body: text.trim() };
  return { subject: match[1]!.trim(), body: lines.slice(first + 1).join('\n').trim() };
}

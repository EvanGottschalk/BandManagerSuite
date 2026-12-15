import { AI_CONTEXT_FIELD_MAX_CHARS } from '@config/ai';
import { BAND_CONTEXT_LABELS as L } from '@config/ai_prompts';

export type BandContextInput = {
  name: string;
  tagline: string | null;
  genres: readonly string[];
  location: string | null;
  formedYear: number | null;
  influences: string | null;
  goals: string | null;
  bioShort: string | null;
  bioLong: string | null;
  members: readonly { name: string; role: string | null }[];
  /** The band's writing voice from Settings → AI (src/lib/settings.ts bandVoice), if set. */
  voice?: string | null;
};

const clip = (text: string) => text.slice(0, AI_CONTEXT_FIELD_MAX_CHARS);

function line(label: string, value: string | null | undefined): string {
  const text = value?.trim();
  return `${label}: ${text ? clip(text) : L.notProvided}`;
}

/**
 * The band's profile as plain text for prompts. Phase 2's AI context builder grows from this.
 * Only facts the band entered go in, so the model has nothing to embellish from.
 */
export function buildBandContext(band: BandContextInput, options: { includeBios: boolean }): string {
  const lineup = band.members.map((m) => (m.role ? `${m.name} (${m.role})` : m.name)).join(', ');
  const lines = [
    `## ${L.heading}`,
    line(L.name, band.name),
    line(L.tagline, band.tagline),
    line(L.genres, band.genres.join(', ')),
    line(L.location, band.location),
    line(L.formedYear, band.formedYear ? String(band.formedYear) : null),
    line(L.influences, band.influences),
    line(L.goals, band.goals),
    line(L.members, lineup),
  ];
  if (options.includeBios) {
    lines.push(line(L.shortBio, band.bioShort), line(L.longBio, band.bioLong));
  }
  if (band.voice?.trim()) lines.push(line(L.voice, band.voice));
  return lines.join('\n');
}

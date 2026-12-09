import { GENRE_INPUT_SEPARATOR } from '@config/ui_config';

/** "indie rock, Synth-pop , ,indie rock" -> ["indie rock", "Synth-pop"] (trimmed, de-duplicated case-insensitively). */
export function parseGenres(input: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of input.split(GENRE_INPUT_SEPARATOR)) {
    const genre = raw.trim().replace(/\s+/g, ' ');
    const key = genre.toLowerCase();
    if (genre && !seen.has(key)) {
      seen.add(key);
      result.push(genre);
    }
  }
  return result;
}

import { GENRE_INPUT_SEPARATOR } from '@config/ui_config';

/**
 * Splits a separated list typed by a user: trims items, collapses inner whitespace,
 * drops empties, and de-duplicates case-insensitively (first spelling wins).
 */
export function parseList(input: string, separator: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of input.split(separator)) {
    const item = raw.trim().replace(/\s+/g, ' ');
    const key = item.toLowerCase();
    if (item && !seen.has(key)) {
      seen.add(key);
      result.push(item);
    }
  }
  return result;
}

/** "indie rock, Synth-pop , ,indie rock" -> ["indie rock", "Synth-pop"] */
export function parseGenres(input: string): string[] {
  return parseList(input, GENRE_INPUT_SEPARATOR);
}

/** ["indie rock", "Synth-pop"] -> "indie rock, Synth-pop" (for pre-filling a text input). */
export function joinGenres(genres: readonly string[]): string {
  return genres.join(`${GENRE_INPUT_SEPARATOR} `);
}

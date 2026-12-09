import {
  COMPLETENESS_CHECKS,
  COMPLETENESS_MIN_LINKS,
  type CompletenessCheckId,
} from '@config/band_profile';
import type { ProfileLinks } from './links';

export type CompletenessInput = {
  tagline: string | null;
  bioShort: string | null;
  bioLong: string | null;
  genres: readonly string[];
  location: string | null;
  influences: string | null;
  goals: string | null;
  contactEmail: string | null;
  links: ProfileLinks;
  memberCount: number;
  photoCount: number;
  logoCount: number;
};

export type CompletenessResult = {
  percent: number; // 0–100, rounded
  checks: { id: CompletenessCheckId; label: string; done: boolean }[];
};

const filled = (value: string | null) => Boolean(value && value.trim());

function isDone(id: CompletenessCheckId, input: CompletenessInput): boolean {
  switch (id) {
    case 'bioShort':
    case 'bioLong':
    case 'tagline':
    case 'location':
    case 'influences':
    case 'goals':
    case 'contactEmail':
      return filled(input[id]);
    case 'genres':
      return input.genres.length > 0;
    case 'links':
      return Object.keys(input.links).length >= COMPLETENESS_MIN_LINKS;
    case 'members':
      return input.memberCount > 0;
    case 'photo':
      return input.photoCount > 0;
    case 'logo':
      return input.logoCount > 0;
  }
}

/** Scores the band profile using the weighted checks in config/band_profile.ts. */
export function computeCompleteness(input: CompletenessInput): CompletenessResult {
  let total = 0;
  let earned = 0;
  const checks = COMPLETENESS_CHECKS.map((check) => {
    const done = isDone(check.id, input);
    total += check.weight;
    if (done) earned += check.weight;
    return { id: check.id, label: check.label, done };
  });
  return { percent: total ? Math.round((earned / total) * 100) : 0, checks };
}

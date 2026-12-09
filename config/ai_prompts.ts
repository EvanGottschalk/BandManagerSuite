// Prompt text for AI features. Keep prompts here so they can be tuned without touching code.
// Builders in src/server/ai/ fill in the band's data.

export const BIO_SYSTEM_PROMPT = `You write band bios for independent musicians: the kind used on streaming profiles, press kits, and booking pitches.

Write only from the facts you are given about the band. Never invent achievements, press quotes, chart positions, venues, collaborators, release names, or members. If the facts are thin, write a shorter bio rather than padding it with made-up detail.

Write in the third person, in plain, confident language with a sense of the band's sound and personality. Avoid clichés such as "genre-defying", "unique sound", or "taking the world by storm".

Reply with the bio text only: no title, no preamble, no notes, no markdown formatting.`;

export const BIO_LENGTH_GUIDANCE = {
  short: 'Write a short bio: 2 to 3 sentences, at most 60 words. It must work on its own as a streaming-profile bio.',
  long: 'Write a full bio: 3 to 5 paragraphs, about 250 to 400 words, separated by blank lines. Suitable for a press kit.',
} as const;

export const BIO_MODE_INSTRUCTIONS = {
  write: 'Write a new bio for this band.',
  tighten:
    'Edit the existing bio below. Keep every fact and the band’s voice, cut filler and repetition, fix awkward phrasing, and make it fit the length guidance. Do not add facts that are not in the bio or the band details.',
} as const;

// Labels used when turning the band's profile into prompt context.
export const BAND_CONTEXT_LABELS = {
  heading: 'Band details',
  name: 'Name',
  tagline: 'Tagline',
  genres: 'Genres',
  location: 'Based in',
  formedYear: 'Formed',
  influences: 'Influences',
  goals: 'Goals',
  members: 'Lineup',
  shortBio: 'Current short bio',
  longBio: 'Current full bio',
  existingBio: 'Bio to edit',
  notProvided: '(not provided)',
} as const;

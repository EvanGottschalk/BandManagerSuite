// Band Profile section: tabs, link platforms, form limits, completeness scoring, and EPK settings.
// Interface text for these screens lives in config/copy.ts (PROFILE_COPY, MEMBERS_COPY, ...).

// The media library page (linked from other sections, e.g. Social → Create).
export const MEDIA_LIBRARY_ROUTE = '/profile/media';

// Sub-pages of the Band Profile section, shown as tabs under the page header.
export const PROFILE_TABS = [
  { id: 'details', label: 'Details', href: '/profile' },
  { id: 'members', label: 'Members', href: '/profile/members' },
  { id: 'media', label: 'Media', href: MEDIA_LIBRARY_ROUTE },
] as const;

export type ProfileTabId = (typeof PROFILE_TABS)[number]['id'];

// Platforms a band can link to. Order here = order in the form and on the EPK.
export const LINK_PLATFORMS = [
  { id: 'website', label: 'Website', placeholder: 'https://yourband.com' },
  { id: 'spotify', label: 'Spotify', placeholder: 'https://open.spotify.com/artist/…' },
  { id: 'appleMusic', label: 'Apple Music', placeholder: 'https://music.apple.com/…' },
  { id: 'bandcamp', label: 'Bandcamp', placeholder: 'https://yourband.bandcamp.com' },
  { id: 'soundcloud', label: 'SoundCloud', placeholder: 'https://soundcloud.com/…' },
  { id: 'youtube', label: 'YouTube', placeholder: 'https://youtube.com/@…' },
  { id: 'instagram', label: 'Instagram', placeholder: 'https://instagram.com/…' },
  { id: 'tiktok', label: 'TikTok', placeholder: 'https://tiktok.com/@…' },
  { id: 'facebook', label: 'Facebook', placeholder: 'https://facebook.com/…' },
  { id: 'x', label: 'X', placeholder: 'https://x.com/…' },
] as const;

export type LinkPlatformId = (typeof LINK_PLATFORMS)[number]['id'];

// Only these URL schemes are accepted for profile links.
export const ALLOWED_LINK_PROTOCOLS = ['http:', 'https:'] as const;

// Validation limits for the profile details form (src/server/profile/schema.ts).
export const PROFILE_FORM_LIMITS = {
  taglineMaxLength: 140,
  bioShortMaxLength: 400,
  bioLongMaxLength: 6000,
  influencesMaxLength: 600,
  goalsMaxLength: 1500,
  emailMaxLength: 254,
  urlMaxLength: 500,
  formedYearMin: 1900,
  // Upper bound is the current year, computed at validation time.
} as const;

// Textarea heights (rows) on the details form.
export const PROFILE_TEXTAREA_ROWS = {
  bioShort: 3,
  bioLong: 10,
  influences: 3,
  goals: 4,
  memberBio: 4,
} as const;

// Validation limits for lineup members (src/server/members/schema.ts).
export const MEMBER_FORM_LIMITS = {
  nameMaxLength: 80,
  roleMaxLength: 80,
  bioMaxLength: 1200,
  maxMembers: 30,
} as const;

// Profile completeness meter. Each check adds its weight when satisfied; the meter
// shows the sum as a percentage of the total. Logic: src/lib/profile/completeness.ts.
export const COMPLETENESS_CHECKS = [
  { id: 'bioShort', label: 'Short bio', weight: 15 },
  { id: 'bioLong', label: 'Full bio', weight: 15 },
  { id: 'genres', label: 'Genres', weight: 10 },
  { id: 'location', label: 'Location', weight: 5 },
  { id: 'tagline', label: 'Tagline', weight: 5 },
  { id: 'influences', label: 'Influences', weight: 5 },
  { id: 'goals', label: 'Goals', weight: 10 },
  { id: 'contactEmail', label: 'Contact email', weight: 5 },
  { id: 'links', label: 'At least 2 links', weight: 10 },
  { id: 'members', label: 'Lineup', weight: 10 },
  { id: 'photo', label: 'A band photo', weight: 5 },
  { id: 'logo', label: 'A logo', weight: 5 },
] as const;

export type CompletenessCheckId = (typeof COMPLETENESS_CHECKS)[number]['id'];

// How many links count as "linked up" for the completeness check.
export const COMPLETENESS_MIN_LINKS = 2;

// Meter color thresholds (percent): below `low` = danger, below `good` = purple, else green.
export const COMPLETENESS_THRESHOLDS = { low: 40, good: 80 } as const;

// Public electronic press kit.
export const EPK_ROUTE_PREFIX = '/epk'; // Page at /epk/<band slug>
export const EPK_MAX_PHOTOS = 6; // Photos shown in the EPK gallery

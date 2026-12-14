// Contacts: the people a band works with. Shared by Gigs (booking contacts, Phase 5) and
// Direct Promotion (press, radio, playlists, Phase 6). Interface text: config/copy.ts (CONTACT_COPY).
import type { ContactType } from '@/generated/prisma/enums';

// Every contact type, in display order. Ids match the ContactType enum in prisma/schema.prisma.
export const CONTACT_TYPES: readonly { id: ContactType; label: string }[] = [
  { id: 'booker', label: 'Booker' },
  { id: 'promoter', label: 'Promoter' },
  { id: 'venue', label: 'Venue staff' },
  { id: 'press', label: 'Press' },
  { id: 'reviewer', label: 'Reviewer' },
  { id: 'radio', label: 'Radio' },
  { id: 'playlist', label: 'Playlist curator' },
  { id: 'blog', label: 'Blog' },
  { id: 'label', label: 'Label' },
  { id: 'other', label: 'Other' },
];

// The types offered for booking contacts on a venue page.
export const BOOKING_CONTACT_TYPES: readonly ContactType[] = ['booker', 'promoter', 'venue'];

// Link schemes for "Email" / "Call" buttons and "Open in your email app".
export const MAILTO_PREFIX = 'mailto:';
export const TEL_PREFIX = 'tel:';

export const CONTACT_LIMITS = {
  nameMaxLength: 120,
  organizationMaxLength: 120,
  emailMaxLength: 254,
  phoneMaxLength: 40,
  websiteMaxLength: 300,
  notesMaxLength: 2000,
  maxContacts: 5000, // Per band
} as const;

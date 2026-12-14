// Direct Promotion (Phase 6): routes, campaign goals, pipeline stages, sending rules, follow-ups,
// contact import, and the AI pitch writer. Interface text: config/copy.ts (OUTREACH_COPY and
// friends). Contact types: config/contacts.ts.
import type { CampaignGoal, OutreachMessageKind, OutreachStage } from '@/generated/prisma/enums';

export const DIRECT_ROUTE_PREFIX = '/promotion/direct';
export const CAMPAIGN_ROUTE_PREFIX = `${DIRECT_ROUTE_PREFIX}/campaigns`;
export const DIRECT_CONTACTS_ROUTE = `${DIRECT_ROUTE_PREFIX}/contacts`;
export const CONTACT_IMPORT_ROUTE = `${DIRECT_CONTACTS_ROUTE}/import`;

// Section tabs. Campaign pages sit under Campaigns; contact pages and Import under Contacts.
export const DIRECT_TABS = [
  { id: 'campaigns', label: 'Campaigns', href: DIRECT_ROUTE_PREFIX, activeUnder: CAMPAIGN_ROUTE_PREFIX },
  { id: 'contacts', label: 'Contacts', href: DIRECT_CONTACTS_ROUTE, activeUnder: DIRECT_CONTACTS_ROUTE },
  { id: 'follow_ups', label: 'Follow-ups', href: `${DIRECT_ROUTE_PREFIX}/follow-ups` },
] as const;

export const CAMPAIGN_GOALS: readonly { id: CampaignGoal; label: string; hint: string }[] = [
  { id: 'release', label: 'A release', hint: 'Reviews, premieres, playlist adds, and airplay for a song or record.' },
  { id: 'gig', label: 'A gig', hint: 'Listings, previews, and interviews ahead of a show, or booking it.' },
  { id: 'general', label: 'Something else', hint: 'A tour, a video, a feature on the band, or a goal of your own.' },
];

// Pipeline stages in board order. `open`: still waiting on them (follow-ups apply).
// `tone` picks the chip style (src/components/outreach/StageChip.tsx).
export const OUTREACH_STAGES: readonly {
  id: OutreachStage;
  label: string;
  hint: string;
  tone: 'muted' | 'outline' | 'accent' | 'positive' | 'negative';
  open: boolean;
}[] = [
  { id: 'to_pitch', label: 'To pitch', hint: 'Not contacted yet. Draft and review a pitch.', tone: 'muted', open: false },
  { id: 'pitched', label: 'Pitched', hint: 'Sent. Waiting to hear back.', tone: 'outline', open: true },
  { id: 'followed_up', label: 'Followed up', hint: 'Sent a follow-up. Still waiting.', tone: 'outline', open: true },
  { id: 'replied', label: 'Replied', hint: 'They wrote back. Keep the conversation going.', tone: 'accent', open: false },
  { id: 'won', label: 'Won', hint: 'A review, add, play, feature, or booking.', tone: 'positive', open: false },
  { id: 'lost', label: 'Lost', hint: 'A pass, or no answer after following up.', tone: 'negative', open: false },
];

export const OUTREACH_MESSAGE_KINDS: readonly { id: OutreachMessageKind; label: string }[] = [
  { id: 'pitch', label: 'Pitch' },
  { id: 'follow_up', label: 'Follow-up' },
  { id: 'reply', label: 'Their reply' },
];

// Follow-up reminders: set when an email goes out, cleared when they reply (or win / lose).
export const FOLLOW_UP_RULES = {
  daysAfterPitch: 7,
  daysAfterFollowUp: 10,
  maxFollowUps: 2, // After this many, no new reminder is set
  dueSoonDays: 3, // "Due soon" on the Follow-ups tab
} as const;

// Sending through the app (Resend). The "from" address must be on a domain verified in Resend
// (OUTREACH_FROM_EMAIL in .env); replies go to the band's contact email (Band Profile).
export const OUTREACH_EMAIL = {
  apiUrl: 'https://api.resend.com/emails',
  fromNameFallback: 'BandManagerSuite',
  bccBand: true, // The band gets a copy of every email sent, so it's in their own inbox too
  timeoutMs: 15_000,
} as const;

export const OUTREACH_LIMITS = {
  campaignNameMaxLength: 120,
  briefMaxLength: 2000,
  maxCampaigns: 500, // Per band
  maxThreadsPerCampaign: 500,
  subjectMaxLength: 200,
  bodyMaxLength: 10_000,
  threadNotesMaxLength: 2000,
  sendsPerDay: 50, // Emails the app sends for one band per UTC day
  addToCampaignMax: 200, // Contacts added in one go
  scheduleMaxDaysAhead: 60,
  scheduleDefaultMinutes: 60, // The schedule picker starts this far from now
  searchMaxLength: 100, // Contact search text (longer is cut)
  genresMax: 12,
  tagsMax: 12,
  tagMaxLength: 40,
  locationMaxLength: 120,
} as const;

// URL params on the Campaigns, Contacts, and Follow-ups pages.
export const CAMPAIGNS_PARAMS = { archived: 'archived', new: 'new' } as const;
// `new` opens the add-contact dialog.
export const CONTACTS_PARAMS = { query: 'q', type: 'type', genre: 'genre', location: 'where', tag: 'tag', page: 'page', new: 'new' } as const;
export const CAMPAIGN_PARAMS = { view: 'view', thread: 'thread' } as const; // thread: opens that conversation
export const CAMPAIGN_VIEWS = ['board', 'review'] as const;
// The `new` param pre-fills the new-campaign dialog: "release:<id>" or "gig:<id>".
export const NEW_CAMPAIGN_SEPARATOR = ':';

export const CONTACTS_PAGE_SIZE = 50;
export const ADD_CONTACTS_SEARCH_LIMIT = 50; // Results shown in the "Add contacts" dialog
export const CONTACT_SEARCH_DEBOUNCE_MS = 250;
// The campaign form's gig menu: upcoming gigs and those from the last N days.
export const CAMPAIGN_GIG_OPTION_DAYS = 30;
export const LIST_SEPARATOR = ','; // Genres and tags typed as "indie, shoegaze"

// Contact CSV import: one row per contact. Columns are matched by header (aliases below,
// compared lowercased with spaces/punctuation removed); the user can change the mapping.
export const CONTACT_IMPORT_FIELDS: readonly { id: ContactImportField; label: string; aliases: readonly string[] }[] = [
  { id: 'name', label: 'Name', aliases: ['name', 'fullname', 'contact', 'contactname', 'person'] },
  { id: 'email', label: 'Email', aliases: ['email', 'emailaddress', 'mail', 'e-mail'] },
  { id: 'type', label: 'Type', aliases: ['type', 'category', 'role', 'kind'] },
  { id: 'organization', label: 'Outlet / organization', aliases: ['organization', 'organisation', 'outlet', 'publication', 'company', 'station', 'playlist', 'blog', 'org'] },
  { id: 'location', label: 'Location', aliases: ['location', 'region', 'city', 'country', 'area', 'market'] },
  { id: 'genres', label: 'Genres', aliases: ['genres', 'genre', 'styles', 'covers'] },
  { id: 'tags', label: 'Tags', aliases: ['tags', 'tag', 'labels', 'lists'] },
  { id: 'website', label: 'Website', aliases: ['website', 'url', 'site', 'link', 'web'] },
  { id: 'phone', label: 'Phone', aliases: ['phone', 'phonenumber', 'tel', 'mobile'] },
  { id: 'notes', label: 'Notes', aliases: ['notes', 'note', 'comments', 'description', 'about'] },
];
export type ContactImportField =
  | 'name'
  | 'email'
  | 'type'
  | 'organization'
  | 'location'
  | 'genres'
  | 'tags'
  | 'website'
  | 'phone'
  | 'notes';

// Words in a "Type" column that map to each contact type (lowercased; first match wins).
export const CONTACT_TYPE_ALIASES: Readonly<Record<string, readonly string[]>> = {
  press: ['press', 'journalist', 'writer', 'editor', 'magazine', 'publicist', 'pr'],
  reviewer: ['reviewer', 'critic', 'review'],
  radio: ['radio', 'dj', 'station', 'host', 'podcast'],
  playlist: ['playlist', 'curator', 'playlister'],
  blog: ['blog', 'blogger', 'zine', 'webzine'],
  booker: ['booker', 'booking', 'talent buyer', 'buyer'],
  promoter: ['promoter', 'promotions'],
  venue: ['venue'],
  label: ['label', 'a&r', 'record label'],
};

export const CONTACT_IMPORT_FILE = {
  accept: '.csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain',
  contentType: 'text/csv;charset=utf-8', // The template download
} as const;

export const CONTACT_IMPORT_LIMITS = {
  maxFileBytes: 2 * 1024 * 1024,
  maxRows: 2000,
  previewRows: 8,
} as const;

// The AI pitch writer (one email per contact; also follow-ups).
export const OUTREACH_PITCH = {
  notesMaxLength: 1000,
  statsMonths: 12,
  topTracks: 3,
  historyMessages: 6, // Earlier messages in the thread given to the writer
  historyCharsEach: 1500,
  batchMax: 25, // Drafts generated in one batch
  bodyRows: 14,
} as const;

// The conversation dialog.
export const THREAD_UI = {
  notesRows: 3,
  replyRows: 6,
  collapseAfterChars: 500, // Longer messages show "Show all"
} as const;

// The Follow-ups tab and the chat context.
export const FOLLOW_UPS_LIST_LIMIT = 200;
export const OUTREACH_CONTEXT_LIMITS = {
  campaigns: 6,
  dueFollowUps: 5,
  sentDays: 30,
} as const;

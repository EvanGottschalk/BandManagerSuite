// Gigs: tabs, statuses, billing and deal types, form limits, list/calendar/pipeline settings,
// and the booking-pitch writer. Interface text lives in config/copy.ts (GIGS_COPY, GIG_COPY, ...).
import type { GigBilling, GigDealType, GigStatus } from '@/generated/prisma/enums';

// Gig pages live at /gigs/<id>; venue pages at /gigs/venues/<id>.
export const GIG_ROUTE_PREFIX = '/gigs';
export const VENUE_ROUTE_PREFIX = '/gigs/venues';

// Sub-pages of Gigs, shown as tabs under the page header.
export const GIGS_TABS = [
  { id: 'shows', label: 'Shows', href: '/gigs' },
  { id: 'calendar', label: 'Calendar', href: '/gigs/calendar' },
  { id: 'pipeline', label: 'Pipeline', href: '/gigs/pipeline' },
  { id: 'venues', label: 'Venues', href: VENUE_ROUTE_PREFIX, activeUnder: VENUE_ROUTE_PREFIX },
] as const;

export type GigsTabId = (typeof GIGS_TABS)[number]['id'];

// Statuses in pipeline order. `tone` picks the chip style (src/components/gigs/GigStatusChip.tsx).
// `open`: still being booked or coming up (counts as "in the pipeline").
export const GIG_STATUSES: readonly {
  id: GigStatus;
  label: string;
  hint: string;
  tone: 'muted' | 'outline' | 'accent' | 'positive' | 'negative';
  open: boolean;
}[] = [
  { id: 'inquiry', label: 'Inquiry', hint: 'You asked, or they asked; nothing agreed yet.', tone: 'muted', open: true },
  { id: 'hold', label: 'Hold', hint: 'The date is penciled in for you.', tone: 'outline', open: true },
  { id: 'confirmed', label: 'Confirmed', hint: 'Agreed and on the calendar.', tone: 'accent', open: true },
  { id: 'played', label: 'Played', hint: 'Done. Add the numbers.', tone: 'positive', open: false },
  { id: 'cancelled', label: 'Cancelled', hint: 'Not happening.', tone: 'negative', open: false },
];

export const GIG_BILLINGS: readonly { id: GigBilling; label: string }[] = [
  { id: 'headline', label: 'Headline' },
  { id: 'support', label: 'Support' },
  { id: 'co_bill', label: 'Co-bill' },
];

// Deal types. `fee` / `percent` say which deal fields the form shows.
export const GIG_DEAL_TYPES: readonly { id: GigDealType; label: string; hint: string; fee: boolean; percent: boolean }[] = [
  { id: 'guarantee', label: 'Guarantee', hint: 'A fixed fee, whatever the turnout.', fee: true, percent: false },
  { id: 'door_split', label: 'Door split', hint: 'Your share of what comes in at the door.', fee: false, percent: true },
  { id: 'ticket_split', label: 'Ticket split', hint: 'Your share of ticket sales (after the venue’s costs).', fee: false, percent: true },
  { id: 'free', label: 'Unpaid', hint: 'No fee: a showcase, benefit, or favor.', fee: false, percent: false },
];

export const GIG_DEFAULTS = {
  status: 'inquiry',
  billing: 'headline',
  dealType: 'guarantee',
} as const satisfies { status: GigStatus; billing: GigBilling; dealType: GigDealType };

// Venue-local times, typed as HH:MM (24-hour; the time input handles display).
export const GIG_TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export const GIG_LIMITS = {
  titleMaxLength: 120,
  notesMaxLength: 2000,
  maxGigs: 3000, // Per band
  setLengthMaxMin: 600,
  capacityMax: 200_000,
  ticketsMax: 200_000,
  ticketPriceMax: 10_000,
  feeMax: 10_000_000,
} as const;

export const VENUE_LIMITS = {
  nameMaxLength: 120,
  cityMaxLength: 80,
  regionMaxLength: 80,
  countryMaxLength: 80,
  addressMaxLength: 200,
  websiteMaxLength: 300,
  notesMaxLength: 2000,
  maxVenues: 1000, // Per band
} as const;

// The gig form's venue picker: this value means "a new venue" (name and city typed inline).
export const NEW_VENUE_OPTION = '__new';

// Shows tab (/gigs?when=past&status=played).
export const SHOWS_PARAMS = { when: 'when', status: 'status' } as const;
export const SHOWS_WHEN = [
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'past', label: 'Past' },
] as const;
export type ShowsWhen = (typeof SHOWS_WHEN)[number]['id'];
export const SHOWS_PAST_LIMIT = 200; // Past shows listed (newest first)
// Past-show tiles cover this many months.
export const SHOWS_STATS_MONTHS = 12;

// Calendar tab (/gigs/calendar?month=2026-12). 0 = weeks start on Sunday, 1 = Monday.
export const CALENDAR_PARAMS = { month: 'month' } as const;
export const CALENDAR_WEEK_STARTS_ON: 0 | 1 = 0;
export const CALENDAR_MAX_EVENTS_PER_DAY = 3; // More collapse into "+N more"

// Pipeline tab: played and cancelled columns show only recent gigs.
export const PIPELINE_DONE_LIMIT = 8;

// Ledger categories pre-picked when adding money from a gig page.
export const GIG_LEDGER_DEFAULTS = { revenue: 'gigs', expense: 'travel' } as const;

// Booking pitches (AI). Past shows included as "draw" evidence, and what counts as a similar room.
export const BOOKING_PITCH = {
  maxPastGigs: 8,
  // Venues within this ratio of the target's capacity count as similar (0.5 = half to double).
  similarCapacityRatio: 0.5,
  notesMaxLength: 1000,
  statsMonths: 12,
  topTracks: 3,
  bodyRows: 12, // Height of the email box in the pitch dialog
} as const;

// "Use my numbers" on Projections reads gigs from the same recent months as the ledger.
// Gigs without tickets sold or a capacity are left out of the sell-through average.
export const GIG_BASELINE = { minPlayedGigs: 1 } as const;

// The gig picker in ledger forms: gigs within this many days either side of today, plus any already linked.
export const LEDGER_GIG_OPTION_DAYS = 400;

import { BOOKING_CONTACT_TYPES } from '@config/contacts';
import { GIG_COPY } from '@config/copy';
import { LEDGER_GIG_OPTION_DAYS, PIPELINE_DONE_LIMIT, SHOWS_PAST_LIMIT } from '@config/gigs';
import type { ContactType, GigBilling, GigDealType, GigStatus, Prisma } from '@/generated/prisma/client';
import { effectiveCapacity, gigName, moneyByGig, type GigMoney, type PlayedGig } from '@/lib/gigs/gigs';
import { formatDay } from '@/lib/format';
import { prisma } from '@/server/db/client';

// Reads for the Gigs pages, the ledger's gig picker, and the AI tools. Every query is scoped to one band.

const day = (date: Date) => date.toISOString().slice(0, 10);
const utcDay = (value: string) => new Date(`${value}T00:00:00Z`);
const num = (value: Prisma.Decimal | null) => (value === null ? null : Number(value));

const gigInclude = {
  venue: { select: { id: true, name: true, city: true, region: true, country: true, capacity: true } },
  bookingContact: { select: { id: true, name: true, organization: true, email: true, phone: true } },
} as const;

type GigRow = Prisma.GigGetPayload<{ include: typeof gigInclude }>;

export type GigView = {
  id: string;
  name: string; // Title, else the venue
  title: string | null;
  date: string; // YYYY-MM-DD
  status: GigStatus;
  billing: GigBilling;
  venueId: string | null;
  venueName: string | null;
  city: string | null;
  place: string | null; // "City, Region, Country"
  gigCapacity: number | null;
  venueCapacity: number | null;
  capacity: number | null; // Effective
  loadIn: string | null;
  doors: string | null;
  setTime: string | null;
  setLengthMin: number | null;
  dealType: GigDealType;
  fee: number | null;
  dealPercent: number | null;
  ticketPrice: number | null;
  currency: string;
  ticketsSold: number | null;
  notes: string | null;
  bookingContact: { id: string; name: string; organization: string | null; email: string | null; phone: string | null } | null;
  money: GigMoney | null; // From linked ledger entries (base currency)
};

export const placeOf = (v: { city: string | null; region: string | null; country: string | null } | null) =>
  v ? [v.city, v.region, v.country].filter(Boolean).join(', ') || null : null;

function toView(g: GigRow, money: Map<string, GigMoney>): GigView {
  return {
    id: g.id,
    name: gigName({ title: g.title, venueName: g.venue?.name ?? null }),
    title: g.title,
    date: day(g.date),
    status: g.status,
    billing: g.billing,
    venueId: g.venueId,
    venueName: g.venue?.name ?? null,
    city: g.venue?.city ?? null,
    place: placeOf(g.venue),
    gigCapacity: g.capacity,
    venueCapacity: g.venue?.capacity ?? null,
    capacity: effectiveCapacity(g.capacity, g.venue?.capacity ?? null),
    loadIn: g.loadIn,
    doors: g.doors,
    setTime: g.setTime,
    setLengthMin: g.setLengthMin,
    dealType: g.dealType,
    fee: num(g.fee),
    dealPercent: g.dealPercent,
    ticketPrice: num(g.ticketPrice),
    currency: g.currency,
    ticketsSold: g.ticketsSold,
    notes: g.notes,
    bookingContact: g.bookingContact,
    money: money.get(g.id) ?? null,
  };
}

/** Income and costs per gig from linked ledger entries. */
async function loadGigMoney(bandId: string, gigIds: string[]): Promise<Map<string, GigMoney>> {
  if (gigIds.length === 0) return new Map();
  const groups = await prisma.transaction.groupBy({
    by: ['gigId', 'kind'],
    where: { bandId, gigId: { in: gigIds } },
    _sum: { baseAmount: true },
    _count: true,
  });
  return moneyByGig(
    groups.flatMap((g) => (g.gigId ? [{ gigId: g.gigId, kind: g.kind, amount: Number(g._sum.baseAmount ?? 0), count: g._count }] : [])),
  );
}

async function withMoney(bandId: string, rows: GigRow[]): Promise<GigView[]> {
  const money = await loadGigMoney(
    bandId,
    rows.map((r) => r.id),
  );
  return rows.map((r) => toView(r, money));
}

export async function countGigs(bandId: string): Promise<number> {
  return prisma.gig.count({ where: { bandId } });
}

/** Upcoming gigs (soonest first) or past gigs (newest first), optionally one status. */
export async function listGigs(
  bandId: string,
  options: { when: 'upcoming' | 'past'; status: GigStatus | null; today: string },
): Promise<GigView[]> {
  const upcoming = options.when === 'upcoming';
  const rows = await prisma.gig.findMany({
    where: {
      bandId,
      date: upcoming ? { gte: utcDay(options.today) } : { lt: utcDay(options.today) },
      ...(options.status ? { status: options.status } : {}),
    },
    orderBy: [{ date: upcoming ? 'asc' : 'desc' }, { setTime: 'asc' }],
    take: upcoming ? undefined : SHOWS_PAST_LIMIT,
    include: gigInclude,
  });
  return withMoney(bandId, rows);
}

/** Past gigs still marked as booked (hold or confirmed): they need "played" or "cancelled". */
export async function countStaleGigs(bandId: string, today: string): Promise<number> {
  return prisma.gig.count({ where: { bandId, date: { lt: utcDay(today) }, status: { in: ['inquiry', 'hold', 'confirmed'] } } });
}

/** Gigs between two days (inclusive), for the calendar. */
export async function listGigsBetween(bandId: string, from: string, to: string): Promise<GigView[]> {
  const rows = await prisma.gig.findMany({
    where: { bandId, date: { gte: utcDay(from), lte: utcDay(to) } },
    orderBy: [{ date: 'asc' }, { setTime: 'asc' }],
    include: gigInclude,
  });
  return rows.map((r) => toView(r, new Map()));
}

/** Pipeline: every open gig (inquiry, hold, confirmed), plus the most recent played and cancelled ones. */
export async function listPipelineGigs(bandId: string): Promise<GigView[]> {
  const [open, played, cancelled] = await Promise.all([
    prisma.gig.findMany({
      where: { bandId, status: { in: ['inquiry', 'hold', 'confirmed'] } },
      orderBy: { date: 'asc' },
      include: gigInclude,
    }),
    prisma.gig.findMany({ where: { bandId, status: 'played' }, orderBy: { date: 'desc' }, take: PIPELINE_DONE_LIMIT, include: gigInclude }),
    prisma.gig.findMany({ where: { bandId, status: 'cancelled' }, orderBy: { date: 'desc' }, take: PIPELINE_DONE_LIMIT, include: gigInclude }),
  ]);
  return [...open, ...played, ...cancelled].map((r) => toView(r, new Map()));
}

export async function getGig(bandId: string, gigId: string): Promise<GigView | null> {
  const row = await prisma.gig.findFirst({ where: { id: gigId, bandId }, include: gigInclude });
  if (!row) return null;
  return (await withMoney(bandId, [row]))[0]!;
}

/** Played gigs since a day (null = all), with their money, for performance summaries. */
export async function loadPlayedGigs(bandId: string, since: string | null): Promise<PlayedGig[]> {
  const rows = await prisma.gig.findMany({
    where: { bandId, status: 'played', ...(since ? { date: { gte: utcDay(since) } } : {}) },
    orderBy: { date: 'desc' },
    include: gigInclude,
  });
  const views = await withMoney(bandId, rows);
  return views.map((g) => ({
    id: g.id,
    date: g.date,
    venueId: g.venueId,
    venueName: g.venueName,
    city: g.city,
    capacity: g.capacity,
    ticketsSold: g.ticketsSold,
    ticketPrice: g.ticketPrice,
    currency: g.currency,
    money: g.money,
  }));
}

// ---------------------------------------------------------------------------
// Venues and contacts
// ---------------------------------------------------------------------------

export type VenueSummary = {
  id: string;
  name: string;
  city: string | null;
  place: string | null;
  capacity: number | null;
  gigCount: number;
  lastPlayed: string | null; // YYYY-MM-DD
  nextGig: string | null;
  contactCount: number;
};

export async function listVenues(bandId: string, today: string): Promise<VenueSummary[]> {
  const [venues, played, next] = await Promise.all([
    prisma.venue.findMany({
      where: { bandId },
      orderBy: { name: 'asc' },
      include: { _count: { select: { gigs: true, contacts: true } } },
    }),
    prisma.gig.groupBy({ by: ['venueId'], where: { bandId, status: 'played' }, _max: { date: true } }),
    prisma.gig.groupBy({
      by: ['venueId'],
      where: { bandId, date: { gte: utcDay(today) }, status: { not: 'cancelled' } },
      _min: { date: true },
    }),
  ]);
  const last = new Map(played.map((p) => [p.venueId, p._max.date]));
  const upcoming = new Map(next.map((p) => [p.venueId, p._min.date]));
  return venues.map((v) => ({
    id: v.id,
    name: v.name,
    city: v.city,
    place: placeOf(v),
    capacity: v.capacity,
    gigCount: v._count.gigs,
    lastPlayed: last.get(v.id) ? day(last.get(v.id)!) : null,
    nextGig: upcoming.get(v.id) ? day(upcoming.get(v.id)!) : null,
    contactCount: v._count.contacts,
  }));
}

export type ContactView = {
  id: string;
  type: ContactType;
  name: string;
  organization: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  notes: string | null;
};

export type VenueDetail = {
  id: string;
  name: string;
  city: string | null;
  region: string | null;
  country: string | null;
  place: string | null;
  capacity: number | null;
  address: string | null;
  website: string | null;
  notes: string | null;
  contacts: ContactView[];
  gigs: GigView[];
};

export async function getVenue(bandId: string, venueId: string): Promise<VenueDetail | null> {
  const venue = await prisma.venue.findFirst({
    where: { id: venueId, bandId },
    include: {
      contacts: { orderBy: { name: 'asc' } },
      gigs: { orderBy: { date: 'desc' }, include: gigInclude },
    },
  });
  if (!venue) return null;
  return {
    id: venue.id,
    name: venue.name,
    city: venue.city,
    region: venue.region,
    country: venue.country,
    place: placeOf(venue),
    capacity: venue.capacity,
    address: venue.address,
    website: venue.website,
    notes: venue.notes,
    contacts: venue.contacts.map((c) => ({
      id: c.id,
      type: c.type,
      name: c.name,
      organization: c.organization,
      email: c.email,
      phone: c.phone,
      website: c.website,
      notes: c.notes,
    })),
    gigs: await withMoney(bandId, venue.gigs),
  };
}

export type VenueOption = { id: string; name: string; city: string | null; capacity: number | null };

export async function listVenueOptions(bandId: string): Promise<VenueOption[]> {
  return prisma.venue.findMany({ where: { bandId }, orderBy: { name: 'asc' }, select: { id: true, name: true, city: true, capacity: true } });
}

export type BookingContactOption = { id: string; name: string; organization: string | null; venueId: string | null };

/** Booking contacts (bookers, promoters, venue staff), for the gig form's picker. */
export async function listBookingContactOptions(bandId: string): Promise<BookingContactOption[]> {
  return prisma.contact.findMany({
    where: { bandId, type: { in: [...BOOKING_CONTACT_TYPES] } },
    orderBy: { name: 'asc' },
    select: { id: true, name: true, organization: true, venueId: true },
  });
}

export type GigOption = { value: string; label: string };

/** Gigs for the ledger's gig picker and filter: recent and upcoming ones (plus `include`). */
export async function listGigOptions(bandId: string, include: string | null = null, now: Date = new Date()): Promise<GigOption[]> {
  const span = LEDGER_GIG_OPTION_DAYS * 24 * 60 * 60 * 1000;
  const rows = await prisma.gig.findMany({
    where: {
      bandId,
      OR: [
        { date: { gte: new Date(now.getTime() - span), lte: new Date(now.getTime() + span) } },
        ...(include ? [{ id: include }] : []),
      ],
    },
    orderBy: { date: 'desc' },
    select: { id: true, title: true, date: true, venue: { select: { name: true } } },
  });
  return rows.map((g) => ({ value: g.id, label: gigOptionLabel(g.title, g.venue?.name ?? null, g.date) }));
}

/** "Mar 14, 2026 · Name" for some gigs, by id. */
export async function gigLabels(bandId: string, ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const rows = await prisma.gig.findMany({
    where: { bandId, id: { in: ids } },
    select: { id: true, title: true, date: true, venue: { select: { name: true } } },
  });
  return new Map(rows.map((g) => [g.id, gigOptionLabel(g.title, g.venue?.name ?? null, g.date)]));
}

export const gigOptionLabel =(title: string | null, venueName: string | null, date: Date) =>
  GIG_COPY.optionLabel(formatDay(date), gigName({ title, venueName }));

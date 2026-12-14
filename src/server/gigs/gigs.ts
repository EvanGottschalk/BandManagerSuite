import { CONTACT_LIMITS } from '@config/contacts';
import { GIG_LIMITS, VENUE_LIMITS } from '@config/gigs';
import { Prisma } from '@/generated/prisma/client';
import { prisma } from '@/server/db/client';
import type { ContactInput, GigInput, VenueInput } from './schema';

// Saving gigs, venues, and contacts. Shared by the Gigs forms and the Band Manager's create_gig tool.

export type SaveGigError = 'notFound' | 'venue' | 'contact' | 'limit' | 'venueLimit';
export type SaveResult<E extends string> = { ok: true; id: string } | { ok: false; error: E };

const decimal = (value: number | null) => (value === null ? null : new Prisma.Decimal(value));

/** Creates a gig (no `id`) or updates one. A `newVenue` in the input is created first. */
export async function saveGig(
  bandId: string,
  userId: string,
  input: GigInput,
  options: { id?: string | null } = {},
): Promise<SaveResult<SaveGigError>> {
  if (input.venueId) {
    const venue = await prisma.venue.findFirst({ where: { id: input.venueId, bandId }, select: { id: true } });
    if (!venue) return { ok: false, error: 'venue' };
  }
  if (input.bookingContactId) {
    const contact = await prisma.contact.findFirst({ where: { id: input.bookingContactId, bandId }, select: { id: true } });
    if (!contact) return { ok: false, error: 'contact' };
  }
  if (!options.id && (await prisma.gig.count({ where: { bandId } })) >= GIG_LIMITS.maxGigs) return { ok: false, error: 'limit' };

  let venueId = input.venueId;
  if (input.newVenue) {
    const created = await createVenue(bandId, { ...emptyVenue, name: input.newVenue.name, city: input.newVenue.city });
    if (!created.ok) return { ok: false, error: 'venueLimit' };
    venueId = created.id;
  }

  const data = {
    title: input.title,
    date: new Date(`${input.date}T00:00:00Z`),
    status: input.status,
    billing: input.billing,
    venueId,
    bookingContactId: input.bookingContactId,
    loadIn: input.loadIn,
    doors: input.doors,
    setTime: input.setTime,
    setLengthMin: input.setLengthMin,
    dealType: input.dealType,
    fee: decimal(input.fee),
    dealPercent: input.dealPercent,
    ticketPrice: decimal(input.ticketPrice),
    currency: input.currency,
    capacity: input.capacity,
    ticketsSold: input.ticketsSold,
    notes: input.notes,
  };

  if (options.id) {
    const { count } = await prisma.gig.updateMany({ where: { id: options.id, bandId }, data });
    return count === 0 ? { ok: false, error: 'notFound' } : { ok: true, id: options.id };
  }
  const created = await prisma.gig.create({ data: { ...data, bandId, createdById: userId } });
  return { ok: true, id: created.id };
}

const emptyVenue: VenueInput = {
  name: '',
  city: null,
  region: null,
  country: null,
  capacity: null,
  address: null,
  website: null,
  notes: null,
};

export async function createVenue(bandId: string, input: VenueInput): Promise<SaveResult<'limit'>> {
  if ((await prisma.venue.count({ where: { bandId } })) >= VENUE_LIMITS.maxVenues) return { ok: false, error: 'limit' };
  const created = await prisma.venue.create({ data: { ...input, bandId } });
  return { ok: true, id: created.id };
}

export async function updateVenue(bandId: string, venueId: string, input: VenueInput): Promise<SaveResult<'notFound'>> {
  const { count } = await prisma.venue.updateMany({ where: { id: venueId, bandId }, data: input });
  return count === 0 ? { ok: false, error: 'notFound' } : { ok: true, id: venueId };
}

/** Finds a venue by name (any case), optionally in a city; creates it when there's none. */
export async function findOrCreateVenue(
  bandId: string,
  name: string,
  city: string | null,
): Promise<SaveResult<'limit'> & { created?: boolean }> {
  const matches = await prisma.venue.findMany({
    where: { bandId, name: { equals: name, mode: 'insensitive' } },
    select: { id: true, city: true },
  });
  const sameCity = city ? matches.find((m) => m.city?.toLowerCase() === city.toLowerCase()) : matches[0];
  if (sameCity) return { ok: true, id: sameCity.id, created: false };
  const created = await createVenue(bandId, { ...emptyVenue, name, city });
  return created.ok ? { ...created, created: true } : created;
}

/** Creates a contact (no `id`) or updates one. A new contact can be linked to a venue. */
export async function saveContact(
  bandId: string,
  input: ContactInput,
  options: { id?: string | null; venueId?: string | null } = {},
): Promise<SaveResult<'notFound' | 'venue' | 'limit'>> {
  if (options.id) {
    const { count } = await prisma.contact.updateMany({ where: { id: options.id, bandId }, data: input });
    return count === 0 ? { ok: false, error: 'notFound' } : { ok: true, id: options.id };
  }
  if (options.venueId) {
    const venue = await prisma.venue.findFirst({ where: { id: options.venueId, bandId }, select: { id: true } });
    if (!venue) return { ok: false, error: 'venue' };
  }
  if ((await prisma.contact.count({ where: { bandId } })) >= CONTACT_LIMITS.maxContacts) return { ok: false, error: 'limit' };
  const created = await prisma.contact.create({ data: { ...input, bandId, venueId: options.venueId ?? null } });
  return { ok: true, id: created.id };
}

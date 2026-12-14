import { z } from 'zod';
import { AI_CHAT_LIMITS, AI_CONTEXT_LIMITS } from '@config/ai';
import { TOOL_DESCRIPTIONS, TOOL_FIELD_DESCRIPTIONS as F, TOOL_RESULT_TEXT } from '@config/ai_prompts';
import { BASE_CURRENCY, CURRENCIES } from '@config/finance';
import {
  BOOKING_PITCH,
  GIG_BILLINGS,
  GIG_DEAL_TYPES,
  GIG_DEFAULTS,
  GIG_LIMITS,
  GIG_ROUTE_PREFIX,
  GIG_STATUSES,
  GIG_TIME_PATTERN,
  VENUE_LIMITS,
} from '@config/gigs';
import type { GigBilling, GigDealType, GigStatus } from '@/generated/prisma/enums';
import { monthStart } from '@/lib/finance/summary';
import { dealInfo, sellThrough, summarizePerformance, todayString } from '@/lib/gigs/gigs';
import { normalizeTitle } from '@/lib/music/importer';
import { monthsBack } from '@/lib/music/stats';
import { roleAtLeast } from '@/server/auth/access';
import { prisma } from '@/server/db/client';
import { findOrCreateVenue, saveGig } from '@/server/gigs/gigs';
import { loadPitchMaterial } from '@/server/gigs/pitch';
import { listGigs, loadPlayedGigs, type GigView } from '@/server/gigs/queries';
import { daySchema } from '@/server/gigs/schema';
import { defineTool } from './types';

// Gigs tools (Phase 5): list gigs, summarize how shows went, add a gig, and gather pitch facts.

const statuses = GIG_STATUSES.map((s) => s.id) as [GigStatus, ...GigStatus[]];
const billings = GIG_BILLINGS.map((b) => b.id) as [GigBilling, ...GigBilling[]];
const dealTypes = GIG_DEAL_TYPES.map((d) => d.id) as [GigDealType, ...GigDealType[]];
const time = z.string().regex(GIG_TIME_PATTERN);

/** A gig as the model reads it. */
function gigFacts(g: GigView) {
  return {
    id: g.id,
    date: g.date,
    name: g.name,
    venue: g.venueName,
    place: g.place,
    status: g.status,
    billing: g.billing,
    doors: g.doors,
    setTime: g.setTime,
    setLengthMin: g.setLengthMin,
    deal: {
      type: g.dealType,
      fee: g.fee,
      bandSharePercent: g.dealPercent,
      ticketPrice: g.ticketPrice,
      currency: g.currency,
    },
    capacity: g.capacity,
    ticketsSold: g.ticketsSold,
    sellThroughPercent: sellThrough(g.ticketsSold, g.capacity),
    money: g.money ? { ...g.money, currency: BASE_CURRENCY } : null,
    bookingContact: g.bookingContact ? { name: g.bookingContact.name, organization: g.bookingContact.organization } : null,
    notes: g.notes,
  };
}

export const getGigsTool = defineTool({
  name: 'get_gigs',
  kind: 'read',
  description: TOOL_DESCRIPTIONS.get_gigs,
  schema: z.object({
    when: z.enum(['upcoming', 'past', 'all']).optional().describe(F.gigsWhen),
    status: z.enum(statuses).optional().describe(F.gigStatus),
    limit: z.number().int().min(1).max(AI_CONTEXT_LIMITS.gigsMax).optional().describe(F.gigsLimit),
  }),
  run: async (ctx, input) => {
    const today = todayString();
    const when = input.when ?? 'upcoming';
    const limit = input.limit ?? AI_CONTEXT_LIMITS.gigsDefault;
    const status = input.status ?? null;
    const lists = await Promise.all(
      (when === 'all' ? (['upcoming', 'past'] as const) : [when]).map((w) => listGigs(ctx.bandId, { when: w, status, today })),
    );
    const gigs = lists.flat().slice(0, limit);
    if (gigs.length === 0) return { status: 'ok', data: { today, note: TOOL_RESULT_TEXT.noGigs } };
    return { status: 'ok', data: { today, count: gigs.length, gigs: gigs.map(gigFacts) } };
  },
});

export const getGigPerformanceTool = defineTool({
  name: 'get_gig_performance',
  kind: 'read',
  description: TOOL_DESCRIPTIONS.get_gig_performance,
  schema: z.object({
    months: z.number().int().min(1).max(AI_CONTEXT_LIMITS.gigMonthsMax).optional().describe(F.months),
  }),
  run: async (ctx, input) => {
    const months = input.months ?? AI_CONTEXT_LIMITS.gigMonthsDefault;
    const range = monthsBack(months);
    const played = await loadPlayedGigs(ctx.bandId, monthStart(range));
    const period = { from: range[0], to: range[range.length - 1] };
    if (played.length === 0) return { status: 'ok', data: { period, note: TOOL_RESULT_TEXT.noPlayedGigs } };
    const summary = summarizePerformance(played, months);
    return {
      status: 'ok',
      data: {
        period,
        moneyCurrency: BASE_CURRENCY,
        ...summary,
        shows: played.map((g) => ({
          date: g.date,
          venue: g.venueName,
          city: g.city,
          capacity: g.capacity,
          ticketsSold: g.ticketsSold,
          net: g.money?.net ?? null,
        })),
      },
    };
  },
});

export const createGigTool = defineTool({
  name: 'create_gig',
  kind: 'write',
  description: TOOL_DESCRIPTIONS.create_gig,
  schema: z.object({
    date: daySchema.describe(F.gigDate),
    venue: z.string().trim().min(1).max(VENUE_LIMITS.nameMaxLength).optional().describe(F.venueName),
    city: z.string().trim().max(VENUE_LIMITS.cityMaxLength).optional().describe(F.venueCity),
    title: z.string().trim().max(GIG_LIMITS.titleMaxLength).optional().describe(F.gigTitle),
    status: z.enum(statuses).optional().describe(F.gigStatusNew),
    billing: z.enum(billings).optional().describe(F.billing),
    doors: time.optional().describe(F.time),
    setTime: time.optional().describe(F.time),
    setLengthMin: z.number().int().min(1).max(GIG_LIMITS.setLengthMaxMin).optional().describe(F.setLengthMin),
    dealType: z.enum(dealTypes).optional().describe(F.dealType),
    fee: z.number().min(0).max(GIG_LIMITS.feeMax).optional().describe(F.fee),
    dealPercent: z.number().int().min(0).max(100).optional().describe(F.dealPercent),
    ticketPrice: z.number().min(0).max(GIG_LIMITS.ticketPriceMax).optional().describe(F.ticketPrice),
    currency: z.enum(CURRENCIES).optional().describe(F.currency),
    capacity: z.number().int().min(0).max(GIG_LIMITS.capacityMax).optional().describe(F.capacity),
    notes: z.string().trim().max(GIG_LIMITS.notesMaxLength).optional().describe(F.gigNotes),
  }),
  run: async (ctx, input) => {
    if (!roleAtLeast(ctx.role, 'member')) return { status: 'error', data: TOOL_RESULT_TEXT.notAllowed };
    let venueId: string | null = null;
    let venueCreated = false;
    if (input.venue) {
      const venue = await findOrCreateVenue(ctx.bandId, input.venue, input.city || null);
      if (!venue.ok) return { status: 'error', data: TOOL_RESULT_TEXT.venueLimit };
      venueId = venue.id;
      venueCreated = venue.created ?? false;
    }
    const dealType = input.dealType ?? GIG_DEFAULTS.dealType;
    const deal = dealInfo(dealType);
    const round = (n: number | undefined) => (n === undefined ? null : Math.round(n * 100) / 100);
    const saved = await saveGig(ctx.bandId, ctx.userId, {
      title: input.title || null,
      date: input.date,
      status: input.status ?? GIG_DEFAULTS.status,
      billing: input.billing ?? GIG_DEFAULTS.billing,
      venueId,
      newVenue: null,
      newVenueName: null,
      newVenueCity: null,
      bookingContactId: null,
      loadIn: null,
      doors: input.doors ?? null,
      setTime: input.setTime ?? null,
      setLengthMin: input.setLengthMin ?? null,
      dealType,
      fee: deal.fee ? round(input.fee) : null,
      dealPercent: deal.percent ? (input.dealPercent ?? null) : null,
      ticketPrice: round(input.ticketPrice),
      currency: input.currency ?? BASE_CURRENCY,
      capacity: input.capacity ?? null,
      ticketsSold: null,
      notes: input.notes || null,
    });
    if (!saved.ok) {
      return { status: 'error', data: saved.error === 'limit' ? TOOL_RESULT_TEXT.gigLimit : TOOL_RESULT_TEXT.failed };
    }
    return { status: 'ok', data: { saved: true, id: saved.id, href: `${GIG_ROUTE_PREFIX}/${saved.id}`, venueCreated } };
  },
});

export const draftBookingPitchTool = defineTool({
  name: 'draft_booking_pitch',
  kind: 'read',
  description: TOOL_DESCRIPTIONS.draft_booking_pitch,
  schema: z.object({
    venue: z.string().trim().min(1).max(VENUE_LIMITS.nameMaxLength).describe(F.venue),
    gigId: z.string().trim().max(AI_CHAT_LIMITS.idMaxChars).optional().describe(F.pitchGig),
    contact: z.string().trim().max(VENUE_LIMITS.nameMaxLength).optional().describe(F.contact),
    notes: z.string().trim().max(BOOKING_PITCH.notesMaxLength).optional().describe(F.pitchNotes),
  }),
  run: async (ctx, input) => {
    const venues = await prisma.venue.findMany({
      where: { bandId: ctx.bandId },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, contacts: { select: { id: true, name: true } } },
    });
    const key = normalizeTitle(input.venue);
    const venue = venues.find((v) => v.id === input.venue) ?? venues.find((v) => normalizeTitle(v.name) === key);
    if (!venue) {
      return {
        status: 'error',
        data: { message: TOOL_RESULT_TEXT.venueNotFound, venues: venues.slice(0, AI_CONTEXT_LIMITS.venuesListed).map((v) => v.name) },
      };
    }
    let contactId: string | null = null;
    if (input.contact) {
      const name = normalizeTitle(input.contact);
      const found = venue.contacts.find((c) => normalizeTitle(c.name) === name);
      if (!found) return { status: 'error', data: { message: TOOL_RESULT_TEXT.contactNotFound, contacts: venue.contacts.map((c) => c.name) } };
      contactId = found.id;
    }
    const loaded = await loadPitchMaterial(ctx.bandId, {
      venueId: venue.id,
      gigId: input.gigId || null,
      contactId,
      notes: input.notes ?? '',
    });
    if (!loaded.ok) return { status: 'error', data: loaded.error === 'gig' ? TOOL_RESULT_TEXT.gigNotFound : TOOL_RESULT_TEXT.failed };
    // The band's profile is already in the chat context, so it's left out here.
    const facts: Partial<typeof loaded.material> = { ...loaded.material };
    delete facts.bandContext;
    return { status: 'ok', data: { instructions: TOOL_RESULT_TEXT.pitchFacts, recipientEmail: loaded.recipientEmail, ...facts } };
  },
});

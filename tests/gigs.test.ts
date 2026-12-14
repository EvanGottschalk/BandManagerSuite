import { describe, expect, it } from 'vitest';
import { CHAT_CONTEXT_LABELS, PITCH_PROMPT_LABELS, TOOL_RESULT_TEXT } from '@config/ai_prompts';
import { VALIDATION_COPY } from '@config/copy';
import { GIG_LIMITS, NEW_VENUE_OPTION } from '@config/gigs';
import { linkablePages } from '@/lib/ai/pages';
import { monthGrid, parseMonth } from '@/lib/calendar';
import {
  estimatePayout,
  gigName,
  isUpcoming,
  moneyByGig,
  sellThrough,
  similarDraw,
  summarizePerformance,
  todayString,
  type PlayedGig,
} from '@/lib/gigs/gigs';
import { buildPitchPrompt, parsePitch, type PitchMaterial } from '@/lib/gigs/pitch';
import { renderGigs, type GigsContext } from '@/server/ai/chat/context';
import { executeTool, getTool, needsConfirmation } from '@/server/ai/tools';
import { contactFormSchema, daySchema, gigFormSchema, venueFormSchema } from '@/server/gigs/schema';

const played = (over: Partial<PlayedGig> = {}): PlayedGig => ({
  id: 'g',
  date: '2026-10-01',
  venueId: 'v1',
  venueName: 'The Room',
  city: 'Austin',
  capacity: 200,
  ticketsSold: 100,
  ticketPrice: 15,
  currency: 'USD',
  money: null,
  ...over,
});

describe('gig basics', () => {
  it('names, dates, and sell-through', () => {
    expect(gigName({ title: 'Album release', venueName: 'The Room' })).toBe('Album release');
    expect(gigName({ title: null, venueName: 'The Room' })).toBe('The Room');
    expect(gigName({ title: null, venueName: null })).toBeTruthy();
    expect(todayString(new Date('2026-12-12T23:30:00Z'))).toBe('2026-12-12');
    expect(isUpcoming('2026-12-12', '2026-12-12')).toBe(true);
    expect(isUpcoming('2026-12-11', '2026-12-12')).toBe(false);
    expect(sellThrough(150, 200)).toBe(75);
    expect(sellThrough(1, 3)).toBe(33.3);
    expect(sellThrough(null, 200)).toBeNull();
    expect(sellThrough(10, 0)).toBeNull();
  });

  it('estimates what each deal pays', () => {
    const base = { fee: null, dealPercent: null, ticketPrice: null, ticketsSold: null, capacity: null };
    expect(estimatePayout({ ...base, dealType: 'free' })).toEqual({ expected: 0, atCapacity: null });
    expect(estimatePayout({ ...base, dealType: 'guarantee', fee: 500 })).toEqual({ expected: 500, atCapacity: null });
    expect(
      estimatePayout({ ...base, dealType: 'door_split', dealPercent: 70, ticketPrice: 12, ticketsSold: 85, capacity: 150 }),
    ).toEqual({ expected: 714, atCapacity: 1260 });
    expect(estimatePayout({ ...base, dealType: 'ticket_split', dealPercent: 80, ticketPrice: 10, capacity: 100 })).toEqual({
      expected: null,
      atCapacity: 800,
    });
    expect(estimatePayout({ ...base, dealType: 'door_split', ticketPrice: 10 })).toEqual({ expected: null, atCapacity: null });
  });

  it('adds up money per gig from ledger rows', () => {
    const m = moneyByGig([
      { gigId: 'a', kind: 'revenue', amount: 400 },
      { gigId: 'a', kind: 'revenue', amount: 120.105, count: 3 },
      { gigId: 'a', kind: 'expense', amount: 90.1 },
      { gigId: 'b', kind: 'expense', amount: 50 },
    ]);
    expect(m.get('a')).toEqual({ income: 520.11, costs: 90.1, net: 430.01, entries: 5 });
    expect(m.get('b')).toEqual({ income: 0, costs: 50, net: -50, entries: 1 });
    expect(m.has('c')).toBe(false);
  });
});

describe('summarizePerformance', () => {
  it('summarizes frequency, turnout, money, and top venues', () => {
    const gigs = [
      played({ id: '1', ticketsSold: 100, money: { income: 600, costs: 200, net: 400, entries: 3 } }),
      played({ id: '2', ticketsSold: 150, ticketPrice: 20, money: { income: 300, costs: 100, net: 200, entries: 2 } }),
      played({ id: '3', venueId: 'v2', venueName: 'Big Hall', capacity: 500, ticketsSold: null, ticketPrice: null }),
    ];
    const s = summarizePerformance(gigs, 6);
    expect(s.played).toBe(3);
    expect(s.perMonth).toBe(0.5);
    expect(s.avgAttendance).toBe(125);
    expect(s.avgCapacity).toBe(300);
    expect(s.avgSellThrough).toBe(62.5);
    expect(s.avgTicketPrice).toBe(17.5);
    expect(s.withMoney).toBe(2);
    expect(s).toMatchObject({ income: 900, costs: 300, net: 600, netPerGig: 300, avgCostPerGig: 150 });
    expect(s.topVenues[0]).toEqual({ venue: 'The Room', city: 'Austin', gigs: 2, avgAttendance: 125 });
    expect(s.topVenues[1]).toMatchObject({ venue: 'Big Hall', avgAttendance: null });
  });

  it('handles no gigs', () => {
    const s = summarizePerformance([], 12);
    expect(s).toMatchObject({ played: 0, perMonth: 0, avgAttendance: null, netPerGig: null, topVenues: [] });
  });
});

describe('similarDraw', () => {
  const gigs = [
    played({ id: 'same-venue', date: '2026-01-01', city: 'Dallas', capacity: 2000 }),
    played({ id: 'same-city', date: '2026-03-01', venueId: 'x', city: ' austin ', capacity: 2000 }),
    played({ id: 'similar-size', date: '2026-02-01', venueId: 'y', city: 'Houston', capacity: 300 }),
    played({ id: 'too-big', date: '2026-04-01', venueId: 'z', city: 'Houston', capacity: 1000 }),
    played({ id: 'no-numbers', date: '2026-05-01', ticketsSold: null }),
  ];

  it('finds shows at the venue, in the city, or in a similar-size room, newest first', () => {
    const ids = similarDraw({ venueId: 'v1', city: 'Austin', capacity: 250 }, gigs).map((g) => g.id);
    expect(ids).toEqual(['same-city', 'similar-size', 'same-venue']);
    expect(similarDraw({ venueId: null, city: null, capacity: null }, gigs)).toEqual([]);
    expect(similarDraw({ venueId: 'v1', city: 'Austin', capacity: 250 }, gigs, 1)).toHaveLength(1);
  });
});

describe('calendar', () => {
  it('parses months and builds full weeks', () => {
    expect(parseMonth('2026-12', '2026-01')).toBe('2026-12');
    expect(parseMonth('2026-13', '2026-01')).toBe('2026-01');
    expect(parseMonth(null, '2026-01')).toBe('2026-01');

    // December 2026 starts on a Tuesday.
    const sunday = monthGrid('2026-12', 0);
    expect(sunday).toHaveLength(5);
    expect(sunday.every((w) => w.length === 7)).toBe(true);
    expect(sunday[0]![0]).toEqual({ date: '2026-11-29', inMonth: false });
    expect(sunday[0]![2]).toEqual({ date: '2026-12-01', inMonth: true });
    expect(sunday[4]![6]).toEqual({ date: '2027-01-02', inMonth: false });
    expect(monthGrid('2026-12', 1)[0]![1]).toEqual({ date: '2026-12-01', inMonth: true });
    expect(monthGrid('2026-02', 0).flat().filter((d) => d.inMonth)).toHaveLength(28);
  });
});

describe('gig forms', () => {
  const valid = {
    title: '',
    date: '2026-12-20',
    status: 'inquiry',
    billing: 'headline',
    venueId: 'v1',
    newVenueName: '',
    newVenueCity: '',
    bookingContactId: '',
    loadIn: '',
    doors: '19:00',
    setTime: '',
    setLengthMin: '45',
    dealType: 'guarantee',
    fee: '1,250.50',
    dealPercent: '70',
    ticketPrice: '',
    currency: 'USD',
    capacity: '1,200',
    ticketsSold: '',
    notes: '',
  };

  it('parses a gig and keeps only the deal fields that apply', () => {
    const g = gigFormSchema.parse(valid);
    expect(g).toMatchObject({ venueId: 'v1', newVenue: null, doors: '19:00', setTime: null, setLengthMin: 45, capacity: 1200 });
    expect(g.fee).toBe(1250.5);
    expect(g.dealPercent).toBeNull(); // A guarantee has no split
    const split = gigFormSchema.parse({ ...valid, dealType: 'door_split' });
    expect(split.fee).toBeNull();
    expect(split.dealPercent).toBe(70);
  });

  it('takes a new venue typed inline', () => {
    const g = gigFormSchema.parse({ ...valid, venueId: NEW_VENUE_OPTION, newVenueName: 'Hole in the Wall', newVenueCity: 'Austin' });
    expect(g.venueId).toBeNull();
    expect(g.newVenue).toEqual({ name: 'Hole in the Wall', city: 'Austin' });
    const missing = gigFormSchema.safeParse({ ...valid, venueId: NEW_VENUE_OPTION });
    expect(missing.success).toBe(false);
    expect(missing.error?.issues[0]).toMatchObject({ path: ['newVenueName'], message: VALIDATION_COPY.venueNameRequired });
    expect(gigFormSchema.parse({ ...valid, venueId: '' }).venueId).toBeNull();
  });

  it('rejects bad days, times, and numbers', () => {
    for (const bad of [
      { date: '2026-02-30' },
      { date: '12/20/2026' },
      { doors: '7pm' },
      { doors: '24:00' },
      { dealPercent: '101' },
      { capacity: String(GIG_LIMITS.capacityMax + 1) },
      { fee: '-5' },
      { status: 'maybe' },
    ]) {
      expect(gigFormSchema.safeParse({ ...valid, ...bad }).success).toBe(false);
    }
    expect(daySchema.safeParse('2028-02-29').success).toBe(true);
  });

  it('validates venues and contacts', () => {
    const venue = { name: 'The Room', city: '', region: '', country: '', capacity: '', address: '', website: '', notes: '' };
    expect(venueFormSchema.parse(venue)).toMatchObject({ name: 'The Room', city: null, capacity: null, website: null });
    expect(venueFormSchema.safeParse({ ...venue, name: ' ' }).success).toBe(false);
    expect(venueFormSchema.safeParse({ ...venue, website: 'javascript:alert(1)' }).success).toBe(false);

    const contact = { type: 'booker', name: 'Sam', organization: '', email: '', phone: '', website: '', notes: '' };
    expect(contactFormSchema.parse(contact)).toMatchObject({ type: 'booker', email: null });
    expect(contactFormSchema.parse({ ...contact, email: 'sam@example.com' }).email).toBe('sam@example.com');
    expect(contactFormSchema.safeParse({ ...contact, email: 'not-an-email' }).success).toBe(false);
    expect(contactFormSchema.safeParse({ ...contact, type: 'friend' }).success).toBe(false);
  });
});

describe('booking pitch', () => {
  const material: PitchMaterial = {
    bandContext: '# The Band',
    contactEmail: 'band@example.com',
    epkUrl: null,
    links: [],
    venue: { name: 'The Room', place: 'Austin, TX', capacity: 250 },
    gig: null,
    contact: { name: 'Sam', organization: 'The Room', role: 'Booker' },
    music: { months: 12, streams: 42000, topTracks: ['Song A'], latestRelease: null },
    performance: { played: 0, months: 12, avgAttendance: null, avgSellThrough: null },
    draw: [],
    notes: 'Mention our new single.',
  };

  it('builds the prompt from the facts', () => {
    const p = buildPitchPrompt(material);
    expect(p).toContain('The Room, Austin, TX');
    expect(p).toContain('Sam, Booker, The Room');
    expect(p).toContain(PITCH_PROMPT_LABELS.epkMissing);
    expect(p).toContain(PITCH_PROMPT_LABELS.noDate);
    expect(p).toContain(PITCH_PROMPT_LABELS.noShows);
    expect(p).toContain('Song A');
    expect(p).toContain('Mention our new single.');

    const withDraw = buildPitchPrompt({
      ...material,
      epkUrl: 'https://example.com/epk/band',
      gig: { date: '2027-01-15', billing: 'Support', deal: null },
      performance: { played: 4, months: 12, avgAttendance: 90, avgSellThrough: 60 },
      draw: [{ date: '2026-09-01', venue: 'Other Room', city: 'Austin', capacity: 200, ticketsSold: 140 }],
    });
    expect(withDraw).toContain('https://example.com/epk/band');
    expect(withDraw).toContain('2027-01-15');
    expect(withDraw).toContain('Other Room, Austin');
    expect(withDraw).not.toContain(PITCH_PROMPT_LABELS.noShows);
  });

  it('splits the reply into subject and body', () => {
    expect(parsePitch('Subject: Hold for Jan 15?\n\nHi Sam,\nWe would love to play.')).toEqual({
      subject: 'Hold for Jan 15?',
      body: 'Hi Sam,\nWe would love to play.',
    });
    expect(parsePitch('\n**Subject:** Booking inquiry\nHi')).toEqual({ subject: 'Booking inquiry', body: 'Hi' });
    expect(parsePitch('Hi Sam, no subject here.')).toEqual({ subject: '', body: 'Hi Sam, no subject here.' });
  });
});

describe('gigs in the Band Manager', () => {
  const ctx: GigsContext = {
    total: 6,
    venues: 3,
    upcomingCount: 2,
    upcoming: [{ id: 'g1', date: '2026-12-20', name: 'The Room', place: 'Austin, TX', status: 'confirmed' }],
    pipeline: [
      { status: 'inquiry', count: 2 },
      { status: 'hold', count: 0 },
      { status: 'confirmed', count: 1 },
    ],
    played: { count: 3, months: 12, avgAttendance: 110, avgSellThrough: 55.5 },
    stale: 1,
  };

  it('renders the gigs summary', () => {
    const s = renderGigs(ctx);
    expect(s).toContain(`## ${CHAT_CONTEXT_LABELS.gigs}`);
    expect(s).toContain(CHAT_CONTEXT_LABELS.upcomingGigs(2));
    expect(s).toContain('- 2026-12-20: The Room (Austin, TX), confirmed [id g1]');
    expect(s).toContain('2 inquiry, 1 confirmed');
    expect(s).not.toContain('0 hold');
    expect(s).toContain(`110 ${CHAT_CONTEXT_LABELS.avgAttendance}`);
    expect(s).toContain(CHAT_CONTEXT_LABELS.staleGigs(1));
    expect(s).toContain(CHAT_CONTEXT_LABELS.venues(3));

    const empty = renderGigs({ ...ctx, total: 0, venues: 0, upcoming: [], upcomingCount: 0 });
    expect(empty).toContain(CHAT_CONTEXT_LABELS.gigsEmpty);
    expect(empty).not.toContain(CHAT_CONTEXT_LABELS.venues(0));
    expect(renderGigs({ ...ctx, upcoming: [], upcomingCount: 0 })).toContain(CHAT_CONTEXT_LABELS.noUpcoming);
  });

  it('registers the gig tools, and only create_gig needs confirming', () => {
    for (const name of ['get_gigs', 'get_gig_performance', 'create_gig', 'draft_booking_pitch']) expect(getTool(name)).toBeDefined();
    expect(needsConfirmation('create_gig')).toBe(true);
    expect(needsConfirmation('get_gigs')).toBe(false);
    expect(needsConfirmation('draft_booking_pitch')).toBe(false);
  });

  it('keeps viewers from adding gigs and rejects bad input', async () => {
    const viewer = { bandId: 'b', userId: 'u', role: 'viewer' as const };
    expect(await executeTool('create_gig', { date: '2026-12-20' }, viewer)).toEqual({
      status: 'error',
      data: TOOL_RESULT_TEXT.notAllowed,
    });
    const member = { ...viewer, role: 'member' as const };
    expect((await executeTool('create_gig', { date: '2026-02-30' }, member)).status).toBe('error');
    expect((await executeTool('create_gig', { date: '2026-12-20', doors: '7pm' }, member)).status).toBe('error');
    expect((await executeTool('get_gigs', { when: 'someday' }, member)).status).toBe('error');
  });

  it('can link to every gigs page', () => {
    const hrefs = linkablePages().map((p) => p.href);
    for (const href of ['/gigs', '/gigs/calendar', '/gigs/pipeline', '/gigs/venues']) expect(hrefs).toContain(href);
  });
});

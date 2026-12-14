import { GIG_COPY } from '@config/copy';
import { BOOKING_PITCH, GIG_DEAL_TYPES, GIG_STATUSES } from '@config/gigs';
import type { GigDealType, GigStatus, TransactionKind } from '@/generated/prisma/enums';
import { round2 } from '@/lib/finance/summary';

// Pure gig helpers: labels, deal math, per-gig money, performance summaries, similar-venue
// draw, and the calendar grid. Shared by pages, AI tools, and tests.

/** Today as YYYY-MM-DD (UTC). Gigs on or after today are upcoming. */
export function todayString(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export const isUpcoming = (date: string, today: string) => date >= today;

export function statusInfo(id: GigStatus) {
  return GIG_STATUSES.find((s) => s.id === id) ?? GIG_STATUSES[0]!;
}

export function dealInfo(id: GigDealType) {
  return GIG_DEAL_TYPES.find((d) => d.id === id) ?? GIG_DEAL_TYPES[0]!;
}

/** What to call a gig: its own title, else the venue, else a fallback. */
export function gigName(g: { title: string | null; venueName: string | null }): string {
  return g.title || g.venueName || GIG_COPY.untitled;
}

/** The gig's own capacity, else the venue's. */
export const effectiveCapacity = (gigCapacity: number | null, venueCapacity: number | null) => gigCapacity ?? venueCapacity;

/** Share of capacity sold, 0–100 (null when either number is missing). */
export function sellThrough(ticketsSold: number | null, capacity: number | null): number | null {
  if (ticketsSold === null || !capacity) return null;
  return Math.round((ticketsSold / capacity) * 1000) / 10;
}

export type DealInput = {
  dealType: GigDealType;
  fee: number | null;
  dealPercent: number | null;
  ticketPrice: number | null;
  ticketsSold: number | null;
  capacity: number | null;
};

/**
 * What the deal pays the band, in the gig's currency: `expected` from tickets sold (or the
 * guarantee), `atCapacity` if the room sells out (splits only). Null when it can't be worked out.
 */
export function estimatePayout(d: DealInput): { expected: number | null; atCapacity: number | null } {
  if (d.dealType === 'free') return { expected: 0, atCapacity: null };
  if (d.dealType === 'guarantee') return { expected: d.fee, atCapacity: null };
  if (d.ticketPrice === null || d.dealPercent === null) return { expected: null, atCapacity: null };
  const share = d.dealPercent / 100;
  return {
    expected: d.ticketsSold === null ? null : round2(d.ticketsSold * d.ticketPrice * share),
    atCapacity: d.capacity ? round2(d.capacity * d.ticketPrice * share) : null,
  };
}

/** One ledger entry linked to a gig, or (with `count`) several of one kind already added up. */
export type GigMoneyRow = { gigId: string; kind: TransactionKind; amount: number; count?: number };
export type GigMoney = { income: number; costs: number; net: number; entries: number };

/** Income, costs, and net per gig from its ledger entries (base currency). */
export function moneyByGig(rows: readonly GigMoneyRow[]): Map<string, GigMoney> {
  const out = new Map<string, GigMoney>();
  for (const r of rows) {
    const m = out.get(r.gigId) ?? { income: 0, costs: 0, net: 0, entries: 0 };
    if (r.kind === 'revenue') m.income += r.amount;
    else m.costs += r.amount;
    m.entries += r.count ?? 1;
    out.set(r.gigId, m);
  }
  for (const m of out.values()) {
    m.income = round2(m.income);
    m.costs = round2(m.costs);
    m.net = round2(m.income - m.costs);
  }
  return out;
}

export type PlayedGig = {
  id: string;
  date: string; // YYYY-MM-DD
  venueId: string | null;
  venueName: string | null;
  city: string | null;
  capacity: number | null; // Effective capacity
  ticketsSold: number | null;
  ticketPrice: number | null;
  currency: string; // Of the ticket price
  money: GigMoney | null;
};

export type GigPerformance = {
  played: number;
  perMonth: number;
  avgAttendance: number | null;
  avgCapacity: number | null;
  avgSellThrough: number | null; // 0–100
  avgTicketPrice: number | null;
  withMoney: number; // Gigs that have ledger entries
  income: number;
  costs: number;
  net: number;
  netPerGig: number | null;
  avgCostPerGig: number | null;
  topVenues: { venue: string; city: string | null; gigs: number; avgAttendance: number | null }[];
};

const average = (values: number[], digits = 0) => {
  if (values.length === 0) return null;
  const f = 10 ** digits;
  return Math.round((values.reduce((s, v) => s + v, 0) / values.length) * f) / f;
};

/** Summary of played gigs over `months` months: frequency, turnout, and money. */
export function summarizePerformance(gigs: readonly PlayedGig[], months: number, topVenues = 5): GigPerformance {
  const attendance = gigs.flatMap((g) => (g.ticketsSold === null ? [] : [g.ticketsSold]));
  const capacities = gigs.flatMap((g) => (g.capacity ? [g.capacity] : []));
  const sell = gigs.flatMap((g) => {
    const s = sellThrough(g.ticketsSold, g.capacity);
    return s === null ? [] : [s];
  });
  const prices = gigs.flatMap((g) => (g.ticketPrice ? [g.ticketPrice] : []));
  const withMoney = gigs.filter((g) => g.money && g.money.entries > 0);
  const income = round2(withMoney.reduce((s, g) => s + g.money!.income, 0));
  const costs = round2(withMoney.reduce((s, g) => s + g.money!.costs, 0));

  const venues = new Map<string, { venue: string; city: string | null; gigs: number; attendance: number[] }>();
  for (const g of gigs) {
    if (!g.venueName) continue;
    const key = g.venueId ?? g.venueName;
    const v = venues.get(key) ?? { venue: g.venueName, city: g.city, gigs: 0, attendance: [] };
    v.gigs += 1;
    if (g.ticketsSold !== null) v.attendance.push(g.ticketsSold);
    venues.set(key, v);
  }

  return {
    played: gigs.length,
    perMonth: months > 0 ? Math.round((gigs.length / months) * 10) / 10 : 0,
    avgAttendance: average(attendance),
    avgCapacity: average(capacities),
    avgSellThrough: average(sell, 1),
    avgTicketPrice: average(prices, 2),
    withMoney: withMoney.length,
    income,
    costs,
    net: round2(income - costs),
    netPerGig: withMoney.length ? round2((income - costs) / withMoney.length) : null,
    avgCostPerGig: withMoney.length ? round2(costs / withMoney.length) : null,
    topVenues: [...venues.values()]
      .sort((a, b) => b.gigs - a.gigs || (average(b.attendance) ?? 0) - (average(a.attendance) ?? 0))
      .slice(0, topVenues)
      .map((v) => ({ venue: v.venue, city: v.city, gigs: v.gigs, avgAttendance: average(v.attendance) })),
  };
}

/**
 * Past shows that say something about the band's draw at a target venue: same city, or a
 * room of similar size. Newest first, at most `limit`.
 */
export function similarDraw(
  target: { venueId: string | null; city: string | null; capacity: number | null },
  gigs: readonly PlayedGig[],
  limit: number = BOOKING_PITCH.maxPastGigs,
): PlayedGig[] {
  const ratio = BOOKING_PITCH.similarCapacityRatio;
  const city = target.city?.trim().toLowerCase() || null;
  const similar = (g: PlayedGig) => {
    if (g.ticketsSold === null) return false;
    if (target.venueId && g.venueId === target.venueId) return true;
    if (city && g.city?.trim().toLowerCase() === city) return true;
    if (target.capacity && g.capacity) {
      return g.capacity >= target.capacity * ratio && g.capacity <= target.capacity / ratio;
    }
    return false;
  };
  return gigs
    .filter(similar)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, limit);
}

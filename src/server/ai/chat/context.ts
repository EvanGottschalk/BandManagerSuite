import { AI_CONTEXT_LIMITS } from '@config/ai';
import { BAND_CONTEXT_LABELS as B, CHAT_CONTEXT_LABELS as L } from '@config/ai_prompts';
import { LINK_PLATFORMS } from '@config/band_profile';
import { SPOTIFY_PLATFORM_ID } from '@config/integrations';
import { MEDIA_KINDS } from '@config/media';
import { DEFAULT_CURRENCY, type StatMetricId } from '@config/music';
import {
  grandTotal,
  monthlyTotals,
  monthsBack,
  otherCurrencies,
  rangeStart,
  totalsByTrack,
} from '@/lib/music/stats';
import { dayString, loadStatInputs } from '@/server/music/queries';
import { BASE_CURRENCY, TRANSACTION_CATEGORIES, TRANSACTION_KINDS } from '@config/finance';
import { monthStart, summarizeMoney } from '@/lib/finance/summary';
import { firstTransactionDate, loadMoneyInputs } from '@/server/finance/queries';
import type { GigStatus, MediaKind } from '@/generated/prisma/client';
import { GIG_STATUSES } from '@config/gigs';
import { gigName, summarizePerformance, todayString } from '@/lib/gigs/gigs';
import { countStaleGigs, loadPlayedGigs, placeOf } from '@/server/gigs/queries';
import { loadOutreachContext, stageSummary, type OutreachContext } from '@/server/outreach/queries';
import { loadSocialContext, type SocialContext } from '@/server/social/queries';
import { comingSoonSections, linkablePages } from '@/lib/ai/pages';
import type { ProfileLinks } from '@/lib/profile/links';
import type { CompletenessResult } from '@/lib/profile/completeness';
import { bandVoice } from '@/lib/settings';
import { prisma } from '@/server/db/client';
import { getProfileData } from '@/server/profile/queries';
import { buildBandContext, type BandContextInput } from '../context';

/** Context slices a persona can ask for. */
export type ContextSlice = 'profile' | 'media' | 'catalog' | 'gigs' | 'finance' | 'outreach' | 'social' | 'notes' | 'app';

export type GigsContext = {
  total: number;
  venues: number;
  upcomingCount: number;
  upcoming: { id: string; date: string; name: string; place: string | null; status: GigStatus }[];
  pipeline: { status: GigStatus; count: number }[]; // Open statuses only
  played: { count: number; months: number; avgAttendance: number | null; avgSellThrough: number | null };
  stale: number;
};

export type FinanceContext = {
  months: number;
  currency: string;
  count: number; // All entries ever
  firstDate: string | null; // YYYY-MM-DD
  totals: { revenue: number; expenses: number; net: number };
  topCosts: { label: string; value: number }[];
  scenarios: string[];
};

export type CatalogContext = {
  releaseCount: number;
  trackCount: number;
  recent: { title: string; type: string; date: string | null }[];
  totals: { streams: number; sales: number; revenue: number; currency: string };
  hasStats: boolean;
  topTracks: { title: string; streams: number }[];
  spotifyLinked: boolean;
  lastImport: string | null; // YYYY-MM-DD
  otherCurrencies: string[];
};

export type ChatContextData = {
  today: string; // YYYY-MM-DD
  band: BandContextInput;
  contactEmail: string | null;
  links: ProfileLinks;
  epkPublished: boolean;
  completeness: CompletenessResult;
  mediaCounts: { kind: MediaKind; count: number; inEpk: number }[];
  notes: { kind: string; text: string; date: string }[];
  catalog?: CatalogContext;
  gigs?: GigsContext;
  finance?: FinanceContext;
  outreach?: OutreachContext;
  social?: SocialContext;
};

/** The social media section of the chat context. Pure: exported for tests. */
export function renderSocial(s: SocialContext): string {
  const quiet = !s.connections.length && !s.followers.length && !s.drafts && !s.scheduled && !s.failed && !s.postedRecently;
  if (quiet) return `## ${L.social}\n${L.socialEmpty}`;
  const lines: string[] = [];
  lines.push(
    s.connections.length
      ? `${L.connected}: ${s.connections.map((c) => `${c.platform} (${c.account}${c.needsReconnect ? `, ${L.reconnect}` : ''})`).join(', ')}`
      : L.noConnections,
  );
  if (s.followers.length) lines.push(`${L.followers}:`, ...s.followers.map((f) => `- ${L.followerLine(f.platform, f.latest, f.change, f.date)}`));
  lines.push(`${L.postsQueue(s.drafts, s.scheduled, s.failed)}; ${L.postedRecently(s.postedRecently, s.recentDays)}`);
  if (s.upcoming.length) lines.push(`${L.upcomingPosts}:`, ...s.upcoming.map((u) => `- ${u.at} ${u.platform} [${u.status}]: ${u.text}`));
  if (s.engagement.length) {
    lines.push(`${L.avgEngagement(s.engagementDays)}: ${s.engagement.map((e) => `${e.platform} ${e.avg} (${e.posts})`).join(', ')}`);
  }
  return `## ${L.social}\n${lines.join('\n')}`;
}

/** The outreach section of the chat context. Pure: exported for tests. */
export function renderOutreach(o: OutreachContext): string {
  if (o.contacts === 0 && o.activeCampaigns === 0) return `## ${L.outreach}\n${L.outreachEmpty}\n${L.emailSending(o.emailOn)}`;
  const lines: string[] = [];
  lines.push(
    o.contacts
      ? `${L.contactsByType}: ${o.byType.map((t) => `${t.count} ${t.type}`).join(', ')}`
      : L.noContacts,
  );
  if (o.activeCampaigns) {
    lines.push(
      `${L.activeCampaigns(o.activeCampaigns)}:`,
      ...o.campaigns.map((c) => `- ${L.campaignLine(c.name, c.goal, stageSummary(c.counts) || '0')} [id ${c.id}]`),
    );
  } else {
    lines.push(L.noCampaigns);
  }
  const queue = [
    o.drafts ? L.draftsWaiting(o.drafts) : null,
    o.scheduled ? L.scheduled(o.scheduled) : null,
    o.failed ? L.failedSends(o.failed) : null,
    L.sentRecently(o.sentRecently, o.sentDays),
  ].filter(Boolean);
  lines.push(queue.join(', '));
  if (o.dueCount) {
    lines.push(`${L.dueFollowUps(o.dueCount)}:`, ...o.due.map((d) => `- ${d.followUpOn}: ${d.contact} (${d.campaign})`));
  }
  lines.push(L.emailSending(o.emailOn));
  return `## ${L.outreach}\n${lines.join('\n')}`;
}

/** The gigs section of the chat context. Pure: exported for tests. */
export function renderGigs(g: GigsContext): string {
  if (g.total === 0) return `## ${L.gigs}\n${L.gigsEmpty}${g.venues ? `\n${L.venues(g.venues)}` : ''}`;
  const lines: string[] = [];
  if (g.upcoming.length) {
    lines.push(
      `${L.upcomingGigs(g.upcomingCount)}:`,
      ...g.upcoming.map((u) => `- ${u.date}: ${u.name}${u.place ? ` (${u.place})` : ''}, ${u.status} [id ${u.id}]`),
    );
  } else {
    lines.push(L.noUpcoming);
  }
  const open = g.pipeline.filter((p) => p.count > 0);
  if (open.length) lines.push(`${L.pipeline}: ${open.map((p) => `${p.count} ${p.status}`).join(', ')}`);
  const played = [L.playedRecently(g.played.count, g.played.months)];
  if (g.played.avgAttendance !== null) played.push(`${g.played.avgAttendance} ${L.avgAttendance}`);
  if (g.played.avgSellThrough !== null) played.push(`${g.played.avgSellThrough}% ${L.avgSellThrough}`);
  lines.push(played.join(', '));
  if (g.stale) lines.push(L.staleGigs(g.stale));
  lines.push(L.venues(g.venues));
  return `## ${L.gigs}\n${lines.join('\n')}`;
}

/** The money section of the chat context. Pure: exported for tests. */
export function renderFinance(f: FinanceContext): string {
  const categories = TRANSACTION_KINDS.map(
    (k) => `- ${k.id}: ${TRANSACTION_CATEGORIES[k.id].map((c) => c.id).join(', ')}`,
  ).join('\n');
  const lines: string[] = [];
  if (f.count === 0) {
    lines.push(L.financeEmpty);
  } else {
    lines.push(
      L.financeEntries(f.count, f.firstDate),
      `${L.financeTotals(f.months)}: ${L.financeLine(f.totals.revenue, f.totals.expenses, f.totals.net, f.currency)}`,
    );
    if (f.topCosts.length) lines.push(`${L.topCosts}:`, ...f.topCosts.map((c) => `- ${c.label}: ${c.value}`));
  }
  if (f.scenarios.length) lines.push(`${L.scenarios}: ${f.scenarios.join(', ')}`);
  lines.push(`${L.categories}:`, categories);
  return `## ${L.finance}\n${lines.join('\n')}`;
}

/** The catalog section of the chat context. Pure: exported for tests. */
export function renderCatalog(c: CatalogContext): string {
  if (c.releaseCount === 0 && c.trackCount === 0) return `## ${L.catalog}\n${L.catalogEmpty}`;
  const lines = [L.catalogCounts(c.releaseCount, c.trackCount)];
  if (c.recent.length) {
    lines.push(`${L.recentReleases}:`, ...c.recent.map((r) => `- ${r.title} (${r.type}, ${r.date ?? L.undated})`));
  }
  if (c.hasStats) {
    const revenue = Math.round(c.totals.revenue * 100) / 100;
    lines.push(`${L.totals12m}: ${L.totalsLine(c.totals.streams, c.totals.sales, revenue, c.totals.currency)}`);
    if (c.otherCurrencies.length) lines.push(`${L.otherCurrencies}: ${c.otherCurrencies.join(', ')}`);
    if (c.topTracks.length) lines.push(`${L.topTracks}:`, ...c.topTracks.map((t) => `- ${t.title}: ${t.streams}`));
  } else {
    lines.push(L.noStats);
  }
  lines.push(c.spotifyLinked ? L.spotifyLinked : L.spotifyNotLinked);
  if (c.lastImport) lines.push(`${L.lastImport}: ${c.lastImport}`);
  return `## ${L.catalog}\n${lines.join('\n')}`;
}

/** The band data block for a chat request. Pure: exported for tests. */
export function renderChatContext(data: ChatContextData, slices: readonly ContextSlice[]): string {
  const sections: string[] = [`${L.today}: ${data.today}`];

  if (slices.includes('profile')) {
    const links = LINK_PLATFORMS.flatMap((p) => (data.links[p.id] ? [`${p.label} ${data.links[p.id]}`] : []));
    const missing = data.completeness.checks.filter((c) => !c.done).map((c) => c.label);
    sections.push(
      [
        buildBandContext(data.band, { includeBios: true }),
        `${B.contactEmail}: ${data.contactEmail ?? B.notProvided}`,
        `${B.links}: ${links.length ? links.join(', ') : B.notProvided}`,
        `${B.epk}: ${data.epkPublished ? B.epkLive : B.epkOff}`,
        `${L.completeness}: ${data.completeness.percent}%${missing.length ? ` (${L.missing}: ${missing.join(', ')})` : ''}`,
      ].join('\n'),
    );
  }

  if (slices.includes('media')) {
    const counts = data.mediaCounts.filter((m) => m.count > 0);
    const body = counts.length
      ? counts.map((m) => `- ${m.kind}: ${m.count} (${m.inEpk} ${L.mediaEpk})`).join('\n')
      : L.mediaEmpty;
    sections.push(`## ${L.media}\n${body}`);
  }

  if (slices.includes('catalog') && data.catalog) sections.push(renderCatalog(data.catalog));
  if (slices.includes('gigs') && data.gigs) sections.push(renderGigs(data.gigs));
  if (slices.includes('finance') && data.finance) sections.push(renderFinance(data.finance));
  if (slices.includes('outreach') && data.outreach) sections.push(renderOutreach(data.outreach));
  if (slices.includes('social') && data.social) sections.push(renderSocial(data.social));

  if (slices.includes('notes')) {
    const body = data.notes.length
      ? data.notes.map((n) => `- [${n.kind}, ${n.date}] ${n.text}`).join('\n')
      : L.notesEmpty;
    sections.push(`## ${L.notes}\n${body}`);
  }

  if (slices.includes('app')) {
    const pages = linkablePages().map((p) => `- ${p.id}: ${p.label}`).join('\n');
    const soon = comingSoonSections().map((s) => `- ${s.label}: ${s.description}`).join('\n');
    sections.push(`## ${L.pages}\n${pages}`, `## ${L.comingSoon}\n${soon}`);
  }

  return sections.join('\n\n');
}

const CONTEXT_MONTHS = 12;

/** Catalog summary for the chat context: counts, recent releases, 12-month totals, top tracks. */
export async function loadCatalogContext(bandId: string, now: Date = new Date()): Promise<CatalogContext> {
  const [releaseCount, tracks, recent, inputs, spotify, lastImport] = await Promise.all([
    prisma.release.count({ where: { bandId } }),
    prisma.track.findMany({ where: { bandId }, select: { id: true, title: true } }),
    prisma.release.findMany({
      where: { bandId },
      orderBy: [{ releaseDate: { sort: 'desc', nulls: 'first' } }, { createdAt: 'desc' }],
      take: AI_CONTEXT_LIMITS.recentReleases,
      select: { title: true, type: true, releaseDate: true },
    }),
    loadStatInputs(bandId, { since: rangeStart(CONTEXT_MONTHS, now) }),
    prisma.platformConnection.findUnique({
      where: { bandId_platform: { bandId, platform: SPOTIFY_PLATFORM_ID } },
      select: { id: true },
    }),
    prisma.statImport.findFirst({ where: { bandId }, orderBy: { createdAt: 'desc' }, select: { createdAt: true } }),
  ]);

  const months = monthsBack(CONTEXT_MONTHS, now);
  const total = (metric: StatMetricId) => grandTotal(monthlyTotals(inputs, metric, DEFAULT_CURRENCY), months);
  const titles = new Map(tracks.map((t) => [t.id, t.title]));
  const top = totalsByTrack(monthlyTotals(inputs, 'streams', DEFAULT_CURRENCY), months)
    .filter((t) => t.value > 0)
    .slice(0, AI_CONTEXT_LIMITS.topTracks);

  return {
    releaseCount,
    trackCount: tracks.length,
    recent: recent.map((r) => ({ title: r.title, type: r.type, date: dayString(r.releaseDate) })),
    totals: { streams: total('streams'), sales: total('sales'), revenue: total('revenue'), currency: DEFAULT_CURRENCY },
    hasStats: inputs.length > 0,
    topTracks: top.map((t) => ({ title: titles.get(t.trackId) ?? t.trackId, streams: t.value })),
    spotifyLinked: spotify !== null,
    lastImport: lastImport ? lastImport.createdAt.toISOString().slice(0, 10) : null,
    otherCurrencies: otherCurrencies(inputs, DEFAULT_CURRENCY),
  };
}

/** Money summary for the chat context: entry count, 12-month totals, biggest costs, saved scenarios. */
export async function loadFinanceContext(bandId: string, now: Date = new Date()): Promise<FinanceContext> {
  const months = monthsBack(CONTEXT_MONTHS, now);
  const [count, firstDate, rows, scenarios] = await Promise.all([
    prisma.transaction.count({ where: { bandId } }),
    firstTransactionDate(bandId),
    loadMoneyInputs(bandId, monthStart(months)),
    prisma.projection.findMany({
      where: { bandId },
      orderBy: { updatedAt: 'desc' },
      take: AI_CONTEXT_LIMITS.scenariosListed,
      select: { name: true },
    }),
  ]);
  const summary = summarizeMoney(rows, months);
  return {
    months: CONTEXT_MONTHS,
    currency: BASE_CURRENCY,
    count,
    firstDate,
    totals: { revenue: summary.revenue, expenses: summary.expenses, net: summary.net },
    topCosts: summary.byCategory.expense
      .slice(0, AI_CONTEXT_LIMITS.topCostCategories)
      .map((c) => ({ label: c.label, value: c.value })),
    scenarios: scenarios.map((s) => s.name),
  };
}

/** Gigs summary for the chat context: upcoming shows, pipeline, recent turnout. */
export async function loadGigsContext(bandId: string, now: Date = new Date()): Promise<GigsContext> {
  const today = todayString(now);
  const months = AI_CONTEXT_LIMITS.gigMonthsDefault;
  const [total, venues, upcoming, upcomingCount, byStatus, played, stale] = await Promise.all([
    prisma.gig.count({ where: { bandId } }),
    prisma.venue.count({ where: { bandId } }),
    prisma.gig.findMany({
      where: { bandId, date: { gte: new Date(`${today}T00:00:00Z`) }, status: { not: 'cancelled' } },
      orderBy: { date: 'asc' },
      take: AI_CONTEXT_LIMITS.upcomingGigs,
      include: { venue: { select: { name: true, city: true, region: true, country: true } } },
    }),
    prisma.gig.count({ where: { bandId, date: { gte: new Date(`${today}T00:00:00Z`) }, status: { not: 'cancelled' } } }),
    prisma.gig.groupBy({ by: ['status'], where: { bandId, status: { in: ['inquiry', 'hold', 'confirmed'] } }, _count: true }),
    loadPlayedGigs(bandId, monthStart(monthsBack(months, now))),
    countStaleGigs(bandId, today),
  ]);
  const perf = summarizePerformance(played, months);
  return {
    total,
    venues,
    upcomingCount,
    upcoming: upcoming.map((g) => ({
      id: g.id,
      date: g.date.toISOString().slice(0, 10),
      name: gigName({ title: g.title, venueName: g.venue?.name ?? null }),
      place: placeOf(g.venue),
      status: g.status,
    })),
    pipeline: GIG_STATUSES.filter((s) => s.open).map((s) => ({
      status: s.id,
      count: byStatus.find((b) => b.status === s.id)?._count ?? 0,
    })),
    played: { count: perf.played, months, avgAttendance: perf.avgAttendance, avgSellThrough: perf.avgSellThrough },
    stale,
  };
}

/** Loads everything the chat context needs for a band. */
export async function loadChatContext(bandId: string, now: Date = new Date()): Promise<ChatContextData> {
  const [{ band, profile, links, lineup, completeness }, media, notes, catalog, gigs, finance, outreach, social] = await Promise.all([
    getProfileData(bandId),
    prisma.mediaAsset.groupBy({ by: ['kind', 'inEpk'], where: { bandId, status: 'ready' }, _count: true }),
    prisma.managerNote.findMany({
      where: { bandId },
      orderBy: { updatedAt: 'desc' },
      take: AI_CONTEXT_LIMITS.notes,
    }),
    loadCatalogContext(bandId, now),
    loadGigsContext(bandId, now),
    loadFinanceContext(bandId, now),
    loadOutreachContext(bandId, todayString(now), now),
    loadSocialContext(bandId, now),
  ]);

  return {
    today: now.toISOString().slice(0, 10),
    band: {
      name: band.name,
      tagline: profile?.tagline ?? null,
      genres: profile?.genres ?? [],
      location: profile?.location ?? null,
      formedYear: profile?.formedYear ?? null,
      influences: profile?.influences ?? null,
      goals: profile?.goals ?? null,
      bioShort: profile?.bioShort ?? null,
      bioLong: profile?.bioLong ?? null,
      members: lineup.map((m) => ({ name: m.name, role: m.role })),
      voice: bandVoice(band.aiTone, band.aiVoiceNotes),
    },
    contactEmail: profile?.contactEmail ?? null,
    links,
    epkPublished: profile?.epkPublished ?? false,
    completeness,
    mediaCounts: MEDIA_KINDS.map((kind) => {
      const rows = media.filter((m) => m.kind === kind);
      return {
        kind,
        count: rows.reduce((s, r) => s + r._count, 0),
        inEpk: rows.filter((r) => r.inEpk).reduce((s, r) => s + r._count, 0),
      };
    }),
    // Oldest first reads more naturally; we fetched newest first to keep the most recent.
    notes: notes.reverse().map((n) => ({ kind: n.kind, text: n.text, date: n.updatedAt.toISOString().slice(0, 10) })),
    catalog,
    gigs,
    finance,
    outreach,
    social,
  };
}

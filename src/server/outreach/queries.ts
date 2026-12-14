import {
  CAMPAIGN_GIG_OPTION_DAYS,
  CONTACTS_PAGE_SIZE,
  FOLLOW_UP_RULES,
  FOLLOW_UPS_LIST_LIMIT,
  OUTREACH_CONTEXT_LIMITS,
  OUTREACH_STAGES,
} from '@config/outreach';
import type {
  CampaignGoal,
  ContactType,
  OutreachMessageKind,
  OutreachMessageStatus,
  OutreachSentVia,
  OutreachStage,
  Prisma,
} from '@/generated/prisma/client';
import { addDays, emptyStageCounts, normalizeEmail, type StageCounts } from '@/lib/outreach/outreach';
import { prisma } from '@/server/db/client';
import { gigOptionLabel } from '@/server/gigs/queries';
import { isOutreachEmailConfigured } from './email';

// Reads for Direct Promotion: contacts, campaigns, threads, follow-ups, and the chat summary.

const dayString = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
const iso = (d: Date | null) => (d ? d.toISOString() : null);

// --- Contacts -----------------------------------------------------------------------------

export type OutreachContactView = {
  id: string;
  type: ContactType;
  name: string;
  organization: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  notes: string | null;
  location: string | null;
  genres: string[];
  tags: string[];
  optedOut: boolean;
  venueId: string | null;
  venueName: string | null;
  campaigns: number;
  lastContactedAt: string | null;
};

export type ContactFilters = {
  query: string | null;
  type: ContactType | null;
  genre: string | null;
  location: string | null;
  tag: string | null;
};

export function contactWhere(bandId: string, f: ContactFilters): Prisma.ContactWhereInput {
  const where: Prisma.ContactWhereInput = { bandId };
  if (f.type) where.type = f.type;
  if (f.genre) where.genres = { has: f.genre };
  if (f.tag) where.tags = { has: f.tag };
  if (f.location) where.location = { contains: f.location, mode: 'insensitive' };
  if (f.query) {
    const q = { contains: f.query, mode: 'insensitive' as const };
    where.OR = [{ name: q }, { organization: q }, { email: q }, { location: q }, { notes: q }];
  }
  return where;
}

const contactInclude = {
  venue: { select: { name: true } },
  outreach: { select: { lastSentAt: true } },
} satisfies Prisma.ContactInclude;

function toContactView(c: Prisma.ContactGetPayload<{ include: typeof contactInclude }>): OutreachContactView {
  const sent = c.outreach.flatMap((t) => (t.lastSentAt ? [t.lastSentAt.getTime()] : []));
  return {
    id: c.id,
    type: c.type,
    name: c.name,
    organization: c.organization,
    email: c.email,
    phone: c.phone,
    website: c.website,
    notes: c.notes,
    location: c.location,
    genres: c.genres,
    tags: c.tags,
    optedOut: c.optedOut,
    venueId: c.venueId,
    venueName: c.venue?.name ?? null,
    campaigns: c.outreach.length,
    lastContactedAt: sent.length ? new Date(Math.max(...sent)).toISOString() : null,
  };
}

export async function listOutreachContacts(bandId: string, filters: ContactFilters, page: number) {
  const where = contactWhere(bandId, filters);
  const count = await prisma.contact.count({ where });
  const pages = Math.max(1, Math.ceil(count / CONTACTS_PAGE_SIZE));
  const current = Math.min(Math.max(1, page), pages);
  const rows = await prisma.contact.findMany({
    where,
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    skip: (current - 1) * CONTACTS_PAGE_SIZE,
    take: CONTACTS_PAGE_SIZE,
    include: contactInclude,
  });
  return { items: rows.map(toContactView), count, page: current, pages };
}

/** Every contact id matching the filters (for "select all"). */
export async function matchingContactIds(bandId: string, filters: ContactFilters, limit: number): Promise<string[]> {
  const rows = await prisma.contact.findMany({
    where: contactWhere(bandId, filters),
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    take: limit,
    select: { id: true },
  });
  return rows.map((r) => r.id);
}

/** Genres and tags in use (for the filter menus), most used first. */
export async function contactFacets(bandId: string): Promise<{ genres: string[]; tags: string[]; total: number }> {
  const rows = await prisma.contact.findMany({ where: { bandId }, select: { genres: true, tags: true } });
  const rank = (lists: string[][]) => {
    const counts = new Map<string, number>();
    for (const item of lists.flat()) counts.set(item, (counts.get(item) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([k]) => k);
  };
  return { genres: rank(rows.map((r) => r.genres)), tags: rank(rows.map((r) => r.tags)), total: rows.length };
}

export async function existingEmails(bandId: string): Promise<Set<string>> {
  const rows = await prisma.contact.findMany({ where: { bandId, email: { not: null } }, select: { email: true } });
  return new Set(rows.map((r) => normalizeEmail(r.email!)));
}

/** Another contact of the band with this email (any case), if there is one. */
export async function findContactByEmail(bandId: string, email: string, exceptId: string | null = null) {
  return prisma.contact.findFirst({
    where: { bandId, email: { equals: email.trim(), mode: 'insensitive' }, ...(exceptId ? { id: { not: exceptId } } : {}) },
    select: { id: true, name: true },
  });
}

export type ContactThreadView = {
  id: string;
  campaignId: string;
  campaignName: string;
  archived: boolean;
  stage: OutreachStage;
  followUpOn: string | null;
  lastSentAt: string | null;
  messages: number;
};

export async function getOutreachContact(
  bandId: string,
  id: string,
): Promise<(OutreachContactView & { threads: ContactThreadView[] }) | null> {
  const c = await prisma.contact.findFirst({ where: { id, bandId }, include: contactInclude });
  if (!c) return null;
  const threads = await prisma.outreachThread.findMany({
    where: { bandId, contactId: id },
    orderBy: { updatedAt: 'desc' },
    include: { campaign: { select: { id: true, name: true, archived: true } }, _count: { select: { messages: true } } },
  });
  return {
    ...toContactView(c),
    threads: threads.map((t) => ({
      id: t.id,
      campaignId: t.campaign.id,
      campaignName: t.campaign.name,
      archived: t.campaign.archived,
      stage: t.stage,
      followUpOn: dayString(t.followUpOn),
      lastSentAt: iso(t.lastSentAt),
      messages: t._count.messages,
    })),
  };
}

// --- Campaigns ----------------------------------------------------------------------------

export type CampaignSummary = {
  id: string;
  name: string;
  goal: CampaignGoal;
  releaseId: string | null;
  releaseTitle: string | null;
  gigId: string | null;
  gigLabel: string | null;
  brief: string | null;
  startDate: string | null;
  endDate: string | null;
  archived: boolean;
  counts: StageCounts;
  drafts: number;
  scheduled: number;
  due: number; // Follow-ups due today or overdue
  updatedAt: string;
};

const campaignInclude = (today: Date) =>
  ({
    release: { select: { title: true } },
    gig: { select: { title: true, date: true, venue: { select: { name: true } } } },
    threads: {
      select: {
        stage: true,
        followUpOn: true,
        messages: { where: { status: { in: ['draft', 'scheduled'] } }, select: { status: true } },
      },
    },
    _count: { select: { threads: { where: { followUpOn: { lte: today }, stage: { in: ['pitched', 'followed_up'] } } } } },
  }) satisfies Prisma.CampaignInclude;

function toCampaignSummary(c: Prisma.CampaignGetPayload<{ include: ReturnType<typeof campaignInclude> }>): CampaignSummary {
  const counts = emptyStageCounts();
  let drafts = 0;
  let scheduled = 0;
  for (const t of c.threads) {
    counts[t.stage] += 1;
    for (const m of t.messages) {
      if (m.status === 'draft') drafts += 1;
      else scheduled += 1;
    }
  }
  return {
    id: c.id,
    name: c.name,
    goal: c.goal,
    releaseId: c.releaseId,
    releaseTitle: c.release?.title ?? null,
    gigId: c.gigId,
    gigLabel: c.gig ? gigOptionLabel(c.gig.title, c.gig.venue?.name ?? null, c.gig.date) : null,
    brief: c.brief,
    startDate: dayString(c.startDate),
    endDate: dayString(c.endDate),
    archived: c.archived,
    counts,
    drafts,
    scheduled,
    due: c._count.threads,
    updatedAt: c.updatedAt.toISOString(),
  };
}

export async function listCampaigns(bandId: string, options: { archived: boolean; today: string }): Promise<CampaignSummary[]> {
  const rows = await prisma.campaign.findMany({
    where: { bandId, archived: options.archived },
    orderBy: { updatedAt: 'desc' },
    include: campaignInclude(new Date(`${options.today}T00:00:00Z`)),
  });
  return rows.map(toCampaignSummary);
}

export const countArchivedCampaigns = (bandId: string) => prisma.campaign.count({ where: { bandId, archived: true } });

export type DraftView = {
  id: string;
  kind: OutreachMessageKind;
  status: OutreachMessageStatus; // draft, scheduled, or failed
  subject: string;
  body: string;
  aiDrafted: boolean;
  scheduledFor: string | null;
  error: string | null;
};

export type ThreadCard = {
  id: string;
  contactId: string;
  contactName: string;
  contactType: ContactType;
  organization: string | null;
  email: string | null;
  optedOut: boolean;
  stage: OutreachStage;
  followUpOn: string | null;
  lastSentAt: string | null;
  notes: string | null;
  sent: number; // Emails sent (by the app or by hand)
  draft: DraftView | null; // The email waiting to go: a draft, a scheduled one, or a failed send
};

export type CampaignDetail = CampaignSummary & { threads: ThreadCard[] };

export async function getCampaign(bandId: string, id: string, today: string): Promise<CampaignDetail | null> {
  const c = await prisma.campaign.findFirst({ where: { id, bandId }, include: campaignInclude(new Date(`${today}T00:00:00Z`)) });
  if (!c) return null;
  const threads = await prisma.outreachThread.findMany({
    where: { campaignId: id },
    orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
    include: {
      contact: { select: { id: true, name: true, type: true, organization: true, email: true, optedOut: true } },
      messages: {
        where: { status: { in: ['draft', 'scheduled', 'failed'] } },
        orderBy: { updatedAt: 'desc' },
        take: 1,
      },
      _count: { select: { messages: { where: { status: 'sent', kind: { not: 'reply' } } } } },
    },
  });
  return {
    ...toCampaignSummary(c),
    threads: threads.map((t) => {
      const d = t.messages[0];
      return {
        id: t.id,
        contactId: t.contact.id,
        contactName: t.contact.name,
        contactType: t.contact.type,
        organization: t.contact.organization,
        email: t.contact.email,
        optedOut: t.contact.optedOut,
        stage: t.stage,
        followUpOn: dayString(t.followUpOn),
        lastSentAt: iso(t.lastSentAt),
        notes: t.notes,
        sent: t._count.messages,
        draft: d
          ? {
              id: d.id,
              kind: d.kind,
              status: d.status,
              subject: d.subject,
              body: d.body,
              aiDrafted: d.aiDrafted,
              scheduledFor: iso(d.scheduledFor),
              error: d.error,
            }
          : null,
      };
    }),
  };
}

/** Campaigns to add contacts to (not archived). */
export async function listCampaignOptions(bandId: string): Promise<{ value: string; label: string }[]> {
  const rows = await prisma.campaign.findMany({
    where: { bandId, archived: false },
    orderBy: { updatedAt: 'desc' },
    select: { id: true, name: true },
  });
  return rows.map((r) => ({ value: r.id, label: r.name }));
}

// --- One thread ---------------------------------------------------------------------------

export type MessageView = {
  id: string;
  kind: OutreachMessageKind;
  status: OutreachMessageStatus;
  subject: string;
  body: string;
  toEmail: string | null;
  sentAt: string | null;
  sentVia: OutreachSentVia | null;
  scheduledFor: string | null;
  error: string | null;
  aiDrafted: boolean;
  createdAt: string;
};

export type ThreadDetail = {
  id: string;
  campaignId: string;
  campaignName: string;
  stage: OutreachStage;
  followUpOn: string | null;
  notes: string | null;
  contact: { id: string; name: string; type: ContactType; organization: string | null; email: string | null; optedOut: boolean };
  messages: MessageView[]; // Oldest first
};

export async function getThread(bandId: string, threadId: string): Promise<ThreadDetail | null> {
  const t = await prisma.outreachThread.findFirst({
    where: { id: threadId, bandId },
    include: {
      campaign: { select: { id: true, name: true } },
      contact: { select: { id: true, name: true, type: true, organization: true, email: true, optedOut: true } },
      messages: { orderBy: { createdAt: 'asc' } },
    },
  });
  if (!t) return null;
  return {
    id: t.id,
    campaignId: t.campaign.id,
    campaignName: t.campaign.name,
    stage: t.stage,
    followUpOn: dayString(t.followUpOn),
    notes: t.notes,
    contact: t.contact,
    messages: t.messages.map((m) => ({
      id: m.id,
      kind: m.kind,
      status: m.status,
      subject: m.subject,
      body: m.body,
      toEmail: m.toEmail,
      sentAt: iso(m.sentAt),
      sentVia: m.sentVia,
      scheduledFor: iso(m.scheduledFor),
      error: m.error,
      aiDrafted: m.aiDrafted,
      createdAt: m.createdAt.toISOString(),
    })),
  };
}

// --- Follow-ups ---------------------------------------------------------------------------

export type FollowUpRow = {
  threadId: string;
  campaignId: string;
  campaignName: string;
  contactName: string;
  organization: string | null;
  stage: OutreachStage;
  followUpOn: string;
  lastSentAt: string | null;
  hasDraft: boolean;
};

export type QueuedRow = {
  messageId: string;
  threadId: string;
  campaignId: string;
  campaignName: string;
  contactName: string;
  subject: string;
  scheduledFor: string | null;
  error: string | null;
};

export async function listFollowUps(bandId: string, today: string) {
  const until = new Date(`${addDays(today, FOLLOW_UP_RULES.dueSoonDays)}T00:00:00Z`);
  const [due, queued] = await Promise.all([
    prisma.outreachThread.findMany({
      where: { bandId, followUpOn: { lte: until }, stage: { in: ['pitched', 'followed_up'] }, campaign: { archived: false } },
      orderBy: { followUpOn: 'asc' },
      take: FOLLOW_UPS_LIST_LIMIT,
      include: {
        campaign: { select: { id: true, name: true } },
        contact: { select: { name: true, organization: true } },
        _count: { select: { messages: { where: { status: { in: ['draft', 'scheduled'] } } } } },
      },
    }),
    prisma.outreachMessage.findMany({
      where: { status: { in: ['scheduled', 'failed'] }, thread: { bandId } },
      orderBy: [{ scheduledFor: 'asc' }, { updatedAt: 'desc' }],
      take: FOLLOW_UPS_LIST_LIMIT,
      include: { thread: { select: { id: true, campaign: { select: { id: true, name: true } }, contact: { select: { name: true } } } } },
    }),
  ]);
  const queuedRow = (m: (typeof queued)[number]): QueuedRow => ({
    messageId: m.id,
    threadId: m.thread.id,
    campaignId: m.thread.campaign.id,
    campaignName: m.thread.campaign.name,
    contactName: m.thread.contact.name,
    subject: m.subject,
    scheduledFor: iso(m.scheduledFor),
    error: m.error,
  });
  return {
    due: due.map(
      (t): FollowUpRow => ({
        threadId: t.id,
        campaignId: t.campaign.id,
        campaignName: t.campaign.name,
        contactName: t.contact.name,
        organization: t.contact.organization,
        stage: t.stage,
        followUpOn: dayString(t.followUpOn)!,
        lastSentAt: iso(t.lastSentAt),
        hasDraft: t._count.messages > 0,
      }),
    ),
    scheduled: queued.filter((m) => m.status === 'scheduled').map(queuedRow),
    failed: queued.filter((m) => m.status === 'failed').map(queuedRow),
  };
}

/** Follow-ups due today or overdue (for the tab badge and the context). */
export function countDueFollowUps(bandId: string, today: string) {
  return prisma.outreachThread.count({
    where: {
      bandId,
      followUpOn: { lte: new Date(`${today}T00:00:00Z`) },
      stage: { in: ['pitched', 'followed_up'] },
      campaign: { archived: false },
    },
  });
}

// --- Chat context -------------------------------------------------------------------------

export type OutreachContext = {
  contacts: number;
  byType: { type: ContactType; count: number }[];
  activeCampaigns: number;
  campaigns: { id: string; name: string; goal: CampaignGoal; counts: StageCounts }[];
  drafts: number;
  scheduled: number;
  failed: number;
  sentRecently: number;
  sentDays: number;
  due: { threadId: string; contact: string; campaign: string; followUpOn: string }[];
  dueCount: number;
  emailOn: boolean;
};

export async function loadOutreachContext(bandId: string, today: string, now: Date = new Date()): Promise<OutreachContext> {
  const since = new Date(now.getTime() - OUTREACH_CONTEXT_LIMITS.sentDays * 24 * 60 * 60 * 1000);
  const [byType, campaigns, messageCounts, sentRecently, due, dueCount] = await Promise.all([
    prisma.contact.groupBy({ by: ['type'], where: { bandId }, _count: true }),
    listCampaigns(bandId, { archived: false, today }),
    prisma.outreachMessage.groupBy({
      by: ['status'],
      where: { status: { in: ['draft', 'scheduled', 'failed'] }, thread: { bandId, campaign: { archived: false } } },
      _count: true,
    }),
    prisma.outreachMessage.count({ where: { status: 'sent', kind: { not: 'reply' }, sentAt: { gte: since }, thread: { bandId } } }),
    prisma.outreachThread.findMany({
      where: {
        bandId,
        followUpOn: { lte: new Date(`${today}T00:00:00Z`) },
        stage: { in: ['pitched', 'followed_up'] },
        campaign: { archived: false },
      },
      orderBy: { followUpOn: 'asc' },
      take: OUTREACH_CONTEXT_LIMITS.dueFollowUps,
      include: { campaign: { select: { name: true } }, contact: { select: { name: true } } },
    }),
    countDueFollowUps(bandId, today),
  ]);
  const status = (s: OutreachMessageStatus) => messageCounts.find((m) => m.status === s)?._count ?? 0;
  return {
    contacts: byType.reduce((s, t) => s + t._count, 0),
    byType: byType.map((t) => ({ type: t.type, count: t._count })).sort((a, b) => b.count - a.count),
    activeCampaigns: campaigns.length,
    campaigns: campaigns
      .slice(0, OUTREACH_CONTEXT_LIMITS.campaigns)
      .map((c) => ({ id: c.id, name: c.name, goal: c.goal, counts: c.counts })),
    drafts: status('draft'),
    scheduled: status('scheduled'),
    failed: status('failed'),
    sentRecently,
    sentDays: OUTREACH_CONTEXT_LIMITS.sentDays,
    due: due.map((t) => ({ threadId: t.id, contact: t.contact.name, campaign: t.campaign.name, followUpOn: dayString(t.followUpOn)! })),
    dueCount,
    emailOn: isOutreachEmailConfigured(),
  };
}

/** Stage counts as "3 to pitch, 2 pitched" (non-zero only). */
export function stageSummary(counts: StageCounts): string {
  return OUTREACH_STAGES.filter((s) => counts[s.id] > 0)
    .map((s) => `${counts[s.id]} ${s.id}`)
    .join(', ');
}

/** Release and gig options for the campaign form: every release, and recent or upcoming gigs (plus `includeGigId`). */
export async function campaignLinkOptions(bandId: string, includeGigId: string | null = null, now: Date = new Date()) {
  const since = new Date(`${addDays(now.toISOString().slice(0, 10), -CAMPAIGN_GIG_OPTION_DAYS)}T00:00:00Z`);
  const [releases, gigs] = await Promise.all([
    prisma.release.findMany({
      where: { bandId },
      orderBy: [{ releaseDate: { sort: 'desc', nulls: 'first' } }, { title: 'asc' }],
      select: { id: true, title: true },
    }),
    prisma.gig.findMany({
      where: {
        bandId,
        OR: [{ date: { gte: since }, status: { not: 'cancelled' } }, ...(includeGigId ? [{ id: includeGigId }] : [])],
      },
      orderBy: { date: 'asc' },
      select: { id: true, title: true, date: true, venue: { select: { name: true } } },
    }),
  ]);
  return {
    releases: releases.map((r) => ({ value: r.id, label: r.title })),
    gigs: gigs.map((g) => ({ value: g.id, label: gigOptionLabel(g.title, g.venue?.name ?? null, g.date) })),
  };
}

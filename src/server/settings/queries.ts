import { AI_TASKS } from '@config/ai';
import { SPOTIFY_PLATFORM_ID } from '@config/integrations';
import { AI_PREFERENCE_LIMITS } from '@config/settings';
import type { MembershipRole } from '@/generated/prisma/enums';
import { accountDeletionPlan, effectiveBudget, resolveNotify, type AccountBand, type NotifyPrefs } from '@/lib/settings';
import { budgetStatus, budgetTokens, monthStart, type BudgetStatus } from '@/server/ai/usage';
import { isSpotifyConfigured } from '@/server/integrations/spotify/client';
import { prisma } from '@/server/db/client';
import { isAppEmailConfigured } from '@/server/notify/email';
import { isPushConfigured, vapidPublicKey } from '@/server/notify/push';
import { outreachSendSetup } from '@/server/outreach/setup';
import { listSocialConnections, type SocialConnectionView } from '@/server/social/connections';

// Read models for the Settings pages.

// --- Account ----------------------------------------------------------------------------------

export type AccountData = {
  providers: string[];
  bands: AccountBand[];
  deleteBands: AccountBand[];
  blockers: AccountBand[];
};

export async function loadAccount(userId: string): Promise<AccountData> {
  const [accounts, memberships] = await Promise.all([
    prisma.account.findMany({ where: { userId }, select: { provider: true } }),
    prisma.membership.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
      include: { band: { select: { name: true, memberships: { select: { role: true } } } } },
    }),
  ]);
  const bands: AccountBand[] = memberships.map((m) => ({
    bandId: m.bandId,
    bandName: m.band.name,
    role: m.role,
    members: m.band.memberships.length,
    owners: m.band.memberships.filter((x) => x.role === 'owner').length,
  }));
  return { providers: [...new Set(accounts.map((a) => a.provider))], bands, ...accountDeletionPlan(bands) };
}

// --- Band & members ---------------------------------------------------------------------------

export type MemberRow = { membershipId: string; userId: string; name: string | null; email: string | null; role: MembershipRole; joinedAt: string };
export type InviteRow = { id: string; email: string | null; role: MembershipRole; expiresAt: string; createdAt: string; inviterName: string | null };

export async function loadBandSettings(bandId: string, now: Date = new Date()): Promise<{ members: MemberRow[]; invites: InviteRow[] }> {
  const [members, invites] = await Promise.all([
    prisma.membership.findMany({
      where: { bandId },
      orderBy: { createdAt: 'asc' },
      include: { user: { select: { name: true, email: true } } },
    }),
    prisma.bandInvite.findMany({
      where: { bandId, acceptedAt: null, revokedAt: null, expiresAt: { gt: now } },
      orderBy: { createdAt: 'desc' },
      include: { createdBy: { select: { name: true, email: true } } },
    }),
  ]);
  return {
    members: members.map((m) => ({
      membershipId: m.id,
      userId: m.userId,
      name: m.user.name,
      email: m.user.email,
      role: m.role,
      joinedAt: m.createdAt.toISOString(),
    })),
    invites: invites.map((i) => ({
      id: i.id,
      email: i.email,
      role: i.role,
      expiresAt: i.expiresAt.toISOString(),
      createdAt: i.createdAt.toISOString(),
      inviterName: i.createdBy?.name || i.createdBy?.email || null,
    })),
  };
}

// --- Connections ------------------------------------------------------------------------------

export type ConnectionsOverview = {
  spotify: { configured: boolean; accountName: string | null; accountUrl: string | null; lastSyncedAt: string | null };
  social: SocialConnectionView[];
  email: { configured: boolean; replyToSet: boolean };
};

export async function loadConnections(bandId: string): Promise<ConnectionsOverview> {
  const [spotify, social, email] = await Promise.all([
    prisma.platformConnection.findUnique({ where: { bandId_platform: { bandId, platform: SPOTIFY_PLATFORM_ID } } }),
    listSocialConnections(bandId),
    outreachSendSetup(bandId),
  ]);
  return {
    spotify: {
      configured: isSpotifyConfigured(),
      accountName: spotify?.accountName ?? null,
      accountUrl: spotify?.accountUrl ?? null,
      lastSyncedAt: spotify?.lastSyncedAt?.toISOString() ?? null,
    },
    social,
    email: { configured: email.emailOn, replyToSet: email.replyToSet },
  };
}

// --- AI ---------------------------------------------------------------------------------------

type Sums = { inputTokens: number | null; outputTokens: number | null; cacheReadTokens: number | null; cacheWriteTokens: number | null };
const tokensOf = (s: Sums) =>
  budgetTokens({
    inputTokens: s.inputTokens ?? 0,
    outputTokens: s.outputTokens ?? 0,
    cacheReadTokens: s.cacheReadTokens ?? 0,
    cacheWriteTokens: s.cacheWriteTokens ?? 0,
  });

export type AiSettings = {
  tone: string | null;
  voiceNotes: string | null;
  customBudget: number | null;
  status: BudgetStatus;
  byTask: { task: string; tokens: number }[];
  byPerson: { name: string | null; tokens: number }[];
  months: { month: string; tokens: number }[]; // YYYY-MM, oldest first, including empty months
};

const SUM_FIELDS = { inputTokens: true, outputTokens: true, cacheReadTokens: true, cacheWriteTokens: true } as const;

export async function loadAiSettings(bandId: string, now: Date = new Date()): Promise<AiSettings> {
  const start = monthStart(now);
  const historyStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (AI_PREFERENCE_LIMITS.usageMonths - 1), 1));
  const [band, byTask, byUser, history] = await Promise.all([
    prisma.band.findUniqueOrThrow({ where: { id: bandId }, select: { aiTone: true, aiVoiceNotes: true, aiMonthlyBudget: true } }),
    prisma.aiUsage.groupBy({ by: ['task'], where: { bandId, createdAt: { gte: start } }, _sum: SUM_FIELDS }),
    prisma.aiUsage.groupBy({ by: ['userId'], where: { bandId, createdAt: { gte: start } }, _sum: SUM_FIELDS }),
    prisma.$queryRaw<{ month: Date; input: bigint | null; output: bigint | null; cacheRead: bigint | null; cacheWrite: bigint | null }[]>`
      SELECT date_trunc('month', "createdAt") AS month,
             SUM("inputTokens") AS input, SUM("outputTokens") AS output,
             SUM("cacheReadTokens") AS "cacheRead", SUM("cacheWriteTokens") AS "cacheWrite"
      FROM "AiUsage"
      WHERE "bandId" = ${bandId} AND "createdAt" >= ${historyStart}
      GROUP BY 1`,
  ]);
  const users = await prisma.user.findMany({
    where: { id: { in: byUser.map((u) => u.userId).filter((id): id is string => Boolean(id)) } },
    select: { id: true, name: true, email: true },
  });

  const used = byTask.reduce((sum, row) => sum + tokensOf(row._sum), 0);
  const months: AiSettings['months'] = [];
  for (let i = 0; i < AI_PREFERENCE_LIMITS.usageMonths; i++) {
    const d = new Date(Date.UTC(historyStart.getUTCFullYear(), historyStart.getUTCMonth() + i, 1));
    const key = d.toISOString().slice(0, 7);
    const row = history.find((h) => new Date(h.month).toISOString().slice(0, 7) === key);
    months.push({
      month: key,
      tokens: row
        ? budgetTokens({
            inputTokens: Number(row.input ?? 0),
            outputTokens: Number(row.output ?? 0),
            cacheReadTokens: Number(row.cacheRead ?? 0),
            cacheWriteTokens: Number(row.cacheWrite ?? 0),
          })
        : 0,
    });
  }

  const taskOrder = Object.keys(AI_TASKS);
  return {
    tone: band.aiTone,
    voiceNotes: band.aiVoiceNotes,
    customBudget: band.aiMonthlyBudget,
    status: budgetStatus(used, effectiveBudget(band.aiMonthlyBudget)),
    byTask: byTask
      .map((row) => ({ task: row.task, tokens: tokensOf(row._sum) }))
      .sort((a, b) => taskOrder.indexOf(a.task) - taskOrder.indexOf(b.task)),
    byPerson: byUser
      .map((row) => {
        const user = users.find((u) => u.id === row.userId);
        return { name: user ? user.name || user.email : null, tokens: tokensOf(row._sum) };
      })
      .sort((a, b) => b.tokens - a.tokens),
    months,
  };
}

// --- Notifications ----------------------------------------------------------------------------

export type NotificationSettings = {
  prefs: NotifyPrefs;
  devices: { id: string; endpoint: string; device: string | null; createdAt: string; lastUsedAt: string | null }[];
  pushConfigured: boolean;
  emailConfigured: boolean;
  vapidKey: string | null;
  email: string | null;
};

export async function loadNotificationSettings(
  user: { id: string; email: string | null },
  membership: { notify: unknown; role: MembershipRole },
): Promise<NotificationSettings> {
  const devices = await prisma.pushSubscription.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'asc' } });
  return {
    prefs: resolveNotify(membership.notify, membership.role),
    devices: devices.map((d) => ({
      id: d.id,
      endpoint: d.endpoint,
      device: d.device,
      createdAt: d.createdAt.toISOString(),
      lastUsedAt: d.lastUsedAt?.toISOString() ?? null,
    })),
    pushConfigured: isPushConfigured(),
    emailConfigured: isAppEmailConfigured(),
    vapidKey: vapidPublicKey(),
    email: user.email,
  };
}

// --- Welcome tour -----------------------------------------------------------------------------

export type TourChecklist = { profile: boolean; release: boolean; gig: boolean; connection: boolean; bandmate: boolean; chat: boolean };

/** What the band has done so far, for the tour's "getting started" list. */
export async function loadTourChecklist(bandId: string, profilePercent: number): Promise<TourChecklist> {
  const [releases, gigs, connections, members, invites, chats] = await Promise.all([
    prisma.release.count({ where: { bandId } }),
    prisma.gig.count({ where: { bandId } }),
    prisma.platformConnection.count({ where: { bandId } }),
    prisma.membership.count({ where: { bandId } }),
    prisma.bandInvite.count({ where: { bandId } }),
    prisma.chatThread.count({ where: { bandId } }),
  ]);
  return {
    profile: profilePercent >= 100,
    release: releases > 0,
    gig: gigs > 0,
    connection: connections > 0,
    bandmate: members > 1 || invites > 0,
    chat: chats > 0,
  };
}

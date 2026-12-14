import { SOCIAL_ANALYTICS, SOCIAL_PLATFORMS, type SocialPlatformId } from '@config/social';
import { prisma } from '@/server/db/client';
import { decryptSecret, encryptSecret, isTokenKeyConfigured } from '@/server/crypto/tokens';
import { SocialApiError } from './http';
import { connectorFor, type AccountInfo, type LiveConnection, type TokenSet } from './platforms';

// Social accounts linked to a band: saving them (tokens encrypted), getting a working access
// token (refreshed when needed), disconnecting, and the daily sync of followers and post numbers.

const startOfUtcDay = (now: Date) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
const socialPlatformIds = SOCIAL_PLATFORMS.map((p) => p.id);

export type SocialConnectionView = {
  platform: SocialPlatformId;
  configured: boolean; // The app's credentials for the platform are set (and the token key)
  connection: {
    accountName: string;
    accountUrl: string | null;
    imageUrl: string | null;
    followers: number | null;
    lastSyncedAt: string | null;
    lastSyncOk: boolean | null;
    lastSyncDetail: string | null;
    needsReconnect: boolean;
  } | null;
};

/** Can the app sign in to this platform at all? (App credentials and the token key are set.) */
export function canConnect(platform: SocialPlatformId): boolean {
  return isTokenKeyConfigured() && (connectorFor(platform)?.isConfigured() ?? false);
}

export async function listSocialConnections(bandId: string): Promise<SocialConnectionView[]> {
  const [rows, followers] = await Promise.all([
    prisma.platformConnection.findMany({ where: { bandId, platform: { in: socialPlatformIds } } }),
    prisma.platformStatSnapshot.findMany({
      where: { bandId, platform: { in: socialPlatformIds }, followers: { not: null } },
      orderBy: { date: 'desc' },
      distinct: ['platform'],
      select: { platform: true, followers: true },
    }),
  ]);
  return SOCIAL_PLATFORMS.map((p) => {
    const row = rows.find((r) => r.platform === p.id);
    return {
      platform: p.id,
      configured: canConnect(p.id),
      connection: row
        ? {
            accountName: row.accountName,
            accountUrl: row.accountUrl,
            imageUrl: row.imageUrl,
            followers: followers.find((f) => f.platform === p.id)?.followers ?? null,
            lastSyncedAt: row.lastSyncedAt?.toISOString() ?? null,
            lastSyncOk: row.lastSyncOk,
            lastSyncDetail: row.lastSyncDetail,
            needsReconnect: row.needsReconnect,
          }
        : null,
    };
  });
}

/** Platforms the band has connected and that work (not waiting for a new sign-in). */
export async function connectedPlatforms(bandId: string): Promise<SocialPlatformId[]> {
  const rows = await prisma.platformConnection.findMany({
    where: { bandId, platform: { in: socialPlatformIds }, needsReconnect: false, accessToken: { not: null } },
    select: { platform: true },
  });
  return rows.map((r) => r.platform as SocialPlatformId);
}

async function recordFollowers(bandId: string, platform: string, followers: number | null, now: Date) {
  if (followers === null) return;
  const date = startOfUtcDay(now);
  await prisma.platformStatSnapshot.upsert({
    where: { bandId_platform_date: { bandId, platform, date } },
    create: { bandId, platform, date, followers, manual: false },
    update: { followers, manual: false },
  });
}

/** Saves (or replaces) the band's account on a platform after sign-in. */
export async function saveConnection(
  bandId: string,
  userId: string,
  platform: SocialPlatformId,
  tokens: TokenSet,
  account: AccountInfo,
  now: Date = new Date(),
): Promise<void> {
  const data = {
    accountId: account.accountId,
    accountName: account.accountName,
    accountUrl: account.accountUrl,
    imageUrl: account.imageUrl,
    accessToken: encryptSecret(tokens.accessToken),
    refreshToken: tokens.refreshToken ? encryptSecret(tokens.refreshToken) : null,
    tokenExpiresAt: tokens.expiresAt,
    scopes: tokens.scopes,
    needsReconnect: false,
    connectedById: userId,
    lastSyncedAt: now,
    lastSyncOk: true,
    lastSyncDetail: null,
  };
  await prisma.platformConnection.upsert({
    where: { bandId_platform: { bandId, platform } },
    create: { bandId, platform, ...data },
    update: data,
  });
  await recordFollowers(bandId, platform, account.followers, now);
}

export type LiveResult =
  | { ok: true; id: string; conn: LiveConnection }
  | { ok: false; error: 'notConnected' | 'reconnect' | 'notConfigured' };

const markReconnect = (id: string, detail: string) =>
  prisma.platformConnection.update({ where: { id }, data: { needsReconnect: true, lastSyncOk: false, lastSyncDetail: detail } });

/** The band's account on a platform with a working access token (refreshed if it expires soon). */
export async function liveConnection(bandId: string, platform: string, now: Date = new Date()): Promise<LiveResult> {
  const connector = connectorFor(platform);
  if (!connector || !connector.isConfigured() || !isTokenKeyConfigured()) return { ok: false, error: 'notConfigured' };
  const row = await prisma.platformConnection.findUnique({ where: { bandId_platform: { bandId, platform } } });
  if (!row?.accessToken) return { ok: false, error: 'notConnected' };
  if (row.needsReconnect) return { ok: false, error: 'reconnect' };
  const accessToken = decryptSecret(row.accessToken);
  if (!accessToken) {
    await markReconnect(row.id, 'token');
    return { ok: false, error: 'reconnect' };
  }
  let conn: LiveConnection = {
    accountId: row.accountId,
    accountName: row.accountName,
    accountUrl: row.accountUrl,
    accessToken,
    refreshToken: decryptSecret(row.refreshToken),
    tokenExpiresAt: row.tokenExpiresAt,
  };
  try {
    const fresh = await connector.refresh(conn, now);
    if (fresh) {
      await prisma.platformConnection.update({
        where: { id: row.id },
        data: {
          accessToken: encryptSecret(fresh.accessToken),
          refreshToken: fresh.refreshToken ? encryptSecret(fresh.refreshToken) : row.refreshToken,
          tokenExpiresAt: fresh.expiresAt,
          ...(fresh.scopes.length ? { scopes: fresh.scopes } : {}),
        },
      });
      conn = { ...conn, accessToken: fresh.accessToken, refreshToken: fresh.refreshToken ?? conn.refreshToken, tokenExpiresAt: fresh.expiresAt };
    }
  } catch (error) {
    if (error instanceof SocialApiError && error.kind === 'auth') {
      await markReconnect(row.id, error.detail);
      return { ok: false, error: 'reconnect' };
    }
    // Anything else: keep using the current token; it may still work.
    console.error(`[social] ${platform} token refresh failed`, error);
  }
  return { ok: true, id: row.id, conn };
}

/** Called when a platform rejects the token mid-task: the band has to sign in again. */
export async function flagReconnect(bandId: string, platform: string, detail: string): Promise<void> {
  await prisma.platformConnection.updateMany({ where: { bandId, platform }, data: { needsReconnect: true, lastSyncOk: false, lastSyncDetail: detail } });
}

/** Removes the band's account (tokens are revoked where the platform allows). Posts and numbers stay. */
export async function disconnect(bandId: string, platform: SocialPlatformId): Promise<void> {
  const live = await liveConnection(bandId, platform).catch(() => null);
  if (live?.ok) await connectorFor(platform)?.revoke(live.conn).catch(() => undefined);
  await prisma.platformConnection.deleteMany({ where: { bandId, platform } });
}

export type SyncSummary = { platform: string; ok: boolean; detail: string | null; posts: number };

/** Followers and recent post numbers for every connected platform of a band. */
export async function syncSocialBand(bandId: string, now: Date = new Date()): Promise<SyncSummary[]> {
  const rows = await prisma.platformConnection.findMany({
    where: { bandId, platform: { in: socialPlatformIds }, needsReconnect: false },
    select: { platform: true },
  });
  const results: SyncSummary[] = [];
  for (const { platform } of rows) results.push(await syncPlatform(bandId, platform, now));
  return results;
}

export async function syncPlatform(bandId: string, platform: string, now: Date = new Date()): Promise<SyncSummary> {
  const live = await liveConnection(bandId, platform, now);
  if (!live.ok) return { platform, ok: false, detail: live.error, posts: 0 };
  const connector = connectorFor(platform)!;
  let detail: string | null = null;
  let posts = 0;
  try {
    const account = await connector.account(live.conn);
    await prisma.platformConnection.update({
      where: { id: live.id },
      data: { accountName: account.accountName, accountUrl: account.accountUrl, imageUrl: account.imageUrl },
    });
    await recordFollowers(bandId, platform, account.followers, now);

    const since = new Date(now.getTime() - SOCIAL_ANALYTICS.metricSyncDays * 24 * 60 * 60 * 1000);
    const published = await prisma.socialPost.findMany({
      where: { bandId, platform, status: 'posted', postedVia: 'api', externalId: { not: null }, postedAt: { gte: since } },
      select: { id: true, externalId: true },
    });
    if (published.length) {
      const numbers = await connector.metrics(live.conn, published.map((p) => p.externalId!));
      const date = startOfUtcDay(now);
      for (const post of published) {
        const m = numbers.get(post.externalId!);
        if (!m) continue;
        await prisma.socialPostMetric.upsert({
          where: { postId_date: { postId: post.id, date } },
          create: { postId: post.id, date, ...m, source: 'api' },
          update: { ...m, source: 'api' },
        });
        posts += 1;
      }
    }
  } catch (error) {
    if (error instanceof SocialApiError) {
      detail = error.kind;
      if (error.kind === 'auth') await flagReconnect(bandId, platform, error.detail);
    } else {
      console.error(`[social] ${platform} sync failed`, error);
      detail = 'unavailable';
    }
  }
  await prisma.platformConnection.updateMany({
    where: { id: live.id },
    data: { lastSyncedAt: now, lastSyncOk: detail === null, lastSyncDetail: detail },
  });
  return { platform, ok: detail === null, detail, posts };
}

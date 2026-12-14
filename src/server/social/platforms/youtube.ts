import { SOCIAL_PUBLISH, TOKEN_REFRESH_MARGIN_SECONDS, YOUTUBE_API } from '@config/social';
import type { MetricValues } from '@/lib/social/analytics';
import { SocialApiError, formBody, socialJson, socialRequest, withQuery, type ErrorReader } from '../http';
import type { AccountInfo, LiveConnection, PublishOutcome, SocialConnector, TokenSet } from './types';

// YouTube (Google OAuth). Posts are video uploads: the app streams the file from storage to
// YouTube in one resumable upload. Note: until the Google Cloud project passes Google's audit,
// uploaded videos stay private.

const env = () => ({
  id: process.env.YOUTUBE_CLIENT_ID || process.env.AUTH_GOOGLE_ID || '',
  secret: process.env.YOUTUBE_CLIENT_SECRET || process.env.AUTH_GOOGLE_SECRET || '',
});

const RATE_REASONS = new Set(['quotaExceeded', 'rateLimitExceeded', 'userRateLimitExceeded', 'uploadLimitExceeded']);
const AUTH_REASONS = new Set(['authError', 'invalid_grant', 'insufficientPermissions', 'forbidden']);

const readGoogleError: ErrorReader = (body) => {
  const b = body as { error?: string | { message?: string; errors?: { reason?: string }[] }; error_description?: string } | null;
  if (typeof b?.error === 'string') {
    // OAuth endpoint: { error: "invalid_grant", error_description }
    return { kind: AUTH_REASONS.has(b.error) ? 'auth' : 'rejected', message: b.error_description ?? b.error };
  }
  const reason = b?.error?.errors?.[0]?.reason ?? '';
  return {
    kind: RATE_REASONS.has(reason) ? 'rateLimited' : AUTH_REASONS.has(reason) ? 'auth' : undefined,
    message: b?.error?.message ?? reason,
  };
};
const read = { readError: readGoogleError };
const bearer = (conn: { accessToken: string }) => ({ Authorization: `Bearer ${conn.accessToken}` });

type TokenAnswer = { access_token?: string; expires_in?: number; refresh_token?: string; scope?: string };

function tokenSet(answer: TokenAnswer, previousRefresh: string | null, now: Date): TokenSet {
  if (!answer.access_token) throw new SocialApiError('rejected', 'no token');
  return {
    accessToken: answer.access_token,
    refreshToken: answer.refresh_token ?? previousRefresh,
    expiresAt: answer.expires_in ? new Date(now.getTime() + answer.expires_in * 1000) : null,
    scopes: answer.scope ? answer.scope.split(' ') : [],
  };
}

async function channel(conn: { accessToken: string }): Promise<AccountInfo> {
  const answer = await socialJson<{
    items?: {
      id: string;
      snippet?: { title?: string; customUrl?: string; thumbnails?: { default?: { url?: string } } };
      statistics?: { subscriberCount?: string; hiddenSubscriberCount?: boolean };
    }[];
  }>(withQuery(`${YOUTUBE_API.apiUrl}/channels`, { part: 'snippet,statistics', mine: 'true' }), { headers: bearer(conn), ...read });
  const item = answer.items?.[0];
  if (!item) throw new SocialApiError('rejected', 'noChannel');
  const subscribers = item.statistics?.hiddenSubscriberCount ? null : Number(item.statistics?.subscriberCount ?? NaN);
  return {
    accountId: item.id,
    accountName: item.snippet?.title ?? item.id,
    accountUrl: `${YOUTUBE_API.channelUrlPrefix}${item.id}`,
    imageUrl: item.snippet?.thumbnails?.default?.url ?? null,
    followers: subscribers !== null && Number.isFinite(subscribers) ? subscribers : null,
  };
}

export const youtubeConnector: SocialConnector = {
  id: 'youtube',

  isConfigured: () => Boolean(env().id && env().secret),

  authorizeUrl(state, redirectUri) {
    return withQuery(YOUTUBE_API.authorizeUrl, {
      client_id: env().id,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: YOUTUBE_API.scopes.join(' '),
      access_type: 'offline',
      prompt: 'consent',
      include_granted_scopes: 'true',
      state,
    });
  },

  async connect(code, redirectUri) {
    const answer = await socialJson<TokenAnswer>(YOUTUBE_API.tokenUrl, {
      method: 'POST',
      body: formBody({ code, client_id: env().id, client_secret: env().secret, redirect_uri: redirectUri, grant_type: 'authorization_code' }),
      ...read,
    });
    const tokens = tokenSet(answer, null, new Date());
    return { kind: 'account', tokens, account: await channel(tokens) };
  },

  async refresh(conn, now) {
    if (!conn.refreshToken || !conn.tokenExpiresAt) return null;
    if (conn.tokenExpiresAt.getTime() - now.getTime() > TOKEN_REFRESH_MARGIN_SECONDS * 1000) return null;
    const answer = await socialJson<TokenAnswer>(YOUTUBE_API.tokenUrl, {
      method: 'POST',
      body: formBody({ client_id: env().id, client_secret: env().secret, refresh_token: conn.refreshToken, grant_type: 'refresh_token' }),
      ...read,
    });
    return tokenSet(answer, conn.refreshToken, now);
  },

  account: (conn) => channel(conn),

  async publish(conn: LiveConnection, input) {
    const video = input.media[0];
    if (!video || input.media.length !== 1) return { kind: 'error', code: 'rejected', detail: 'video', retryable: false };
    const file = await video.open();
    if (!file) return { kind: 'error', code: 'mediaMissing', retryable: false };

    // 1. Start a resumable upload with the video's details.
    let uploadUrl: string | null;
    try {
      const start = await socialRequest(withQuery(YOUTUBE_API.uploadUrl, { uploadType: 'resumable', part: 'snippet,status' }), {
        method: 'POST',
        headers: {
          ...bearer(conn),
          'Content-Type': 'application/json; charset=UTF-8',
          'X-Upload-Content-Type': video.contentType,
          'X-Upload-Content-Length': String(file.sizeBytes),
        },
        body: JSON.stringify({
          snippet: { title: input.title ?? '', description: input.body, categoryId: SOCIAL_PUBLISH.youtubeCategoryId },
          status: { privacyStatus: SOCIAL_PUBLISH.youtubePrivacy, selfDeclaredMadeForKids: false },
        }),
        ...read,
      });
      uploadUrl = start.headers.get('location');
    } catch (error) {
      await file.stream.cancel().catch(() => undefined);
      if (!(error instanceof SocialApiError)) throw error;
      return { kind: 'error', code: error.kind === 'notFound' ? 'rejected' : error.kind, detail: error.detail, retryable: error.kind === 'rateLimited' || error.kind === 'unavailable' };
    }
    if (!uploadUrl) {
      await file.stream.cancel().catch(() => undefined);
      return { kind: 'error', code: 'unavailable', retryable: true };
    }

    // 2. Send the file. The video only exists once this finishes, but a timeout is ambiguous.
    try {
      const done = await socialRequest(uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': video.contentType, 'Content-Length': String(file.sizeBytes) },
        body: file.stream,
        duplex: 'half',
        timeoutMs: SOCIAL_PUBLISH.uploadTimeoutMs,
        ...read,
      } as Parameters<typeof socialRequest>[1]);
      const answer = (await done.json().catch(() => ({}))) as { id?: string };
      if (!answer.id) return { kind: 'error', code: 'unavailable', retryable: false };
      return { kind: 'done', externalId: answer.id, url: `${YOUTUBE_API.videoUrlPrefix}${answer.id}` } satisfies PublishOutcome;
    } catch (error) {
      if (!(error instanceof SocialApiError)) throw error;
      return { kind: 'error', code: error.kind === 'notFound' ? 'rejected' : error.kind, detail: error.detail, retryable: error.kind === 'rateLimited' };
    }
  },

  async metrics(conn, externalIds) {
    const out = new Map<string, MetricValues>();
    for (let i = 0; i < externalIds.length; i += YOUTUBE_API.statsBatch) {
      const ids = externalIds.slice(i, i + YOUTUBE_API.statsBatch);
      const answer = await socialJson<{ items?: { id: string; statistics?: { viewCount?: string; likeCount?: string; commentCount?: string } }[] }>(
        withQuery(`${YOUTUBE_API.apiUrl}/videos`, { part: 'statistics', id: ids.join(',') }),
        { headers: bearer(conn), ...read },
      );
      const n = (v: string | undefined) => (v === undefined ? null : Number(v));
      for (const item of answer.items ?? []) {
        out.set(item.id, {
          views: n(item.statistics?.viewCount),
          likes: n(item.statistics?.likeCount),
          comments: n(item.statistics?.commentCount),
          shares: null,
          saves: null,
        });
      }
    }
    return out;
  },

  async revoke(conn) {
    await socialRequest(withQuery(YOUTUBE_API.revokeUrl, { token: conn.refreshToken ?? conn.accessToken }), { method: 'POST', ...read }).catch(() => undefined);
  },
};

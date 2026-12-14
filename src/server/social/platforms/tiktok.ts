import { SOCIAL_PUBLISH, TIKTOK_API, TOKEN_REFRESH_MARGIN_SECONDS } from '@config/social';
import type { MetricValues } from '@/lib/social/analytics';
import { platformInfo } from '@/lib/social/posts';
import { SocialApiError, formBody, socialJson, socialRequest, withQuery, type ErrorReader, type SocialErrorKind } from '../http';
import type { AccountInfo, LiveConnection, PublishOutcome, PublishState, SocialConnector, TokenSet } from './types';

// TikTok (Login Kit + Content Posting API, direct post). Videos are uploaded from storage in one
// piece; photo posts are pulled by TikTok from our media link (which must be on a domain verified
// in the TikTok developer portal). TikTok processes the post, so publishing finishes on a later
// check. Until the app passes TikTok's audit, posts can only be private (SOCIAL_PUBLISH.tiktokPrivacy).

const env = () => ({ key: process.env.TIKTOK_CLIENT_KEY ?? '', secret: process.env.TIKTOK_CLIENT_SECRET ?? '' });

const AUTH_CODES = new Set(['access_token_invalid', 'scope_not_authorized', 'scope_permission_missed', 'invalid_grant']);
const RATE_CODES = new Set(['rate_limit_exceeded', 'spam_risk_too_many_posts', 'spam_risk_user_banned_from_posting', 'reached_active_user_cap']);
const TEMPORARY_CODES = new Set(['internal_error']);

function kindFor(code: string): SocialErrorKind | undefined {
  if (AUTH_CODES.has(code)) return 'auth';
  if (RATE_CODES.has(code)) return 'rateLimited';
  if (TEMPORARY_CODES.has(code)) return 'unavailable';
  return code ? 'rejected' : undefined;
}

type ApiError = { code?: string; message?: string };
const readTikTokError: ErrorReader = (body) => {
  const b = body as { error?: string | ApiError; error_description?: string } | null;
  if (typeof b?.error === 'string') return { kind: kindFor(b.error), message: b.error_description ?? b.error };
  return { kind: kindFor(b?.error?.code ?? ''), message: b?.error?.message ?? b?.error?.code ?? '' };
};
const read = { readError: readTikTokError };

/** TikTok answers 200 with { error: { code: "ok" } } on success; anything else is an error. */
async function api<T>(path: string, conn: { accessToken: string }, body: unknown, query: Record<string, string> = {}): Promise<T> {
  const answer = await socialJson<{ data?: T; error?: ApiError }>(withQuery(`${TIKTOK_API.apiUrl}${path}`, query), {
    method: 'POST',
    headers: { Authorization: `Bearer ${conn.accessToken}`, 'Content-Type': 'application/json; charset=UTF-8' },
    body: JSON.stringify(body ?? {}),
    ...read,
  });
  const code = answer.error?.code;
  if (code && code !== 'ok') throw new SocialApiError(kindFor(code) ?? 'rejected', answer.error?.message ?? code);
  return (answer.data ?? {}) as T;
}

type TokenAnswer = { access_token?: string; expires_in?: number; refresh_token?: string; scope?: string; open_id?: string };

function tokenSet(answer: TokenAnswer, now: Date): TokenSet {
  if (!answer.access_token) throw new SocialApiError('rejected', 'no token');
  return {
    accessToken: answer.access_token,
    refreshToken: answer.refresh_token ?? null,
    expiresAt: answer.expires_in ? new Date(now.getTime() + answer.expires_in * 1000) : null,
    scopes: answer.scope ? answer.scope.split(',') : [],
  };
}

async function user(conn: { accessToken: string }): Promise<AccountInfo> {
  const answer = await socialJson<{
    data?: { user?: { open_id?: string; display_name?: string; avatar_url?: string; username?: string; follower_count?: number } };
    error?: ApiError;
  }>(withQuery(`${TIKTOK_API.apiUrl}/user/info/`, { fields: 'open_id,display_name,avatar_url,username,follower_count' }), {
    headers: { Authorization: `Bearer ${conn.accessToken}` },
    ...read,
  });
  const u = answer.data?.user;
  if (!u?.open_id) throw new SocialApiError('rejected', answer.error?.message ?? 'no user');
  return {
    accountId: u.open_id,
    accountName: u.display_name || u.username || u.open_id,
    accountUrl: u.username ? `${TIKTOK_API.profileUrlPrefix}${u.username}` : null,
    imageUrl: u.avatar_url ?? null,
    followers: typeof u.follower_count === 'number' ? u.follower_count : null,
  };
}

/** The privacy setting to post with: the configured one if this account allows it. */
async function privacyLevel(conn: LiveConnection): Promise<string> {
  const info = await api<{ privacy_level_options?: string[] }>('/post/publish/creator_info/query/', conn, {});
  const options = info.privacy_level_options ?? [];
  if (options.includes(SOCIAL_PUBLISH.tiktokPrivacy)) return SOCIAL_PUBLISH.tiktokPrivacy;
  return options.includes('SELF_ONLY') ? 'SELF_ONLY' : (options[0] ?? 'SELF_ONLY');
}

const clip = (text: string, max: number) => [...text].slice(0, max).join('');
const limits = () => platformInfo('tiktok');

function failure(error: unknown, retryable: boolean, state?: PublishState): PublishOutcome {
  if (!(error instanceof SocialApiError)) throw error;
  const code = error.kind === 'notFound' ? 'rejected' : error.kind;
  return { kind: 'error', code, detail: error.detail, retryable: retryable && (error.kind === 'rateLimited' || error.kind === 'unavailable'), state };
}

export const tiktokConnector: SocialConnector = {
  id: 'tiktok',

  isConfigured: () => Boolean(env().key && env().secret),

  authorizeUrl(state, redirectUri) {
    return withQuery(TIKTOK_API.authorizeUrl, {
      client_key: env().key,
      scope: TIKTOK_API.scopes.join(','),
      response_type: 'code',
      redirect_uri: redirectUri,
      state,
    });
  },

  async connect(code, redirectUri) {
    const answer = await socialJson<TokenAnswer>(TIKTOK_API.tokenUrl, {
      method: 'POST',
      body: formBody({ client_key: env().key, client_secret: env().secret, code, grant_type: 'authorization_code', redirect_uri: redirectUri }),
      ...read,
    });
    const tokens = tokenSet(answer, new Date());
    return { kind: 'account', tokens, account: await user(tokens) };
  },

  async refresh(conn, now) {
    if (!conn.refreshToken || !conn.tokenExpiresAt) return null;
    if (conn.tokenExpiresAt.getTime() - now.getTime() > TOKEN_REFRESH_MARGIN_SECONDS * 1000) return null;
    const answer = await socialJson<TokenAnswer>(TIKTOK_API.tokenUrl, {
      method: 'POST',
      body: formBody({ client_key: env().key, client_secret: env().secret, grant_type: 'refresh_token', refresh_token: conn.refreshToken }),
      ...read,
    });
    return tokenSet(answer, now);
  },

  account: (conn) => user(conn),

  async publish(conn, input, state) {
    // Started earlier: check on it.
    const publishId = typeof state?.publishId === 'string' ? state.publishId : null;
    if (publishId) {
      let status: { status?: string; fail_reason?: string; publicaly_available_post_id?: (string | number)[] };
      try {
        status = await api('/post/publish/status/fetch/', conn, { publish_id: publishId });
      } catch (error) {
        return failure(error, true, { publishId });
      }
      if (status.status === 'PUBLISH_COMPLETE') {
        const postId = status.publicaly_available_post_id?.[0];
        const url = postId !== undefined && conn.accountUrl ? `${conn.accountUrl}/video/${postId}` : null;
        return { kind: 'done', externalId: postId !== undefined ? String(postId) : publishId, url };
      }
      if (status.status === 'FAILED') return { kind: 'error', code: 'rejected', detail: status.fail_reason ?? status.status, retryable: false };
      return { kind: 'pending', state: { publishId } };
    }

    let privacy: string;
    try {
      privacy = await privacyLevel(conn);
    } catch (error) {
      return failure(error, true);
    }

    if (input.format === 'video') {
      const video = input.media[0]!;
      const file = await video.open();
      if (!file) return { kind: 'error', code: 'mediaMissing', retryable: false };
      if (file.sizeBytes > SOCIAL_PUBLISH.tiktokMaxUploadBytes) {
        await file.stream.cancel().catch(() => undefined);
        return { kind: 'error', code: 'rejected', detail: 'videoTooBig', retryable: false };
      }
      let init: { publish_id?: string; upload_url?: string };
      try {
        init = await api('/post/publish/video/init/', conn, {
          post_info: { title: clip(input.body, limits().captionMax), privacy_level: privacy, disable_comment: false, disable_duet: false, disable_stitch: false },
          source_info: { source: 'FILE_UPLOAD', video_size: file.sizeBytes, chunk_size: file.sizeBytes, total_chunk_count: 1 },
        });
      } catch (error) {
        await file.stream.cancel().catch(() => undefined);
        return failure(error, true);
      }
      if (!init.publish_id || !init.upload_url) {
        await file.stream.cancel().catch(() => undefined);
        return { kind: 'error', code: 'unavailable', retryable: true };
      }
      try {
        await socialRequest(init.upload_url, {
          method: 'PUT',
          headers: {
            'Content-Type': video.contentType,
            'Content-Length': String(file.sizeBytes),
            'Content-Range': `bytes 0-${file.sizeBytes - 1}/${file.sizeBytes}`,
          },
          body: file.stream,
          duplex: 'half',
          timeoutMs: SOCIAL_PUBLISH.uploadTimeoutMs,
          ...read,
        } as Parameters<typeof socialRequest>[1]);
      } catch (error) {
        return failure(error, false);
      }
      return { kind: 'pending', state: { publishId: init.publish_id } };
    }

    // Photos (one or several): TikTok downloads them from our links.
    try {
      const init = await api<{ publish_id?: string }>('/post/publish/content/init/', conn, {
        post_info: {
          title: clip(input.title ?? '', limits().titleMax),
          description: clip(input.body, limits().captionMax),
          privacy_level: privacy,
          disable_comment: false,
          auto_add_music: true,
        },
        source_info: { source: 'PULL_FROM_URL', photo_cover_index: 0, photo_images: input.media.map((m) => m.url) },
        post_mode: 'DIRECT_POST',
        media_type: 'PHOTO',
      });
      if (!init.publish_id) return { kind: 'error', code: 'unavailable', retryable: false };
      return { kind: 'pending', state: { publishId: init.publish_id } };
    } catch (error) {
      return failure(error, false);
    }
  },

  async metrics(conn, externalIds) {
    const out = new Map<string, MetricValues>();
    for (let i = 0; i < externalIds.length; i += TIKTOK_API.statsBatch) {
      const ids = externalIds.slice(i, i + TIKTOK_API.statsBatch);
      const data = await api<{ videos?: { id: string; view_count?: number; like_count?: number; comment_count?: number; share_count?: number }[] }>(
        '/video/query/',
        conn,
        { filters: { video_ids: ids } },
        { fields: 'id,view_count,like_count,comment_count,share_count' },
      );
      for (const v of data.videos ?? []) {
        out.set(String(v.id), {
          views: v.view_count ?? null,
          likes: v.like_count ?? null,
          comments: v.comment_count ?? null,
          shares: v.share_count ?? null,
          saves: null,
        });
      }
    }
    return out;
  },

  async revoke(conn) {
    await socialRequest(TIKTOK_API.revokeUrl, {
      method: 'POST',
      body: formBody({ client_key: env().key, client_secret: env().secret, token: conn.accessToken }),
      ...read,
    }).catch(() => undefined);
  },
};

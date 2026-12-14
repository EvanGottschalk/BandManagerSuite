import { INSTAGRAM_API } from '@config/social';
import type { MetricValues } from '@/lib/social/analytics';
import { isVideo } from '@/lib/social/posts';
import { SocialApiError, formBody, socialJson, withQuery } from '../http';
import { insightValues, readMetaError } from './meta';
import type { AccountInfo, LiveConnection, PublishOutcome, PublishState, SocialConnector, TokenSet } from './types';

// Instagram through the "Instagram API with Instagram Login" (Business and Creator accounts; no
// Facebook Page needed). Publishing is two steps: create a media container (Instagram downloads
// the file from our link), wait until it's processed, then publish it.

const DAY_MS = 24 * 60 * 60 * 1000;
const LONG_LIVED_DAYS = INSTAGRAM_API.tokenDays;
const INSIGHT_METRICS = 'views,likes,comments,shares,saved';

const env = () => ({ id: process.env.INSTAGRAM_APP_ID ?? '', secret: process.env.INSTAGRAM_APP_SECRET ?? '' });
const read = { readError: readMetaError };

type TokenAnswer = { access_token?: string; user_id?: string | number; permissions?: string | string[]; expires_in?: number };

async function profile(accessToken: string): Promise<AccountInfo> {
  const me = await socialJson<{
    id?: string;
    user_id?: string | number;
    username?: string;
    name?: string;
    profile_picture_url?: string;
    followers_count?: number;
  }>(withQuery(`${INSTAGRAM_API.graphUrl}/me`, { fields: 'user_id,username,name,profile_picture_url,followers_count', access_token: accessToken }), read);
  const accountId = String(me.user_id ?? me.id ?? '');
  if (!accountId) throw new SocialApiError('rejected', 'no account');
  return {
    accountId,
    accountName: me.username ?? me.name ?? accountId,
    accountUrl: me.username ? `${INSTAGRAM_API.profileUrlPrefix}${me.username}` : null,
    imageUrl: me.profile_picture_url ?? null,
    followers: typeof me.followers_count === 'number' ? me.followers_count : null,
  };
}

function tokenSet(token: string, expiresIn: number | undefined, scopes: string[], now: Date): TokenSet {
  return {
    accessToken: token,
    refreshToken: null,
    expiresAt: new Date(now.getTime() + (expiresIn ?? LONG_LIVED_DAYS * 24 * 60 * 60) * 1000),
    scopes,
  };
}

const graph = (path: string) => `${INSTAGRAM_API.graphUrl}/${path}`;

async function createContainer(conn: LiveConnection, params: Record<string, string>): Promise<string> {
  const answer = await socialJson<{ id?: string }>(graph(`${conn.accountId}/media`), {
    method: 'POST',
    body: formBody({ ...params, access_token: conn.accessToken }),
    ...read,
  });
  if (!answer.id) throw new SocialApiError('rejected', 'no container id');
  return answer.id;
}

async function containerStatus(conn: LiveConnection, id: string): Promise<string> {
  const answer = await socialJson<{ status_code?: string; status?: string }>(
    withQuery(graph(id), { fields: 'status_code,status', access_token: conn.accessToken }),
    read,
  );
  return answer.status_code ?? 'IN_PROGRESS';
}

/** A temporary error before anything is published can be retried; anything else stops. */
function failed(error: unknown, state?: PublishState): PublishOutcome {
  if (error instanceof SocialApiError) {
    const retryable = error.kind === 'rateLimited' || error.kind === 'unavailable';
    return { kind: 'error', code: error.kind === 'notFound' ? 'rejected' : error.kind, detail: error.detail, retryable, state };
  }
  throw error;
}

export const instagramConnector: SocialConnector = {
  id: 'instagram',

  isConfigured: () => Boolean(env().id && env().secret),

  authorizeUrl(state, redirectUri) {
    return withQuery(INSTAGRAM_API.authorizeUrl, {
      client_id: env().id,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: INSTAGRAM_API.scopes.join(','),
      state,
    });
  },

  async connect(code, redirectUri) {
    const now = new Date();
    const short = await socialJson<TokenAnswer & { data?: TokenAnswer[] }>(INSTAGRAM_API.tokenUrl, {
      method: 'POST',
      body: formBody({
        client_id: env().id,
        client_secret: env().secret,
        grant_type: 'authorization_code',
        redirect_uri: redirectUri,
        code: code.replace(/#_$/, ''),
      }),
      ...read,
    });
    const first = short.data?.[0] ?? short;
    if (!first.access_token) throw new SocialApiError('rejected', 'no token');
    const scopes = Array.isArray(first.permissions) ? first.permissions : (first.permissions ?? '').split(',').filter(Boolean);
    const long = await socialJson<TokenAnswer>(
      withQuery(INSTAGRAM_API.longLivedUrl, { grant_type: 'ig_exchange_token', client_secret: env().secret, access_token: first.access_token }),
      read,
    );
    if (!long.access_token) throw new SocialApiError('rejected', 'no long-lived token');
    return { kind: 'account', tokens: tokenSet(long.access_token, long.expires_in, scopes, now), account: await profile(long.access_token) };
  },

  // Long-lived tokens last 60 days and can be renewed once they're a day old.
  async refresh(conn, now) {
    if (!conn.tokenExpiresAt) return null;
    const left = conn.tokenExpiresAt.getTime() - now.getTime();
    if (left > (LONG_LIVED_DAYS - INSTAGRAM_API.refreshAfterDays) * DAY_MS) return null;
    const answer = await socialJson<TokenAnswer>(
      withQuery(INSTAGRAM_API.refreshUrl, { grant_type: 'ig_refresh_token', access_token: conn.accessToken }),
      read,
    );
    if (!answer.access_token) return null;
    return tokenSet(answer.access_token, answer.expires_in, [], now);
  },

  account: (conn) => profile(conn.accessToken),

  async publish(conn, input, state) {
    // Step 1: containers (carousel items first, then the carousel).
    let containerId = typeof state?.containerId === 'string' ? state.containerId : null;
    let children = Array.isArray(state?.children) ? state.children : null;
    try {
      if (!containerId && input.format === 'carousel') {
        if (!children) {
          children = [];
          for (const m of input.media) {
            const params: Record<string, string> = isVideo(m.kind)
              ? { media_type: 'VIDEO', video_url: m.url, is_carousel_item: 'true' }
              : { image_url: m.url, is_carousel_item: 'true' };
            children.push(await createContainer(conn, params));
          }
        }
        for (const child of children) {
          const status = await containerStatus(conn, child);
          if (status === 'ERROR' || status === 'EXPIRED') return { kind: 'error', code: 'rejected', detail: status, retryable: false };
          if (status !== 'FINISHED') return { kind: 'pending', state: { children } };
        }
        containerId = await createContainer(conn, { media_type: 'CAROUSEL', children: children.join(','), caption: input.body });
      } else if (!containerId) {
        const media = input.media[0];
        if (!media) return { kind: 'error', code: 'rejected', detail: 'media', retryable: false };
        containerId = await createContainer(
          conn,
          isVideo(media.kind)
            ? { media_type: 'REELS', video_url: media.url, caption: input.body, share_to_feed: 'true' }
            : { image_url: media.url, caption: input.body },
        );
      }

      // Step 2: wait for processing.
      const status = await containerStatus(conn, containerId);
      if (status === 'ERROR' || status === 'EXPIRED') return { kind: 'error', code: 'rejected', detail: status, retryable: false };
      if (status !== 'FINISHED') return { kind: 'pending', state: { containerId } };
    } catch (error) {
      return failed(error, containerId ? { containerId } : children ? { children } : undefined);
    }

    // Step 3: publish. If this call times out the post may be live, so it's never retried blindly.
    let mediaId: string;
    try {
      const answer = await socialJson<{ id?: string }>(graph(`${conn.accountId}/media_publish`), {
        method: 'POST',
        body: formBody({ creation_id: containerId, access_token: conn.accessToken }),
        ...read,
      });
      if (!answer.id) return { kind: 'error', code: 'unavailable', retryable: false };
      mediaId = answer.id;
    } catch (error) {
      if (!(error instanceof SocialApiError)) throw error;
      // A timeout or server error here may still have published the post, so only a rate limit is retried.
      const retryable = error.kind === 'rateLimited';
      const code = error.kind === 'notFound' ? 'rejected' : error.kind;
      return { kind: 'error', code, detail: error.detail, retryable, state: retryable ? { containerId } : undefined };
    }
    const link = await socialJson<{ permalink?: string }>(withQuery(graph(mediaId), { fields: 'permalink', access_token: conn.accessToken }), read).catch(
      () => ({ permalink: undefined }),
    );
    return { kind: 'done', externalId: mediaId, url: link.permalink ?? null };
  },

  async metrics(conn, externalIds) {
    const out = new Map<string, MetricValues>();
    for (const id of externalIds) {
      try {
        const values = insightValues(
          await socialJson(withQuery(graph(`${id}/insights`), { metric: INSIGHT_METRICS, access_token: conn.accessToken }), read),
        );
        out.set(id, {
          views: values.get('views') ?? null,
          likes: values.get('likes') ?? null,
          comments: values.get('comments') ?? null,
          shares: values.get('shares') ?? null,
          saves: values.get('saved') ?? null,
        });
      } catch (error) {
        if (error instanceof SocialApiError && error.kind === 'auth') throw error;
        // Insights aren't available for some posts (e.g. made before the account went professional).
        const basic = await socialJson<{ like_count?: number; comments_count?: number }>(
          withQuery(graph(id), { fields: 'like_count,comments_count', access_token: conn.accessToken }),
          read,
        ).catch(() => null);
        if (basic) out.set(id, { views: null, likes: basic.like_count ?? null, comments: basic.comments_count ?? null, shares: null, saves: null });
      }
    }
    return out;
  },

  // Instagram Login has no token revocation endpoint; the band removes the app in Instagram's settings.
  async revoke() {},
};

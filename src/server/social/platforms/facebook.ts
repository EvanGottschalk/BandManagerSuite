import { FACEBOOK_API, SOCIAL_PAGES_MAX } from '@config/social';
import type { MetricValues } from '@/lib/social/analytics';
import { isVideo } from '@/lib/social/posts';
import { SocialApiError, formBody, socialJson, withQuery } from '../http';
import { readMetaError } from './meta';
import type { AccountInfo, PublishOutcome, SocialConnector, TokenSet } from './types';

// Facebook Pages (Facebook Login). The band signs in, picks one of the Pages they manage, and the
// app keeps that Page's token (Page tokens made from a long-lived user token don't expire).

const env = () => ({ id: process.env.META_APP_ID ?? '', secret: process.env.META_APP_SECRET ?? '' });
const read = { readError: readMetaError };
const graph = (path: string) => `${FACEBOOK_API.graphUrl}/${path}`;

type Page = {
  id?: string;
  name?: string;
  access_token?: string;
  link?: string;
  followers_count?: number;
  fan_count?: number;
  picture?: { data?: { url?: string } };
};

function pageAccount(page: Page): AccountInfo {
  const id = page.id ?? '';
  return {
    accountId: id,
    accountName: page.name ?? id,
    accountUrl: page.link ?? (id ? `${FACEBOOK_API.pageUrlPrefix}${id}` : null),
    imageUrl: page.picture?.data?.url ?? null,
    followers: page.followers_count ?? page.fan_count ?? null,
  };
}

const PAGE_FIELDS = 'id,name,access_token,link,followers_count,fan_count,picture{url}';

export const facebookConnector: SocialConnector = {
  id: 'facebook',

  isConfigured: () => Boolean(env().id && env().secret),

  authorizeUrl(state, redirectUri) {
    return withQuery(FACEBOOK_API.authorizeUrl, {
      client_id: env().id,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: FACEBOOK_API.scopes.join(','),
      state,
    });
  },

  async connect(code, redirectUri) {
    const short = await socialJson<{ access_token?: string }>(
      withQuery(graph('oauth/access_token'), { client_id: env().id, client_secret: env().secret, redirect_uri: redirectUri, code }),
      read,
    );
    if (!short.access_token) throw new SocialApiError('rejected', 'no token');
    const long = await socialJson<{ access_token?: string }>(
      withQuery(graph('oauth/access_token'), {
        grant_type: 'fb_exchange_token',
        client_id: env().id,
        client_secret: env().secret,
        fb_exchange_token: short.access_token,
      }),
      read,
    );
    const userToken = long.access_token ?? short.access_token;
    const pages = await socialJson<{ data?: Page[] }>(
      withQuery(graph('me/accounts'), { fields: PAGE_FIELDS, limit: SOCIAL_PAGES_MAX, access_token: userToken }),
      read,
    );
    const options = (pages.data ?? [])
      .filter((p) => p.id && p.access_token)
      .map((p) => ({ tokens: { accessToken: p.access_token!, refreshToken: null, expiresAt: null, scopes: [...FACEBOOK_API.scopes] } as TokenSet, account: pageAccount(p) }));
    if (options.length === 0) throw new SocialApiError('rejected', 'noPages');
    return options.length === 1 ? { kind: 'account', ...options[0]! } : { kind: 'choose', options };
  },

  async refresh() {
    return null;
  },

  async account(conn) {
    return pageAccount(await socialJson<Page>(withQuery(graph(conn.accountId), { fields: PAGE_FIELDS.replace('access_token,', ''), access_token: conn.accessToken }), read));
  },

  // One request each; a timeout may still have posted, so only rejections before posting are retried.
  async publish(conn, input) {
    const media = input.media[0];
    let answer: { id?: string; post_id?: string };
    try {
      if (!media) {
        answer = await socialJson(graph(`${conn.accountId}/feed`), { method: 'POST', body: formBody({ message: input.body, access_token: conn.accessToken }), ...read });
      } else if (isVideo(media.kind)) {
        answer = await socialJson(graph(`${conn.accountId}/videos`), {
          method: 'POST',
          body: formBody({ file_url: media.url, description: input.body, ...(input.title ? { title: input.title } : {}), access_token: conn.accessToken }),
          ...read,
        });
      } else {
        answer = await socialJson(graph(`${conn.accountId}/photos`), {
          method: 'POST',
          body: formBody({ url: media.url, message: input.body, access_token: conn.accessToken }),
          ...read,
        });
      }
    } catch (error) {
      if (!(error instanceof SocialApiError)) throw error;
      const code = error.kind === 'notFound' ? 'rejected' : error.kind;
      return { kind: 'error', code, detail: error.detail, retryable: error.kind === 'rateLimited' } satisfies PublishOutcome;
    }
    const externalId = answer.post_id ?? answer.id;
    if (!externalId) return { kind: 'error', code: 'unavailable', retryable: false };
    const link = await socialJson<{ permalink_url?: string }>(withQuery(graph(externalId), { fields: 'permalink_url', access_token: conn.accessToken }), read).catch(
      () => ({ permalink_url: undefined }),
    );
    return { kind: 'done', externalId, url: link.permalink_url ?? null };
  },

  async metrics(conn, externalIds) {
    const out = new Map<string, MetricValues>();
    for (const id of externalIds) {
      const post = await socialJson<{
        reactions?: { summary?: { total_count?: number } };
        comments?: { summary?: { total_count?: number } };
        shares?: { count?: number };
      }>(
        withQuery(graph(id), {
          fields: 'reactions.summary(total_count).limit(0),comments.summary(total_count).limit(0),shares',
          access_token: conn.accessToken,
        }),
        read,
      ).catch((error: unknown) => {
        if (error instanceof SocialApiError && error.kind === 'auth') throw error;
        return null; // Deleted posts, or videos without these fields
      });
      if (!post) continue;
      out.set(id, {
        views: null, // Page post view counts need extra Page Insights access; not read for now
        likes: post.reactions?.summary?.total_count ?? null,
        comments: post.comments?.summary?.total_count ?? null,
        shares: post.shares?.count ?? 0,
        saves: null,
      });
    }
    return out;
  },

  // Page tokens can't be revoked on their own; the band removes the app in Facebook's settings.
  async revoke() {},
};

import { NextResponse, type NextRequest } from 'next/server';
import { AUTH_ROUTES } from '@config/auth';
import {
  SOCIAL_CALLBACK_ROUTE,
  SOCIAL_CONNECTION_PARAMS,
  SOCIAL_CONNECTIONS_ROUTE,
  SOCIAL_OAUTH_COOKIE,
  SOCIAL_PAGES_COOKIE,
  SOCIAL_PLATFORM_IDS,
} from '@config/social';
import { getCurrentUser } from '@/server/auth/session';
import { saveConnection } from '@/server/social/connections';
import { SocialApiError } from '@/server/social/http';
import { appUrl, checkOAuthState, redirectUriFor } from '@/server/social/oauth';
import { pagesCookieOptions, sealPendingPages } from '@/server/social/pages';
import { connectorFor } from '@/server/social/platforms';

const HTTP_NOT_FOUND = 404;
const KNOWN_DETAILS = new Set(['noPages', 'noChannel']);

/** Where a platform sends the user back after sign-in. Saves the account, then returns to Connections. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ platform: string }> }) {
  const { platform } = await params;
  if (!(SOCIAL_PLATFORM_IDS as readonly string[]).includes(platform)) return new NextResponse(null, { status: HTTP_NOT_FOUND });
  const id = platform as (typeof SOCIAL_PLATFORM_IDS)[number];
  const back = (param: string, value: string) => {
    const response = NextResponse.redirect(`${appUrl()}${SOCIAL_CONNECTIONS_ROUTE}?${param}=${encodeURIComponent(value)}`);
    response.cookies.set(SOCIAL_OAUTH_COOKIE, '', { path: SOCIAL_CALLBACK_ROUTE, maxAge: 0 });
    return response;
  };

  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(new URL(AUTH_ROUTES.signIn, request.url));
  const query = request.nextUrl.searchParams;
  const state = checkOAuthState(request.cookies.get(SOCIAL_OAUTH_COOKIE)?.value, id, query.get('state'), user.id);
  if (!state) return back(SOCIAL_CONNECTION_PARAMS.error, 'state');
  const code = query.get('code');
  if (query.get('error') || !code) return back(SOCIAL_CONNECTION_PARAMS.error, 'denied');

  try {
    const result = await connectorFor(id)!.connect(code, redirectUriFor(id));
    if (result.kind === 'account') {
      await saveConnection(state.bandId, user.id, id, result.tokens, result.account);
      return back(SOCIAL_CONNECTION_PARAMS.connected, id);
    }
    const response = back(SOCIAL_CONNECTION_PARAMS.pick, id);
    response.cookies.set(
      SOCIAL_PAGES_COOKIE,
      sealPendingPages({
        bandId: state.bandId,
        userId: user.id,
        pages: result.options.map((o) => ({ id: o.account.accountId, name: o.account.accountName, token: o.tokens.accessToken })),
      }),
      pagesCookieOptions,
    );
    return response;
  } catch (error) {
    if (error instanceof SocialApiError && KNOWN_DETAILS.has(error.detail)) return back(SOCIAL_CONNECTION_PARAMS.error, error.detail);
    console.error(`[social] connecting ${id} failed`, error);
    return back(SOCIAL_CONNECTION_PARAMS.error, 'failed');
  }
}

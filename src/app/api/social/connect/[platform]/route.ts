import { NextResponse, type NextRequest } from 'next/server';
import { AUTH_ROUTES } from '@config/auth';
import {
  SOCIAL_CALLBACK_ROUTE,
  SOCIAL_CONNECTION_PARAMS,
  SOCIAL_CONNECTIONS_ROUTE,
  SOCIAL_OAUTH_COOKIE,
  SOCIAL_OAUTH_COOKIE_MAX_AGE_SECONDS,
  SOCIAL_PLATFORM_IDS,
  type SocialPlatformId,
} from '@config/social';
import { BandAccessError, requireBandAccess } from '@/server/auth/access';
import { getCurrentUser } from '@/server/auth/session';
import { canConnect } from '@/server/social/connections';
import { appUrl, newOAuthState, redirectUriFor } from '@/server/social/oauth';
import { connectorFor } from '@/server/social/platforms';

const HTTP = { notFound: 404, forbidden: 403 } as const;

/** Starts connecting a platform: /api/social/connect/<platform>?bandId=<id> → the platform's sign-in. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ platform: string }> }) {
  const { platform } = await params;
  if (!(SOCIAL_PLATFORM_IDS as readonly string[]).includes(platform)) return new NextResponse(null, { status: HTTP.notFound });
  const id = platform as SocialPlatformId;

  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(new URL(AUTH_ROUTES.signIn, request.url));
  const bandId = request.nextUrl.searchParams.get('bandId') ?? '';
  try {
    await requireBandAccess(user.id, bandId, 'member');
  } catch (error) {
    if (error instanceof BandAccessError) return new NextResponse(null, { status: HTTP.forbidden });
    throw error;
  }

  if (!canConnect(id)) {
    return NextResponse.redirect(`${appUrl()}${SOCIAL_CONNECTIONS_ROUTE}?${SOCIAL_CONNECTION_PARAMS.error}=notConfigured`);
  }
  const { state, cookie } = newOAuthState(id, bandId, user.id, SOCIAL_OAUTH_COOKIE_MAX_AGE_SECONDS);
  const response = NextResponse.redirect(connectorFor(id)!.authorizeUrl(state, redirectUriFor(id)));
  response.cookies.set(SOCIAL_OAUTH_COOKIE, cookie, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax', // Sent on the platform's redirect back (a top-level GET)
    path: SOCIAL_CALLBACK_ROUTE,
    maxAge: SOCIAL_OAUTH_COOKIE_MAX_AGE_SECONDS,
  });
  return response;
}

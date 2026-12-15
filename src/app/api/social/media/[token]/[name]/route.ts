import { SOCIAL_MEDIA_LINK_TTL_SECONDS } from '@config/social';
import { openMediaLink } from '@/server/social/oauth';
import { getStorage } from '@/server/storage';

const HTTP_NOT_FOUND = 404;

/**
 * A media file for a platform to download while publishing (Instagram, Facebook, TikTok photos).
 * No sign-in: the link itself is the permission (encrypted, tied to one file, and short-lived).
 */
export async function GET(_request: Request, { params }: { params: Promise<{ token: string; name: string }> }) {
  const { token } = await params;
  const link = openMediaLink(token);
  const storage = getStorage();
  if (!link || !storage) return new Response(null, { status: HTTP_NOT_FOUND });
  const file = await storage.openRead(link.storageKey);
  if (!file) return new Response(null, { status: HTTP_NOT_FOUND });
  return new Response(file.stream, {
    headers: {
      'Content-Type': link.contentType,
      'Content-Length': String(file.sizeBytes),
      'Cache-Control': `private, max-age=${SOCIAL_MEDIA_LINK_TTL_SECONDS}`,
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

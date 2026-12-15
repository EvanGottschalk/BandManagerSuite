import { NextResponse, type NextRequest } from 'next/server';
import { AUTH_ROUTES } from '@config/auth';
import { EXPORT_FILES, type ExportFileId } from '@config/settings';
import { BandAccessError, requireBandAccess } from '@/server/auth/access';
import { getCurrentUser } from '@/server/auth/session';
import { prisma } from '@/server/db/client';
import { buildExport } from '@/server/settings/export';

const HTTP = { notFound: 404, forbidden: 403 } as const;

/** Settings → Data downloads: /api/export?bandId=<id>&file=<all|transactions|...>. Members and owners. */
export async function GET(request: NextRequest) {
  const file = request.nextUrl.searchParams.get('file') ?? '';
  if (!EXPORT_FILES.some((f) => f.id === file)) return new NextResponse(null, { status: HTTP.notFound });

  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(new URL(AUTH_ROUTES.signIn, request.url));
  const bandId = request.nextUrl.searchParams.get('bandId') ?? '';
  try {
    await requireBandAccess(user.id, bandId, 'member');
  } catch (error) {
    if (error instanceof BandAccessError) return new NextResponse(null, { status: HTTP.forbidden });
    throw error;
  }

  const band = await prisma.band.findUniqueOrThrow({ where: { id: bandId }, select: { name: true } });
  const out = await buildExport(bandId, band.name, file as ExportFileId);
  return new NextResponse(out.body, {
    headers: {
      'Content-Type': out.contentType,
      'Content-Disposition': `attachment; filename="${out.fileName}"`,
      'Cache-Control': 'no-store',
    },
  });
}

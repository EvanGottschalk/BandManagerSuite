import { cache } from 'react';
import { EPK_MAX_PHOTOS } from '@config/band_profile';
import type { MediaAsset, MediaKind } from '@/generated/prisma/client';
import { computeCompleteness } from '@/lib/profile/completeness';
import { readProfileLinks } from '@/lib/profile/links';
import { prisma } from '@/server/db/client';
import { getStorage } from '@/server/storage';

/** A media asset as the UI needs it (serializable, with signed view/download URLs). */
export type MediaItem = {
  id: string;
  kind: MediaKind;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  caption: string | null;
  tags: string[];
  inEpk: boolean;
  viewUrl: string | null;
  downloadUrl: string | null;
};

async function toMediaItems(assets: MediaAsset[]): Promise<MediaItem[]> {
  const storage = getStorage();
  return Promise.all(
    assets.map(async (a) => ({
      id: a.id,
      kind: a.kind,
      fileName: a.fileName,
      contentType: a.contentType,
      sizeBytes: a.sizeBytes,
      caption: a.caption,
      tags: a.tags,
      inEpk: a.inEpk,
      viewUrl: storage ? await storage.getDownloadUrl(a.storageKey, { contentType: a.contentType }) : null,
      downloadUrl: storage
        ? await storage.getDownloadUrl(a.storageKey, { contentType: a.contentType, downloadName: a.fileName })
        : null,
    })),
  );
}

const LINEUP_ORDER = [{ sortOrder: 'asc' as const }, { createdAt: 'asc' as const }];

/** Everything the Band Profile tabs show, plus the completeness score. Cached per request. */
export const getProfileData = cache(async (bandId: string) => {
  const [band, lineup, kindCounts] = await Promise.all([
    prisma.band.findUniqueOrThrow({ where: { id: bandId }, include: { profile: true } }),
    prisma.bandMember.findMany({ where: { bandId }, orderBy: LINEUP_ORDER }),
    prisma.mediaAsset.groupBy({ by: ['kind'], where: { bandId, status: 'ready' }, _count: true }),
  ]);

  const profile = band.profile;
  const links = readProfileLinks(profile?.links);
  const countOf = (kind: MediaKind) => kindCounts.find((k) => k.kind === kind)?._count ?? 0;

  const completeness = computeCompleteness({
    tagline: profile?.tagline ?? null,
    bioShort: profile?.bioShort ?? null,
    bioLong: profile?.bioLong ?? null,
    genres: profile?.genres ?? [],
    location: profile?.location ?? null,
    influences: profile?.influences ?? null,
    goals: profile?.goals ?? null,
    contactEmail: profile?.contactEmail ?? null,
    links,
    memberCount: lineup.length,
    photoCount: countOf('photo'),
    logoCount: countOf('logo'),
  });

  return { band, profile, links, lineup, completeness };
});

/** Ready media for the library, newest first. */
export async function listMedia(bandId: string): Promise<MediaItem[]> {
  const assets = await prisma.mediaAsset.findMany({
    where: { bandId, status: 'ready' },
    orderBy: { createdAt: 'desc' },
  });
  return toMediaItems(assets);
}

/** The public EPK for a band slug, or null if it doesn't exist or isn't published. */
export const getPublicEpk = cache(async (slug: string) => {
  const band = await prisma.band.findUnique({ where: { slug }, include: { profile: true } });
  if (!band?.profile?.epkPublished) return null;

  const [lineup, assets] = await Promise.all([
    prisma.bandMember.findMany({ where: { bandId: band.id }, orderBy: LINEUP_ORDER }),
    prisma.mediaAsset.findMany({
      where: { bandId: band.id, status: 'ready', inEpk: true },
      orderBy: { createdAt: 'desc' },
    }),
  ]);
  const media = await toMediaItems(assets);

  return {
    band,
    profile: band.profile,
    links: readProfileLinks(band.profile.links),
    lineup,
    logo: media.find((m) => m.kind === 'logo') ?? null,
    photos: media.filter((m) => m.kind === 'photo').slice(0, EPK_MAX_PHOTOS),
    media,
  };
});

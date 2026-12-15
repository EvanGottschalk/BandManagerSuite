import { EXPORT_COLUMNS } from '@config/copy';
import { EXPORT_CONTENT_TYPES, EXPORT_FILES, EXPORT_FORMAT_VERSION, type ExportFileId } from '@config/settings';
import { slugify } from '@/lib/slug';
import { toCsv } from '@/lib/settings';
import { gigName } from '@/lib/gigs/gigs';
import { prisma } from '@/server/db/client';

// Settings → Data: the band's data as one JSON file, or spreadsheet-friendly CSVs.
// Never included: platform sign-in tokens, invite tokens, and the media files themselves
// (their names and captions are; the files download from the Media library).

export type ExportFile = { body: string; fileName: string; contentType: string };

const day = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : null);
const num = (d: { toString(): string } | null | undefined) => (d === null || d === undefined ? null : Number(d.toString()));

async function everything(bandId: string) {
  const [band, rest] = await Promise.all([
    prisma.band.findUniqueOrThrow({
      where: { id: bandId },
      select: {
        name: true,
        slug: true,
        aiTone: true,
        aiVoiceNotes: true,
        aiMonthlyBudget: true,
        createdAt: true,
        profile: true,
        lineup: { orderBy: { sortOrder: 'asc' } },
        media: { where: { status: 'ready' }, select: { id: true, kind: true, fileName: true, contentType: true, sizeBytes: true, caption: true, tags: true, inEpk: true, createdAt: true } },
        memberships: { select: { role: true, createdAt: true, user: { select: { name: true, email: true } } } },
      },
    }),
    Promise.all([
      prisma.release.findMany({ where: { bandId }, include: { tracks: { orderBy: { position: 'asc' } } } }),
      prisma.trackStatSnapshot.findMany({ where: { bandId } }),
      prisma.platformStatSnapshot.findMany({ where: { bandId } }),
      prisma.platformConnection.findMany({
        where: { bandId },
        select: { platform: true, accountId: true, accountName: true, accountUrl: true, lastSyncedAt: true, createdAt: true },
      }),
      prisma.transaction.findMany({ where: { bandId }, orderBy: { date: 'asc' } }),
      prisma.projection.findMany({ where: { bandId } }),
      prisma.venue.findMany({ where: { bandId } }),
      prisma.contact.findMany({ where: { bandId } }),
      prisma.gig.findMany({ where: { bandId }, orderBy: { date: 'asc' } }),
      prisma.campaign.findMany({ where: { bandId }, include: { threads: { include: { messages: true } } } }),
      prisma.socialPost.findMany({
        where: { bandId },
        omit: { publishState: true, lockedUntil: true },
        include: { metrics: true },
      }),
      prisma.managerNote.findMany({ where: { bandId } }),
      prisma.chatThread.findMany({ where: { bandId }, include: { messages: { orderBy: { createdAt: 'asc' } } } }),
    ]),
  ]);
  const [releases, trackStats, platformStats, connections, transactions, projections, venues, contacts, gigs, campaigns, socialPosts, notes, chats] = rest;
  return {
    format: EXPORT_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    band,
    releases,
    trackStats,
    platformStats,
    connections,
    transactions,
    projections,
    venues,
    contacts,
    gigs,
    campaigns,
    socialPosts,
    managerNotes: notes,
    chats,
  };
}

async function csvFor(bandId: string, file: Exclude<ExportFileId, 'all'>): Promise<string> {
  const C = EXPORT_COLUMNS;
  switch (file) {
    case 'transactions': {
      const rows = await prisma.transaction.findMany({ where: { bandId }, orderBy: { date: 'asc' } });
      return toCsv(rows, [
        { header: C.date, value: (r) => day(r.date) },
        { header: C.kind, value: (r) => r.kind },
        { header: C.category, value: (r) => r.category },
        { header: C.description, value: (r) => r.description },
        { header: C.payee, value: (r) => r.payee },
        { header: C.amount, value: (r) => num(r.amount) },
        { header: C.currency, value: (r) => r.currency },
        { header: C.baseAmount, value: (r) => num(r.baseAmount) },
        { header: C.source, value: (r) => r.source },
        { header: C.notes, value: (r) => r.notes },
      ]);
    }
    case 'contacts': {
      const rows = await prisma.contact.findMany({ where: { bandId }, orderBy: { name: 'asc' } });
      return toCsv(rows, [
        { header: C.name, value: (r) => r.name },
        { header: C.organization, value: (r) => r.organization },
        { header: C.type, value: (r) => r.type },
        { header: C.email, value: (r) => r.email },
        { header: C.phone, value: (r) => r.phone },
        { header: C.website, value: (r) => r.website },
        { header: C.location, value: (r) => r.location },
        { header: C.genres, value: (r) => r.genres.join('; ') },
        { header: C.tags, value: (r) => r.tags.join('; ') },
        { header: C.optedOut, value: (r) => r.optedOut },
        { header: C.notes, value: (r) => r.notes },
      ]);
    }
    case 'gigs': {
      const rows = await prisma.gig.findMany({ where: { bandId }, orderBy: { date: 'asc' }, include: { venue: true } });
      return toCsv(rows, [
        { header: C.date, value: (r) => day(r.date) },
        { header: C.name, value: (r) => gigName({ title: r.title, venueName: r.venue?.name ?? null }) },
        { header: C.venue, value: (r) => r.venue?.name },
        { header: C.city, value: (r) => r.venue?.city },
        { header: C.status, value: (r) => r.status },
        { header: C.billing, value: (r) => r.billing },
        { header: C.deal, value: (r) => r.dealType },
        { header: C.fee, value: (r) => num(r.fee) },
        { header: C.ticketPrice, value: (r) => num(r.ticketPrice) },
        { header: C.currency, value: (r) => r.currency },
        { header: C.capacity, value: (r) => r.capacity ?? r.venue?.capacity },
        { header: C.ticketsSold, value: (r) => r.ticketsSold },
        { header: C.notes, value: (r) => r.notes },
      ]);
    }
    case 'tracks': {
      const rows = await prisma.track.findMany({
        where: { bandId },
        orderBy: [{ releaseId: 'asc' }, { position: 'asc' }],
        include: { release: true },
      });
      return toCsv(rows, [
        { header: C.release, value: (r) => r.release?.title },
        { header: C.releaseDate, value: (r) => day(r.release?.releaseDate) },
        { header: C.position, value: (r) => r.position },
        { header: C.title, value: (r) => r.title },
        { header: C.isrc, value: (r) => r.isrc },
        { header: C.durationSec, value: (r) => r.durationSec },
        { header: C.spotifyUrl, value: (r) => r.spotifyUrl },
      ]);
    }
    case 'posts': {
      const rows = await prisma.socialPost.findMany({
        where: { bandId },
        orderBy: { createdAt: 'asc' },
        include: { metrics: { orderBy: { date: 'desc' }, take: 1 } },
      });
      return toCsv(rows, [
        { header: C.platform, value: (r) => r.platform },
        { header: C.status, value: (r) => r.status },
        { header: C.scheduledFor, value: (r) => r.scheduledFor },
        { header: C.postedAt, value: (r) => r.postedAt },
        { header: C.title, value: (r) => r.title },
        { header: C.caption, value: (r) => r.body },
        { header: C.url, value: (r) => r.externalUrl },
        { header: C.views, value: (r) => r.metrics[0]?.views },
        { header: C.likes, value: (r) => r.metrics[0]?.likes },
        { header: C.comments, value: (r) => r.metrics[0]?.comments },
        { header: C.shares, value: (r) => r.metrics[0]?.shares },
      ]);
    }
  }
}

/** One export file for a band (the caller checks access). */
export async function buildExport(bandId: string, bandName: string, file: ExportFileId, now: Date = new Date()): Promise<ExportFile> {
  const info = EXPORT_FILES.find((f) => f.id === file)!;
  const stem = `${slugify(bandName) || bandId}-${file}-${day(now)}`;
  const body = file === 'all' ? JSON.stringify(await everything(bandId), null, 2) : await csvFor(bandId, file);
  return { body, fileName: `${stem}.${info.format}`, contentType: EXPORT_CONTENT_TYPES[info.format] };
}

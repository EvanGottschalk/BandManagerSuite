'use server';

import { revalidatePath } from 'next/cache';
import { VALIDATION_COPY } from '@config/copy';
import { DEFAULT_CURRENCY, MUSIC_TABS, RELEASE_FORM_LIMITS, TRACK_FORM_LIMITS } from '@config/music';
import { authorizeBand } from '@/server/auth/guard';
import { prisma } from '@/server/db/client';
import { firstErrorPerField, formString, type ActionResult } from '@/server/forms';
import {
  MANUAL_STAT_FIELDS,
  RELEASE_FORM_FIELDS,
  TRACK_FORM_FIELDS,
  manualStatSchema,
  releaseFormSchema,
  trackFormSchema,
  type ManualStatState,
  type ReleaseFormState,
  type TrackFormState,
} from '@/server/music/schema';

/** Every Music Manager page shows catalog data, so they all refresh together. */
function revalidateMusic() {
  revalidatePath(MUSIC_TABS[0].href, 'layout');
}

function formValues<F extends string>(formData: FormData, fields: readonly F[]): Record<F, string> {
  return Object.fromEntries(fields.map((f) => [f, formString(formData, f)])) as Record<F, string>;
}

/** Creates a release (no `releaseId`) or updates one. Members and owners only. */
export async function saveReleaseAction(_prev: ReleaseFormState, formData: FormData): Promise<ReleaseFormState> {
  const bandId = formString(formData, 'bandId');
  const releaseId = formString(formData, 'releaseId');
  const values = formValues(formData, RELEASE_FORM_FIELDS);

  const access = await authorizeBand(bandId, 'member');
  if (!access) return { formError: VALIDATION_COPY.notAllowed, values };

  const parsed = releaseFormSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: firstErrorPerField(parsed.error), values };

  if (releaseId) {
    const { count } = await prisma.release.updateMany({ where: { id: releaseId, bandId }, data: parsed.data });
    if (count === 0) return { formError: VALIDATION_COPY.notFound, values };
    revalidateMusic();
    return { savedAt: Date.now(), releaseId };
  }

  const count = await prisma.release.count({ where: { bandId } });
  if (count >= RELEASE_FORM_LIMITS.maxReleases) return { formError: VALIDATION_COPY.tooManyReleases, values };
  const release = await prisma.release.create({ data: { ...parsed.data, bandId } });
  revalidateMusic();
  return { savedAt: Date.now(), releaseId: release.id };
}

/** Deletes a release with its tracks and their stats. */
export async function deleteReleaseAction(bandId: string, releaseId: string): Promise<ActionResult> {
  const access = await authorizeBand(bandId, 'member');
  if (!access) return { ok: false, error: VALIDATION_COPY.notAllowed };
  await prisma.release.deleteMany({ where: { id: releaseId, bandId } });
  revalidateMusic();
  return { ok: true };
}

/** Sets the release artwork to an image in the media library, or clears it (`assetId` null). */
export async function setReleaseArtworkAction(
  bandId: string,
  releaseId: string,
  assetId: string | null,
): Promise<ActionResult> {
  const access = await authorizeBand(bandId, 'member');
  if (!access) return { ok: false, error: VALIDATION_COPY.notAllowed };

  if (assetId) {
    const asset = await prisma.mediaAsset.findFirst({
      where: { id: assetId, bandId, status: 'ready', kind: { in: ['photo', 'logo'] } },
      select: { id: true },
    });
    if (!asset) return { ok: false, error: VALIDATION_COPY.notFound };
  }
  // Clearing only drops the library image. A release synced from Spotify then shows Spotify's
  // artwork again (the sync keeps that URL up to date).
  const { count } = await prisma.release.updateMany({
    where: { id: releaseId, bandId },
    data: { artworkAssetId: assetId },
  });
  if (count === 0) return { ok: false, error: VALIDATION_COPY.notFound };
  revalidateMusic();
  return { ok: true };
}

/** Next position at the end of a release's tracklist (or the loose-track list). */
async function nextPosition(bandId: string, releaseId: string | null) {
  const last = await prisma.track.aggregate({ where: { bandId, releaseId }, _max: { position: true }, _count: true });
  return { position: (last._max.position ?? -1) + 1, count: last._count };
}

/** Adds a track (no `trackId`) or updates one. Changing `releaseId` moves it to the end of that release. */
export async function saveTrackAction(_prev: TrackFormState, formData: FormData): Promise<TrackFormState> {
  const bandId = formString(formData, 'bandId');
  const trackId = formString(formData, 'trackId');
  const values = formValues(formData, TRACK_FORM_FIELDS);

  const access = await authorizeBand(bandId, 'member');
  if (!access) return { formError: VALIDATION_COPY.notAllowed, values };

  const parsed = trackFormSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: firstErrorPerField(parsed.error), values };
  const { title, isrc, duration, releaseId } = parsed.data;

  if (releaseId) {
    const release = await prisma.release.findFirst({ where: { id: releaseId, bandId }, select: { id: true } });
    if (!release) return { formError: VALIDATION_COPY.notFound, values };
  }

  const data = { title, isrc, durationSec: duration };

  if (trackId) {
    const track = await prisma.track.findFirst({ where: { id: trackId, bandId } });
    if (!track) return { formError: VALIDATION_COPY.notFound, values };
    const moving = track.releaseId !== releaseId;
    let position = track.position;
    if (moving) {
      const next = await nextPosition(bandId, releaseId);
      if (releaseId && next.count >= TRACK_FORM_LIMITS.maxTracksPerRelease) {
        return { formError: VALIDATION_COPY.tooManyTracks, values };
      }
      position = next.position;
    }
    await prisma.track.update({ where: { id: track.id }, data: { ...data, releaseId, position } });
  } else {
    const total = await prisma.track.count({ where: { bandId } });
    const next = await nextPosition(bandId, releaseId);
    if (total >= TRACK_FORM_LIMITS.maxTracks || (releaseId && next.count >= TRACK_FORM_LIMITS.maxTracksPerRelease)) {
      return { formError: VALIDATION_COPY.tooManyTracks, values };
    }
    await prisma.track.create({ data: { ...data, bandId, releaseId, position: next.position } });
  }

  revalidateMusic();
  return { savedAt: Date.now() };
}

/** Deletes a track and its stats. */
export async function deleteTrackAction(bandId: string, trackId: string): Promise<ActionResult> {
  const access = await authorizeBand(bandId, 'member');
  if (!access) return { ok: false, error: VALIDATION_COPY.notAllowed };
  await prisma.track.deleteMany({ where: { id: trackId, bandId } });
  revalidateMusic();
  return { ok: true };
}

/** Swaps a track with its neighbor on the same release. */
export async function moveTrackAction(bandId: string, trackId: string, direction: 'up' | 'down'): Promise<ActionResult> {
  const access = await authorizeBand(bandId, 'member');
  if (!access) return { ok: false, error: VALIDATION_COPY.notAllowed };

  const track = await prisma.track.findFirst({ where: { id: trackId, bandId }, select: { releaseId: true } });
  if (!track) return { ok: false, error: VALIDATION_COPY.notFound };

  const list = await prisma.track.findMany({
    where: { bandId, releaseId: track.releaseId },
    orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
    select: { id: true },
  });
  const from = list.findIndex((t) => t.id === trackId);
  const to = direction === 'up' ? from - 1 : from + 1;
  if (from < 0 || to < 0 || to >= list.length) return { ok: true };

  [list[from], list[to]] = [list[to]!, list[from]!];
  // Rewrite every position so ties (e.g. from an import) can't make the swap a no-op.
  await prisma.$transaction(list.map((t, index) => prisma.track.update({ where: { id: t.id }, data: { position: index } })));
  revalidateMusic();
  return { ok: true };
}

/** Saves hand-entered numbers for one track, platform, and month (replacing earlier ones). */
export async function saveManualStatAction(_prev: ManualStatState, formData: FormData): Promise<ManualStatState> {
  const bandId = formString(formData, 'bandId');
  const trackId = formString(formData, 'trackId');
  const values = formValues(formData, MANUAL_STAT_FIELDS);

  const access = await authorizeBand(bandId, 'member');
  if (!access) return { formError: VALIDATION_COPY.notAllowed, values };

  const parsed = manualStatSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: firstErrorPerField(parsed.error), values };

  const track = await prisma.track.findFirst({ where: { id: trackId, bandId }, select: { id: true } });
  if (!track) return { formError: VALIDATION_COPY.notFound, values };

  const { platform, month, streams, sales, revenue } = parsed.data;
  const date = new Date(`${month}-01T00:00:00Z`);
  const numbers = { streams, sales, revenue, currency: revenue === null ? null : DEFAULT_CURRENCY };
  await prisma.trackStatSnapshot.upsert({
    where: {
      trackId_platform_granularity_date_source: { trackId, platform, granularity: 'month', date, source: 'manual' },
    },
    create: { bandId, trackId, platform, granularity: 'month', date, source: 'manual', ...numbers },
    update: numbers,
  });

  revalidateMusic();
  return { savedAt: Date.now() };
}

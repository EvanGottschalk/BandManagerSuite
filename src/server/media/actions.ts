'use server';

import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { PROFILE_TABS } from '@config/band_profile';
import { MEDIA_COPY, VALIDATION_COPY } from '@config/copy';
import { MEDIA_FORM_LIMITS, MEDIA_MAX_BYTES, MEDIA_UPLOAD_URL_TTL_SECONDS } from '@config/media';
import { formatBytes } from '@/lib/format';
import { buildStorageKey, checkFileForKind, isMediaKind, kindForMimeType, kindOptionsFor } from '@/lib/media';
import { authorizeBand } from '@/server/auth/guard';
import { prisma } from '@/server/db/client';
import { firstErrorPerField, formString, type ActionResult } from '@/server/forms';
import {
  MEDIA_EDIT_FIELDS,
  mediaEditSchema,
  type MediaEditState,
  type UploadRequest,
} from '@/server/media/schema';
import { getStorage } from '@/server/storage';
import type { UploadTarget } from '@/server/storage/types';

const MS_PER_SECOND = 1000;
// Pending uploads older than this never finished; they are cleaned up on the next upload.
const PENDING_EXPIRY_MS = MEDIA_UPLOAD_URL_TTL_SECONDS * 2 * MS_PER_SECOND;

function revalidateProfile() {
  revalidatePath(PROFILE_TABS[0].href, 'layout');
}

async function cleanUpStalePending(bandId: string) {
  const storage = getStorage();
  const stale = await prisma.mediaAsset.findMany({
    where: { bandId, status: 'pending', createdAt: { lt: new Date(Date.now() - PENDING_EXPIRY_MS) } },
    select: { id: true, storageKey: true },
  });
  if (stale.length === 0) return;
  await Promise.allSettled(stale.map((a) => storage?.delete(a.storageKey)));
  await prisma.mediaAsset.deleteMany({ where: { id: { in: stale.map((a) => a.id) } } });
}

export type UploadStartResult = { ok: true; assetId: string; upload: UploadTarget } | { ok: false; error: string };

/** Step 1 of an upload: validates the file, records a pending asset, and returns a signed upload URL. */
export async function startMediaUploadAction(bandId: string, file: UploadRequest): Promise<UploadStartResult> {
  const access = await authorizeBand(bandId, 'member');
  if (!access) return { ok: false, error: VALIDATION_COPY.notAllowed };

  const storage = getStorage();
  if (!storage) return { ok: false, error: MEDIA_COPY.storageMissingTitle };

  const fileName = String(file.fileName).slice(-MEDIA_FORM_LIMITS.fileNameMaxLength);
  const contentType = String(file.contentType).toLowerCase();
  const kind = kindForMimeType(contentType);
  if (!kind) return { ok: false, error: MEDIA_COPY.unsupported(fileName) };

  const check = checkFileForKind(kind, contentType, Number(file.sizeBytes));
  if (check === 'unsupported') return { ok: false, error: MEDIA_COPY.unsupported(fileName) };
  if (check === 'tooLarge') return { ok: false, error: MEDIA_COPY.tooLarge(fileName, formatBytes(MEDIA_MAX_BYTES[kind])) };

  await cleanUpStalePending(bandId);

  // The storage key includes the asset id, so the id is generated here rather than by the database.
  const id = randomUUID();
  const asset = await prisma.mediaAsset.create({
    data: {
      id,
      bandId,
      kind,
      fileName,
      contentType,
      sizeBytes: Number(file.sizeBytes),
      storageKey: buildStorageKey(bandId, id, fileName),
      uploadedById: access.user.id,
    },
  });

  const upload = await storage.createUploadTarget(asset.storageKey, contentType);
  return { ok: true, assetId: asset.id, upload };
}

/** Step 2: after the browser uploaded the file, confirms it exists with the expected size. */
export async function finishMediaUploadAction(bandId: string, assetId: string): Promise<ActionResult> {
  const access = await authorizeBand(bandId, 'member');
  if (!access) return { ok: false, error: VALIDATION_COPY.notAllowed };

  const storage = getStorage();
  const asset = await prisma.mediaAsset.findFirst({ where: { id: assetId, bandId, status: 'pending' } });
  if (!storage || !asset) return { ok: false, error: VALIDATION_COPY.notFound };

  const stored = await storage.head(asset.storageKey);
  if (!stored || stored.sizeBytes !== asset.sizeBytes) {
    await storage.delete(asset.storageKey).catch(() => undefined);
    await prisma.mediaAsset.delete({ where: { id: asset.id } });
    return { ok: false, error: MEDIA_COPY.uploadFailed(asset.fileName) };
  }

  await prisma.mediaAsset.update({ where: { id: asset.id }, data: { status: 'ready' } });
  revalidateProfile();
  return { ok: true };
}

/** Upload failed in the browser: drop the pending record (and any partial object). */
export async function cancelMediaUploadAction(bandId: string, assetId: string): Promise<ActionResult> {
  const access = await authorizeBand(bandId, 'member');
  if (!access) return { ok: false, error: VALIDATION_COPY.notAllowed };
  const asset = await prisma.mediaAsset.findFirst({ where: { id: assetId, bandId, status: 'pending' } });
  if (asset) {
    await getStorage()?.delete(asset.storageKey).catch(() => undefined);
    await prisma.mediaAsset.delete({ where: { id: asset.id } });
  }
  return { ok: true };
}

/** The edit-file dialog: type (photo/logo), caption, tags, and EPK inclusion. */
export async function updateMediaAction(_prev: MediaEditState, formData: FormData): Promise<MediaEditState> {
  const bandId = formString(formData, 'bandId');
  const assetId = formString(formData, 'assetId');
  const values = Object.fromEntries(MEDIA_EDIT_FIELDS.map((f) => [f, formString(formData, f)])) as NonNullable<
    MediaEditState['values']
  >;

  const access = await authorizeBand(bandId, 'member');
  if (!access) return { formError: VALIDATION_COPY.notAllowed, values };

  const asset = await prisma.mediaAsset.findFirst({ where: { id: assetId, bandId, status: 'ready' } });
  if (!asset) return { formError: VALIDATION_COPY.notFound, values };

  const parsed = mediaEditSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: firstErrorPerField(parsed.error), values };

  const { kind, ...rest } = parsed.data;
  const allowedKinds = kindOptionsFor(asset.kind, asset.contentType);
  const nextKind = isMediaKind(kind) && allowedKinds.includes(kind) ? kind : asset.kind;

  await prisma.mediaAsset.update({ where: { id: asset.id }, data: { ...rest, kind: nextKind } });
  revalidateProfile();
  return { savedAt: Date.now() };
}

export async function deleteMediaAction(bandId: string, assetId: string): Promise<ActionResult> {
  const access = await authorizeBand(bandId, 'member');
  if (!access) return { ok: false, error: VALIDATION_COPY.notAllowed };

  const asset = await prisma.mediaAsset.findFirst({ where: { id: assetId, bandId } });
  if (!asset) return { ok: true };

  await getStorage()?.delete(asset.storageKey);
  await prisma.mediaAsset.delete({ where: { id: asset.id } });
  revalidateProfile();
  return { ok: true };
}

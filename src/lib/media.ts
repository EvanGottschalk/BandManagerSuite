import {
  MEDIA_FILE_NAME_FALLBACK,
  MEDIA_FORM_LIMITS,
  MEDIA_INTERCHANGEABLE_KINDS,
  MEDIA_KINDS,
  MEDIA_MAX_BYTES,
  MEDIA_MIME_TYPES,
  MEDIA_STORAGE_KEY_PREFIX,
} from '@config/media';
import type { MediaKind } from '@/generated/prisma/enums';

/** The kind a newly uploaded file becomes, from its MIME type. Images default to "photo". */
export function kindForMimeType(contentType: string): MediaKind | null {
  const type = contentType.toLowerCase();
  return MEDIA_KINDS.find((kind) => MEDIA_MIME_TYPES[kind].includes(type)) ?? null;
}

export function isMediaKind(value: string): value is MediaKind {
  return (MEDIA_KINDS as readonly string[]).includes(value);
}

/** Whether a file of this type and size may be stored as `kind`. */
export function checkFileForKind(
  kind: MediaKind,
  contentType: string,
  sizeBytes: number,
): 'ok' | 'unsupported' | 'tooLarge' {
  if (!MEDIA_MIME_TYPES[kind].includes(contentType.toLowerCase())) return 'unsupported';
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > MEDIA_MAX_BYTES[kind]) return 'tooLarge';
  return 'ok';
}

/** Kinds an existing asset may be switched to in the edit dialog (photo <-> logo). */
export function kindOptionsFor(kind: MediaKind, contentType: string): MediaKind[] {
  if (!MEDIA_INTERCHANGEABLE_KINDS.includes(kind)) return [kind];
  return MEDIA_INTERCHANGEABLE_KINDS.filter((k) => MEDIA_MIME_TYPES[k].includes(contentType.toLowerCase()));
}

/** "My Photo (final).JPG" -> "my-photo-final.jpg". Keeps the extension; safe in URLs and file systems. */
export function safeFileName(fileName: string): string {
  // Drop any directory parts a browser or client may have included.
  const baseName = fileName.split(/[/\\]/).pop() ?? '';
  const trimmed = baseName.trim().slice(-MEDIA_FORM_LIMITS.fileNameMaxLength);
  const dot = trimmed.lastIndexOf('.');
  const base = dot > 0 ? trimmed.slice(0, dot) : trimmed;
  const ext = dot > 0 ? trimmed.slice(dot + 1) : '';
  const clean = (s: string) =>
    s
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  const safeBase = clean(base) || MEDIA_FILE_NAME_FALLBACK;
  const safeExt = clean(ext);
  return safeExt ? `${safeBase}.${safeExt}` : safeBase;
}

/** Object storage key for an asset: bands/<bandId>/<assetId>/<safe file name>. */
export function buildStorageKey(bandId: string, assetId: string, fileName: string): string {
  return [MEDIA_STORAGE_KEY_PREFIX, bandId, assetId, safeFileName(fileName)].join('/');
}

/**
 * Content-Disposition header that makes browsers download the file under `fileName`.
 * Includes an ASCII fallback plus the UTF-8 name (RFC 6266).
 */
export function contentDisposition(fileName: string): string {
  const ascii = fileName.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}

/** True when `key` belongs to `bandId` (keys are only ever built by buildStorageKey). */
export function storageKeyBelongsToBand(key: string, bandId: string): boolean {
  return key.startsWith(`${MEDIA_STORAGE_KEY_PREFIX}/${bandId}/`);
}

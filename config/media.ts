// Media library: accepted file types, size limits, and storage settings.
// Secrets (R2 keys) live in .env, see .env.example.
import type { MediaKind } from '@/generated/prisma/enums';

// Which media kinds exist, in display order (filter chips in the library).
export const MEDIA_KINDS: readonly MediaKind[] = ['photo', 'logo', 'audio', 'video', 'document'];

// Accepted MIME types per kind. An uploaded image becomes a "photo"; users can switch it to "logo".
export const MEDIA_MIME_TYPES: Record<MediaKind, readonly string[]> = {
  photo: ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'],
  logo: ['image/png', 'image/svg+xml', 'image/webp', 'image/jpeg'],
  audio: ['audio/mpeg', 'audio/wav', 'audio/x-wav', 'audio/flac', 'audio/aac', 'audio/mp4', 'audio/ogg'],
  video: ['video/mp4', 'video/quicktime', 'video/webm'],
  document: ['application/pdf'],
};

// Kinds that can be swapped with each other in the edit dialog (same underlying file type).
export const MEDIA_INTERCHANGEABLE_KINDS: readonly MediaKind[] = ['photo', 'logo'];

const MB = 1024 * 1024;

// Max file size per kind, in bytes.
export const MEDIA_MAX_BYTES: Record<MediaKind, number> = {
  photo: 25 * MB,
  logo: 10 * MB,
  audio: 200 * MB,
  video: 1024 * MB,
  document: 50 * MB,
};

// Caption and tag limits (src/server/media/schema.ts).
export const MEDIA_FORM_LIMITS = {
  captionMaxLength: 300,
  tagsMax: 12,
  tagMaxLength: 30,
  fileNameMaxLength: 200,
} as const;

// Stored file name used when the original name has no usable characters.
export const MEDIA_FILE_NAME_FALLBACK = 'file';

// Separator users type between tags.
export const MEDIA_TAG_SEPARATOR = ',';

// Files uploaded at once from one picker.
export const MEDIA_MAX_FILES_PER_UPLOAD = 20;

// How long signed upload / download URLs stay valid.
export const MEDIA_UPLOAD_URL_TTL_SECONDS = 60 * 15;
export const MEDIA_DOWNLOAD_URL_TTL_SECONDS = 60 * 60;

// Object storage keys: <prefix>/<bandId>/<assetId>/<safe file name>
export const MEDIA_STORAGE_KEY_PREFIX = 'bands';

// Storage drivers (STORAGE_DRIVER in .env).
//   r2    Cloudflare R2 (S3-compatible). Production.
//   local Files on this machine under LOCAL_STORAGE_DIR. Development only, ignored in production.
export const STORAGE_DRIVERS = ['r2', 'local'] as const;
export type StorageDriverId = (typeof STORAGE_DRIVERS)[number];

// Cloudflare R2 S3 API endpoint; {accountId} is replaced with R2_ACCOUNT_ID.
export const R2_ENDPOINT_TEMPLATE = 'https://{accountId}.r2.cloudflarestorage.com';
export const R2_REGION = 'auto';

// Local driver: folder (relative to the project root, git-ignored) and the route that serves it.
export const LOCAL_STORAGE_DIR = '.data/uploads';
export const LOCAL_STORAGE_ROUTE = '/api/storage/local';

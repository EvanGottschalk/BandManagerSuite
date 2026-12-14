import { createReadStream } from 'node:fs';
import { mkdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import {
  LOCAL_STORAGE_DIR,
  LOCAL_STORAGE_ROUTE,
  MEDIA_DOWNLOAD_URL_TTL_SECONDS,
  MEDIA_UPLOAD_URL_TTL_SECONDS,
} from '@config/media';
import { LOCAL_URL_PARAMS, signLocalUrl, type LocalUrlParams } from './signing';
import type { StorageDriver } from './types';

// Development-only driver: stores files in LOCAL_STORAGE_DIR and serves them through
// src/app/api/storage/local/route.ts with HMAC-signed URLs (keyed by AUTH_SECRET).

// The turbopackIgnore comments stop the bundler from tracing these runtime paths
// (which would pull the whole project folder into the server bundle).
export function localStorageRoot(): string {
  return path.resolve(/*turbopackIgnore: true*/ process.cwd(), LOCAL_STORAGE_DIR);
}

/** Absolute path for a key, or null if the key would escape the storage folder. */
export function localPathForKey(key: string): string | null {
  const root = localStorageRoot();
  const full = path.resolve(/*turbopackIgnore: true*/ root, key);
  return full.startsWith(root + path.sep) ? full : null;
}

function buildUrl(params: LocalUrlParams, secret: string): string {
  const query = new URLSearchParams({
    [LOCAL_URL_PARAMS.op]: params.op,
    [LOCAL_URL_PARAMS.key]: params.key,
    [LOCAL_URL_PARAMS.contentType]: params.contentType,
    [LOCAL_URL_PARAMS.expiresAt]: String(params.expiresAt),
    [LOCAL_URL_PARAMS.signature]: signLocalUrl(params, secret),
  });
  if (params.downloadName) query.set(LOCAL_URL_PARAMS.downloadName, params.downloadName);
  return `${LOCAL_STORAGE_ROUTE}?${query.toString()}`;
}

const nowSeconds = () => Math.floor(Date.now() / 1000);

export function createLocalDriver(secret: string): StorageDriver {
  return {
    id: 'local',
    async createUploadTarget(key, contentType) {
      const url = buildUrl(
        { op: 'put', key, contentType, expiresAt: nowSeconds() + MEDIA_UPLOAD_URL_TTL_SECONDS },
        secret,
      );
      return { url, method: 'PUT', headers: { 'Content-Type': contentType } };
    },
    async getDownloadUrl(key, { contentType, downloadName }) {
      return buildUrl(
        { op: 'get', key, contentType, downloadName, expiresAt: nowSeconds() + MEDIA_DOWNLOAD_URL_TTL_SECONDS },
        secret,
      );
    },
    async head(key) {
      const file = localPathForKey(key);
      if (!file) return null;
      try {
        const info = await stat(file);
        return info.isFile() ? { sizeBytes: info.size } : null;
      } catch {
        return null;
      }
    },
    async delete(key) {
      const file = localPathForKey(key);
      if (!file) return;
      await rm(path.dirname(file), { recursive: true, force: true });
    },
    async openRead(key) {
      const file = localPathForKey(key);
      if (!file) return null;
      try {
        const info = await stat(file);
        if (!info.isFile()) return null;
        const stream = Readable.toWeb(createReadStream(file)) as ReadableStream<Uint8Array>;
        return { stream, sizeBytes: info.size };
      } catch {
        return null;
      }
    },
  };
}

/** Creates the folder for a key before writing it. */
export async function ensureLocalDir(file: string): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true });
}

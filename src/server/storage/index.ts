import { STORAGE_DRIVERS, type StorageDriverId } from '@config/media';
import { createLocalDriver } from './local';
import { createR2Driver } from './r2';
import type { StorageDriver } from './types';

export type { StorageDriver } from './types';

function configuredDriverId(): StorageDriverId | null {
  const value = process.env.STORAGE_DRIVER;
  return (STORAGE_DRIVERS as readonly string[]).includes(value ?? '') ? (value as StorageDriverId) : null;
}

/** The local driver is for development only; it is never used in a production build. */
export function isLocalStorageEnabled(): boolean {
  return configuredDriverId() === 'local' && process.env.NODE_ENV !== 'production';
}

let cached: StorageDriver | null | undefined;

/** The configured storage driver, or null when storage isn't set up (the UI then says so). */
export function getStorage(): StorageDriver | null {
  if (cached !== undefined) return cached;

  const id = configuredDriverId();
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, AUTH_SECRET } = process.env;

  if (id === 'r2' && R2_ACCOUNT_ID && R2_ACCESS_KEY_ID && R2_SECRET_ACCESS_KEY && R2_BUCKET) {
    cached = createR2Driver({
      accountId: R2_ACCOUNT_ID,
      accessKeyId: R2_ACCESS_KEY_ID,
      secretAccessKey: R2_SECRET_ACCESS_KEY,
      bucket: R2_BUCKET,
    });
  } else if (isLocalStorageEnabled() && AUTH_SECRET) {
    cached = createLocalDriver(AUTH_SECRET);
  } else {
    cached = null;
  }
  return cached;
}

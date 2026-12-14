import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

// Encryption for secrets kept by the app: OAuth tokens in the database, and the short-lived
// OAuth cookies. AES-256-GCM (authenticated, so a tampered value fails to decrypt) with a
// 32-byte key from TOKEN_ENCRYPTION_KEY (base64). Format: v1.<iv>.<tag>.<ciphertext> (base64url).

const VERSION = 'v1';
const ALGORITHM = 'aes-256-gcm';
const KEY_BYTES = 32;
const IV_BYTES = 12;

/** The key from the environment, or null when it's missing or malformed. */
export function tokenKey(value: string | undefined = process.env.TOKEN_ENCRYPTION_KEY): Buffer | null {
  if (!value) return null;
  const key = Buffer.from(value.trim(), 'base64');
  return key.length === KEY_BYTES ? key : null;
}

export function isTokenKeyConfigured(): boolean {
  return tokenKey() !== null;
}

/** Encrypts text. Throws when no key is set (callers check isTokenKeyConfigured first). */
export function encryptSecret(plain: string, key: Buffer | null = tokenKey()): string {
  if (!key) throw new Error('TOKEN_ENCRYPTION_KEY is missing or not 32 bytes (base64).');
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return [VERSION, iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), data.toString('base64url')].join('.');
}

/** Decrypts a value from encryptSecret, or null if it's malformed, tampered with, or the key changed. */
export function decryptSecret(value: string | null | undefined, key: Buffer | null = tokenKey()): string | null {
  if (!value || !key) return null;
  const [version, iv, tag, data] = value.split('.');
  if (version !== VERSION || !iv || !tag || data === undefined) return null;
  try {
    const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(iv, 'base64url'));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([decipher.update(Buffer.from(data, 'base64url')), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

/** Encrypts a JSON value (cookies, signed links). */
export function sealJson(value: unknown, key: Buffer | null = tokenKey()): string {
  return encryptSecret(JSON.stringify(value), key);
}

/** Opens a sealJson value, or null. */
export function openJson<T>(value: string | null | undefined, key: Buffer | null = tokenKey()): T | null {
  const text = decryptSecret(value, key);
  if (text === null) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

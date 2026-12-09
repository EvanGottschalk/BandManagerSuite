import { createHmac, timingSafeEqual } from 'node:crypto';

// Signed URLs for the local (development) storage driver: the same idea as an S3
// presigned URL. The signature covers every parameter, so none can be changed.

export type LocalUrlParams = {
  op: 'get' | 'put';
  key: string;
  contentType: string;
  expiresAt: number; // Unix seconds
  downloadName?: string;
};

function payload(p: LocalUrlParams): string {
  return [p.op, p.key, p.contentType, String(p.expiresAt), p.downloadName ?? ''].join('\n');
}

export function signLocalUrl(params: LocalUrlParams, secret: string): string {
  return createHmac('sha256', secret).update(payload(params)).digest('base64url');
}

/** True when the signature matches and the URL hasn't expired. */
export function verifyLocalUrl(
  params: LocalUrlParams,
  signature: string,
  secret: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): boolean {
  if (!Number.isFinite(params.expiresAt) || params.expiresAt < nowSeconds) return false;
  const expected = Buffer.from(signLocalUrl(params, secret));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** Query-string names used by the local storage route. */
export const LOCAL_URL_PARAMS = {
  op: 'op',
  key: 'key',
  contentType: 'ct',
  expiresAt: 'exp',
  downloadName: 'dl',
  signature: 'sig',
} as const;

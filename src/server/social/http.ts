import { SOCIAL_PUBLISH } from '@config/social';

// Calls to social platform APIs: a timeout, JSON in and out, and errors sorted into kinds the
// app can act on (sign in again, wait, fix the post, try later).

export type SocialErrorKind = 'auth' | 'rateLimited' | 'rejected' | 'unavailable' | 'notFound';

export class SocialApiError extends Error {
  constructor(
    readonly kind: SocialErrorKind,
    readonly detail: string,
    readonly status: number | null = null,
  ) {
    super(`${kind}: ${detail}`);
    this.name = 'SocialApiError';
  }
}

/** Reads a platform's error body: its kind (if the platform says) and message. */
export type ErrorReader = (body: unknown, status: number) => { kind?: SocialErrorKind; message: string };

const HTTP_UNAUTHORIZED = 401;
const HTTP_NOT_FOUND = 404;
const HTTP_TOO_MANY = 429;
const HTTP_SERVER_ERROR = 500;
const DETAIL_MAX_CHARS = 300;

function kindForStatus(status: number): SocialErrorKind {
  if (status === HTTP_UNAUTHORIZED) return 'auth';
  if (status === HTTP_TOO_MANY) return 'rateLimited';
  if (status === HTTP_NOT_FOUND) return 'notFound';
  if (status >= HTTP_SERVER_ERROR) return 'unavailable';
  return 'rejected';
}

export type SocialRequest = Omit<RequestInit, 'signal'> & { timeoutMs?: number; readError: ErrorReader };

/** Sends a request. Returns the response (any 2xx); throws SocialApiError otherwise. */
export async function socialRequest(url: string, { timeoutMs = SOCIAL_PUBLISH.requestTimeoutMs, readError, ...init }: SocialRequest): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs), cache: 'no-store' });
  } catch (error) {
    throw new SocialApiError('unavailable', error instanceof Error ? error.message : String(error));
  }
  if (response.ok) return response;
  const body = await response.json().catch(() => null);
  const read = readError(body, response.status);
  throw new SocialApiError(read.kind ?? kindForStatus(response.status), read.message.slice(0, DETAIL_MAX_CHARS), response.status);
}

/** Sends a request and reads the JSON answer. */
export async function socialJson<T>(url: string, init: SocialRequest): Promise<T> {
  const response = await socialRequest(url, init);
  return (await response.json().catch(() => ({}))) as T;
}

/** A URL with query parameters (empty values left out). */
export function withQuery(base: string, params: Record<string, string | number | null | undefined>): string {
  const url = new URL(base);
  for (const [key, value] of Object.entries(params)) {
    if (value !== null && value !== undefined && value !== '') url.searchParams.set(key, String(value));
  }
  return url.toString();
}

/** A form body (application/x-www-form-urlencoded). */
export function formBody(params: Record<string, string>): URLSearchParams {
  return new URLSearchParams(params);
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
export { sleep };

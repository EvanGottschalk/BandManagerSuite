import type { ErrorReader, SocialErrorKind } from '../http';

// Shared by the Facebook and Instagram connectors: Meta's Graph API error format
// ({ error: { message, code, error_user_msg } }).

const AUTH_CODES = new Set([190, 102, 10, 200]); // Invalid/expired token, missing permission
const RATE_CODES = new Set([4, 17, 32, 613, 80001, 80002]); // App, user, page, and call-rate limits
const TEMPORARY_CODES = new Set([1, 2]); // Unknown / temporary service errors

export const readMetaError: ErrorReader = (body) => {
  const error = (body as { error?: { message?: string; code?: number; error_user_msg?: string } } | null)?.error;
  const code = error?.code;
  let kind: SocialErrorKind | undefined;
  if (code !== undefined) {
    if (AUTH_CODES.has(code)) kind = 'auth';
    else if (RATE_CODES.has(code)) kind = 'rateLimited';
    else if (TEMPORARY_CODES.has(code)) kind = 'unavailable';
    else kind = 'rejected';
  }
  return { kind, message: error?.error_user_msg ?? error?.message ?? '' };
};

/** Numbers in Graph insights: { data: [{ name, values: [{ value }] } | { name, total_value: { value } }] }. */
export function insightValues(body: unknown): Map<string, number> {
  const out = new Map<string, number>();
  const data = (body as { data?: unknown[] } | null)?.data;
  if (!Array.isArray(data)) return out;
  for (const item of data) {
    const r = item as { name?: string; values?: { value?: unknown }[]; total_value?: { value?: unknown } };
    const value = r.total_value?.value ?? r.values?.[r.values.length - 1]?.value;
    if (r.name && typeof value === 'number') out.set(r.name, value);
  }
  return out;
}

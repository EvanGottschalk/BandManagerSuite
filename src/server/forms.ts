import { z } from 'zod';
import { VALIDATION_COPY } from '@config/copy';

// Shared helpers for server actions that take FormData.

/** A text field from FormData ('' when missing or a File). */
export function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === 'string' ? value : '';
}

/** Optional trimmed text: '' becomes null. */
export function optionalText(maxLength: number) {
  return z
    .string()
    .trim()
    .max(maxLength, VALIDATION_COPY.tooLong)
    .transform((v) => v || null);
}

/** Maps zod issues to the first message per top-level field. */
export function firstErrorPerField(error: z.ZodError): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) {
    const field = String(issue.path[0] ?? '');
    if (field && !errors[field]) errors[field] = issue.message;
  }
  return errors;
}

/** Result shape for simple (non-form) server actions called from client components. */
export type ActionResult = { ok: true } | { ok: false; error: string };

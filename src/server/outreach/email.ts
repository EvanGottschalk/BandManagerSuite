import { OUTREACH_EMAIL } from '@config/outreach';

// Sends one outreach email through Resend's REST API (POST /emails). Server-only.
// Config: OUTREACH_FROM_EMAIL (on a domain verified in Resend) and OUTREACH_RESEND_KEY
// (falls back to AUTH_RESEND_KEY). Without both, sending from the app is off.

function settings() {
  const from = process.env.OUTREACH_FROM_EMAIL?.trim();
  const key = (process.env.OUTREACH_RESEND_KEY || process.env.AUTH_RESEND_KEY)?.trim();
  return from && key ? { from, key } : null;
}

export const isOutreachEmailConfigured = () => settings() !== null;

export type OutgoingEmail = {
  fromName: string;
  to: string;
  replyTo: string;
  bcc: string | null;
  subject: string;
  text: string;
  idempotencyKey: string; // The same key within 24 hours sends at most once
};

export type SendEmailResult =
  | { ok: true; id: string | null }
  | { ok: false; error: 'notConfigured' | 'rejected' | 'rateLimited' | 'unavailable'; detail: string };

/** A display name safe for a From header ("Night Delay" <address>). */
export function fromHeader(name: string, address: string): string {
  const clean = name.replace(/["<>\r\n\\]/g, '').trim() || OUTREACH_EMAIL.fromNameFallback;
  return `"${clean}" <${address}>`;
}

export async function sendEmail(email: OutgoingEmail): Promise<SendEmailResult> {
  const config = settings();
  if (!config) return { ok: false, error: 'notConfigured', detail: '' };

  let response: Response;
  try {
    response = await fetch(OUTREACH_EMAIL.apiUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.key}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': email.idempotencyKey,
      },
      body: JSON.stringify({
        from: fromHeader(email.fromName, config.from),
        to: [email.to],
        reply_to: email.replyTo,
        ...(email.bcc ? { bcc: [email.bcc] } : {}),
        subject: email.subject,
        text: email.text,
      }),
      signal: AbortSignal.timeout(OUTREACH_EMAIL.timeoutMs),
    });
  } catch (error) {
    return { ok: false, error: 'unavailable', detail: error instanceof Error ? error.message : String(error) };
  }

  const data = (await response.json().catch(() => null)) as { id?: unknown; message?: unknown } | null;
  if (response.ok) return { ok: true, id: typeof data?.id === 'string' ? data.id : null };
  const detail = typeof data?.message === 'string' ? data.message : String(response.status);
  if (response.status === 429) return { ok: false, error: 'rateLimited', detail };
  if (response.status >= 500) return { ok: false, error: 'unavailable', detail };
  return { ok: false, error: 'rejected', detail };
}

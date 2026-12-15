import { NOTIFY_EMAIL_API_URL, NOTIFY_LIMITS } from '@config/settings';
import { SITE_NAME } from '@config/site_metadata';
import { fromHeader } from '@/server/outreach/email';

// App emails (notifications and invites) through Resend. Sender: NOTIFY_FROM_EMAIL, else
// OUTREACH_FROM_EMAIL (on a domain verified in Resend). Key: OUTREACH_RESEND_KEY or AUTH_RESEND_KEY.

function settings() {
  const from = (process.env.NOTIFY_FROM_EMAIL || process.env.OUTREACH_FROM_EMAIL)?.trim();
  const key = (process.env.OUTREACH_RESEND_KEY || process.env.AUTH_RESEND_KEY)?.trim();
  return from && key ? { from, key } : null;
}

export const isAppEmailConfigured = () => settings() !== null;

export type AppEmail = { to: string; subject: string; text: string; idempotencyKey: string };

/** Sends one plain-text email. Never throws; false when it wasn't sent. */
export async function sendAppEmail(email: AppEmail): Promise<boolean> {
  const config = settings();
  if (!config) return false;
  try {
    const response = await fetch(NOTIFY_EMAIL_API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.key}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': email.idempotencyKey,
      },
      body: JSON.stringify({
        from: fromHeader(SITE_NAME, config.from),
        to: [email.to],
        subject: email.subject,
        text: email.text,
      }),
      signal: AbortSignal.timeout(NOTIFY_LIMITS.emailTimeoutMs),
    });
    if (!response.ok) console.error('[notify] email rejected', response.status);
    return response.ok;
  } catch (error) {
    console.error('[notify] email failed', error);
    return false;
  }
}

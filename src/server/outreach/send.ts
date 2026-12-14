import { OUTREACH_EMAIL, OUTREACH_LIMITS } from '@config/outreach';
import { prisma } from '@/server/db/client';
import { recordSent } from './campaigns';
import { isOutreachEmailConfigured, sendEmail } from './email';

// Sending outreach email from the app: the checks, the send itself, and scheduling.
// Used by the Send button, the Schedule button, and the scheduled-send job.

export type SendProblem =
  | 'notConfigured' // OUTREACH_FROM_EMAIL / key missing
  | 'notFound'
  | 'status' // Already sent, being sent, or canceled
  | 'noEmail' // The contact has no email
  | 'optedOut' // The contact is marked do-not-contact
  | 'noReplyTo' // The band has no contact email for replies
  | 'dailyLimit'
  | 'notOpen' // A scheduled follow-up whose thread was answered or closed
  | 'rejected' // The email service refused it
  | 'rateLimited'
  | 'unavailable';

export type SendResult = { ok: true } | { ok: false; error: SendProblem; detail?: string };

const startOfUtcDay = (now: Date) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

function loadForSending(messageId: string, bandId: string | null) {
  return prisma.outreachMessage.findFirst({
    where: { id: messageId, kind: { not: 'reply' }, ...(bandId ? { thread: { bandId } } : {}) },
    select: {
      id: true,
      kind: true,
      status: true,
      subject: true,
      body: true,
      thread: {
        select: {
          id: true,
          bandId: true,
          stage: true,
          contact: { select: { email: true, optedOut: true } },
          band: { select: { name: true, profile: { select: { contactEmail: true } } } },
        },
      },
    },
  });
}
type Loaded = NonNullable<Awaited<ReturnType<typeof loadForSending>>>;

/** Emails the app already sent for the band today (UTC). */
export function sentToday(bandId: string, now: Date = new Date()): Promise<number> {
  return prisma.outreachMessage.count({
    where: { sentVia: 'email', status: { in: ['sent', 'sending'] }, sentAt: { gte: startOfUtcDay(now) }, thread: { bandId } },
  });
}

/** Why this message can't go out (or null when it can). */
function problemWith(m: Loaded): SendProblem | null {
  if (!isOutreachEmailConfigured()) return 'notConfigured';
  if (!m.thread.contact.email) return 'noEmail';
  if (m.thread.contact.optedOut) return 'optedOut';
  if (!m.thread.band.profile?.contactEmail) return 'noReplyTo';
  return null;
}

/**
 * Sends one message now. `bandId` scopes it to a band (null for the background job, which
 * found it itself). Claims the message first (status "sending") so it can't go out twice.
 */
export async function sendOutreachMessage(
  messageId: string,
  bandId: string | null,
  options: { scheduled?: boolean; now?: Date } = {},
): Promise<SendResult> {
  const now = options.now ?? new Date();
  const m = await loadForSending(messageId, bandId);
  if (!m) return { ok: false, error: 'notFound' };
  const allowed = options.scheduled ? ['scheduled'] : ['draft', 'failed', 'scheduled'];
  if (!allowed.includes(m.status)) return { ok: false, error: 'status' };
  if (options.scheduled && m.thread.stage !== 'to_pitch' && !['pitched', 'followed_up'].includes(m.thread.stage)) {
    await prisma.outreachMessage.update({ where: { id: m.id }, data: { status: 'canceled' } });
    return { ok: false, error: 'notOpen' };
  }
  const problem = problemWith(m);
  if (problem) {
    if (options.scheduled) await prisma.outreachMessage.update({ where: { id: m.id }, data: { status: 'failed', error: problem } });
    return { ok: false, error: problem };
  }
  if ((await sentToday(m.thread.bandId, now)) >= OUTREACH_LIMITS.sendsPerDay) {
    if (options.scheduled) await prisma.outreachMessage.update({ where: { id: m.id }, data: { status: 'failed', error: 'dailyLimit' } });
    return { ok: false, error: 'dailyLimit' };
  }

  const claimed = await prisma.outreachMessage.updateMany({
    where: { id: m.id, status: { in: allowed as ('draft' | 'failed' | 'scheduled')[] } },
    data: { status: 'sending', sentAt: now, sentVia: 'email', error: null },
  });
  if (claimed.count === 0) return { ok: false, error: 'status' };

  const to = m.thread.contact.email!;
  const replyTo = m.thread.band.profile!.contactEmail!;
  const result = await sendEmail({
    fromName: m.thread.band.name,
    to,
    replyTo,
    bcc: OUTREACH_EMAIL.bccBand ? replyTo : null,
    subject: m.subject,
    text: m.body,
    idempotencyKey: `outreach-${m.id}`,
  });

  if (!result.ok) {
    await prisma.outreachMessage.update({
      where: { id: m.id },
      data: { status: 'failed', sentAt: null, sentVia: null, error: result.error },
    });
    return { ok: false, error: result.error, detail: result.detail };
  }
  await prisma.$transaction((tx) => recordSent(tx, m.thread, m, 'email', now, to, result.id));
  return { ok: true };
}

/**
 * Schedules a message to be sent by the background job at `at`. Checked now as well as at
 * send time, so the user hears about problems straight away.
 */
export async function scheduleOutreachMessage(
  bandId: string,
  messageId: string,
  at: Date,
  now: Date = new Date(),
): Promise<SendResult | { ok: false; error: 'past' | 'tooFar' }> {
  if (at.getTime() <= now.getTime()) return { ok: false, error: 'past' };
  if (at.getTime() - now.getTime() > OUTREACH_LIMITS.scheduleMaxDaysAhead * 24 * 60 * 60 * 1000) return { ok: false, error: 'tooFar' };
  const m = await loadForSending(messageId, bandId);
  if (!m) return { ok: false, error: 'notFound' };
  if (!['draft', 'failed', 'scheduled'].includes(m.status)) return { ok: false, error: 'status' };
  const problem = problemWith(m);
  if (problem) return { ok: false, error: problem };
  await prisma.outreachMessage.update({ where: { id: m.id }, data: { status: 'scheduled', scheduledFor: at, error: null } });
  return { ok: true };
}

/** Scheduled messages that are due (for the background job). */
export async function findDueMessages(limit: number, now: Date = new Date()): Promise<string[]> {
  const rows = await prisma.outreachMessage.findMany({
    where: { status: 'scheduled', scheduledFor: { lte: now } },
    orderBy: { scheduledFor: 'asc' },
    take: limit,
    select: { id: true },
  });
  return rows.map((r) => r.id);
}

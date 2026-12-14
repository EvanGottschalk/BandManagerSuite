import { OUTREACH_LIMITS } from '@config/outreach';
import type { OutreachMessageKind, OutreachSentVia, OutreachStage, Prisma } from '@/generated/prisma/client';
import { todayString } from '@/lib/gigs/gigs';
import { nextFollowUp, stageAfterSend, stageInfo } from '@/lib/outreach/outreach';
import { prisma } from '@/server/db/client';
import type { CampaignInput, DraftInput } from './schema';

// Writes for campaigns, outreach threads (one contact in one campaign), and messages.
// Every function checks that the records belong to `bandId`.

type Result<E extends string, T = { id: string }> = ({ ok: true } & T) | { ok: false; error: E };

const day = (value: string) => new Date(`${value}T00:00:00Z`);

export async function saveCampaign(
  bandId: string,
  userId: string,
  input: CampaignInput,
  options: { id?: string | null } = {},
): Promise<Result<'notFound' | 'release' | 'gig' | 'limit'>> {
  if (input.releaseId && !(await prisma.release.findFirst({ where: { id: input.releaseId, bandId }, select: { id: true } }))) {
    return { ok: false, error: 'release' };
  }
  if (input.gigId && !(await prisma.gig.findFirst({ where: { id: input.gigId, bandId }, select: { id: true } }))) {
    return { ok: false, error: 'gig' };
  }
  const data = {
    name: input.name,
    goal: input.goal,
    releaseId: input.releaseId,
    gigId: input.gigId,
    brief: input.brief,
    startDate: input.startDate ? day(input.startDate) : null,
    endDate: input.endDate ? day(input.endDate) : null,
  };
  if (options.id) {
    const { count } = await prisma.campaign.updateMany({ where: { id: options.id, bandId }, data });
    return count === 0 ? { ok: false, error: 'notFound' } : { ok: true, id: options.id };
  }
  if ((await prisma.campaign.count({ where: { bandId } })) >= OUTREACH_LIMITS.maxCampaigns) return { ok: false, error: 'limit' };
  const created = await prisma.campaign.create({ data: { ...data, bandId, createdById: userId } });
  return { ok: true, id: created.id };
}

/** Adds contacts to a campaign (To pitch). Contacts already in it are skipped. */
export async function addContactsToCampaign(
  bandId: string,
  campaignId: string,
  contactIds: readonly string[],
): Promise<Result<'notFound' | 'full', { added: number; skipped: number }>> {
  const campaign = await prisma.campaign.findFirst({
    where: { id: campaignId, bandId },
    select: { id: true, _count: { select: { threads: true } }, threads: { select: { contactId: true } } },
  });
  if (!campaign) return { ok: false, error: 'notFound' };
  const already = new Set(campaign.threads.map((t) => t.contactId));
  const contacts = await prisma.contact.findMany({
    where: { bandId, id: { in: [...new Set(contactIds)] } },
    select: { id: true },
  });
  const fresh = contacts.map((c) => c.id).filter((id) => !already.has(id));
  if (campaign._count.threads + fresh.length > OUTREACH_LIMITS.maxThreadsPerCampaign) return { ok: false, error: 'full' };
  const { count } = await prisma.outreachThread.createMany({
    data: fresh.map((contactId) => ({ bandId, campaignId, contactId })),
    skipDuplicates: true,
  });
  await prisma.campaign.update({ where: { id: campaignId }, data: { updatedAt: new Date() } });
  return { ok: true, added: count, skipped: contactIds.length - count };
}

/** Calls off scheduled emails on threads (they replied, or the stage closed). */
async function cancelScheduled(tx: Prisma.TransactionClient, where: Prisma.OutreachThreadWhereInput) {
  await tx.outreachMessage.updateMany({ where: { status: 'scheduled', thread: where }, data: { status: 'canceled' } });
}

/** Moves a thread to a stage. Replied, Won, and Lost clear the reminder and cancel scheduled emails. */
export async function setThreadStage(bandId: string, threadId: string, stage: OutreachStage): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const closed = !stageInfo(stage).open && stage !== 'to_pitch';
    const { count } = await tx.outreachThread.updateMany({
      where: { id: threadId, bandId },
      data: closed ? { stage, followUpOn: null } : { stage },
    });
    if (count > 0 && closed) await cancelScheduled(tx, { id: threadId, bandId });
    return count > 0;
  });
}

export async function setFollowUp(bandId: string, threadId: string, followUpOn: string | null): Promise<boolean> {
  const { count } = await prisma.outreachThread.updateMany({
    where: { id: threadId, bandId },
    data: { followUpOn: followUpOn ? day(followUpOn) : null },
  });
  return count > 0;
}

export async function setThreadNotes(bandId: string, threadId: string, notes: string | null): Promise<boolean> {
  const { count } = await prisma.outreachThread.updateMany({ where: { id: threadId, bandId }, data: { notes } });
  return count > 0;
}

/**
 * Saves the thread's draft: updates `messageId` (a draft, or a failed send being fixed), else the
 * thread's existing draft, else adds one. A thread has at most one draft.
 */
export async function saveDraft(
  bandId: string,
  userId: string | null,
  threadId: string,
  input: DraftInput,
  options: { messageId?: string | null; aiDrafted?: boolean } = {},
): Promise<Result<'notFound'>> {
  const thread = await prisma.outreachThread.findFirst({ where: { id: threadId, bandId }, select: { id: true } });
  if (!thread) return { ok: false, error: 'notFound' };
  const existing = await prisma.outreachMessage.findFirst({
    where: options.messageId
      ? { id: options.messageId, threadId, status: { in: ['draft', 'failed'] } }
      : { threadId, status: 'draft' },
    select: { id: true },
  });
  if (options.messageId && !existing) return { ok: false, error: 'notFound' };
  const data = {
    kind: input.kind,
    subject: input.subject,
    body: input.body,
    status: 'draft' as const,
    error: null,
    ...(options.aiDrafted === undefined ? {} : { aiDrafted: options.aiDrafted }),
  };
  if (existing) {
    await prisma.outreachMessage.update({ where: { id: existing.id }, data });
    return { ok: true, id: existing.id };
  }
  const created = await prisma.outreachMessage.create({
    data: { ...data, threadId, createdById: userId, aiDrafted: options.aiDrafted ?? false },
  });
  return { ok: true, id: created.id };
}

/** Deletes a draft, failed, or canceled message (never one that was sent or is going out). */
export async function deleteMessage(bandId: string, messageId: string): Promise<boolean> {
  const { count } = await prisma.outreachMessage.deleteMany({
    where: { id: messageId, status: { in: ['draft', 'failed', 'canceled'] }, thread: { bandId } },
  });
  return count > 0;
}

/**
 * After an email goes out (from the app or by hand): moves the stage, records when, and sets the
 * next follow-up reminder. Runs inside the caller's transaction.
 */
export async function recordSent(
  tx: Prisma.TransactionClient,
  thread: { id: string; stage: OutreachStage },
  message: { id: string; kind: OutreachMessageKind },
  via: OutreachSentVia,
  at: Date,
  toEmail: string | null,
  providerId: string | null = null,
) {
  await tx.outreachMessage.update({
    where: { id: message.id },
    data: { status: 'sent', sentVia: via, sentAt: at, toEmail, providerId, error: null, scheduledFor: null },
  });
  const followUps = await tx.outreachMessage.count({ where: { threadId: thread.id, kind: 'follow_up', status: 'sent' } });
  const stage = stageAfterSend(thread.stage, message.kind);
  const followUpOn = stageInfo(stage).open ? nextFollowUp(message.kind, followUps, todayString(at)) : null;
  await tx.outreachThread.update({
    where: { id: thread.id },
    data: { stage, lastSentAt: at, followUpOn: followUpOn ? day(followUpOn) : null },
  });
}

/** "Mark as sent": the band sent this draft from their own email. */
export async function markSentManually(bandId: string, messageId: string, now: Date = new Date()): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const message = await tx.outreachMessage.findFirst({
      where: { id: messageId, status: { in: ['draft', 'failed', 'scheduled'] }, kind: { not: 'reply' }, thread: { bandId } },
      select: { id: true, kind: true, thread: { select: { id: true, stage: true, contact: { select: { email: true } } } } },
    });
    if (!message) return false;
    await recordSent(tx, message.thread, message, 'manual', now, message.thread.contact.email);
    return true;
  });
}

/** "Log a reply": what they wrote back. Moves an open thread to Replied and calls off follow-ups. */
export async function logReply(
  bandId: string,
  userId: string,
  threadId: string,
  input: { subject: string; body: string; date: string },
): Promise<Result<'notFound'>> {
  return prisma.$transaction(async (tx) => {
    const thread = await tx.outreachThread.findFirst({ where: { id: threadId, bandId }, select: { id: true, stage: true } });
    if (!thread) return { ok: false, error: 'notFound' } as const;
    const created = await tx.outreachMessage.create({
      data: {
        threadId,
        kind: 'reply',
        status: 'sent',
        sentVia: 'manual',
        subject: input.subject,
        body: input.body,
        sentAt: day(input.date),
        createdById: userId,
      },
    });
    const moves = thread.stage === 'to_pitch' || stageInfo(thread.stage).open;
    await tx.outreachThread.update({
      where: { id: threadId },
      data: { followUpOn: null, ...(moves ? { stage: 'replied' as const } : {}) },
    });
    await cancelScheduled(tx, { id: threadId });
    return { ok: true, id: created.id } as const;
  });
}

/** Puts a scheduled email back to draft. */
export async function cancelSchedule(bandId: string, messageId: string): Promise<boolean> {
  const { count } = await prisma.outreachMessage.updateMany({
    where: { id: messageId, status: 'scheduled', thread: { bandId } },
    data: { status: 'draft', scheduledFor: null },
  });
  return count > 0;
}

/** Marks a contact do-not-contact (or not). Opting out calls off their scheduled emails. */
export async function setOptedOut(bandId: string, contactId: string, optedOut: boolean): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.contact.updateMany({ where: { id: contactId, bandId }, data: { optedOut } });
    if (count > 0 && optedOut) await cancelScheduled(tx, { contactId, bandId });
    return count > 0;
  });
}

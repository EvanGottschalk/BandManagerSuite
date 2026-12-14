'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { AI_ERROR_COPY, OUTREACH_COPY, SEND_ERROR_COPY, VALIDATION_COPY } from '@config/copy';
import { GIGS_TABS } from '@config/gigs';
import {
  ADD_CONTACTS_SEARCH_LIMIT,
  CAMPAIGN_PARAMS,
  CAMPAIGN_ROUTE_PREFIX,
  CONTACT_IMPORT_FIELDS,
  CONTACT_IMPORT_LIMITS,
  DIRECT_ROUTE_PREFIX,
  OUTREACH_LIMITS,
} from '@config/outreach';
import type { ContactType, OutreachStage } from '@/generated/prisma/enums';
import { gigName } from '@/lib/gigs/gigs';
import { parseCsv } from '@/lib/music/csv';
import { normalizeContactRows, type ContactDraft, type ContactMapping, type ContactSkipReason } from '@/lib/outreach/contactImport';
import { aiErrorMessage } from '@/server/ai/client';
import { getBudgetStatus, recordUsage } from '@/server/ai/usage';
import { authorizeBand } from '@/server/auth/guard';
import { prisma } from '@/server/db/client';
import { firstErrorPerField, formString, type ActionResult } from '@/server/forms';
import { daySchema } from '@/server/gigs/schema';
import {
  addContactsToCampaign,
  cancelSchedule,
  deleteMessage,
  logReply,
  markSentManually,
  saveCampaign,
  saveDraft,
  setFollowUp,
  setOptedOut,
  setThreadNotes,
  setThreadStage,
} from './campaigns';
import { importContacts, saveOutreachContact } from './contacts';
import { generateOutreachEmail, loadOutreachMaterial } from './pitch';
import { contactWhere, existingEmails, getThread, matchingContactIds, type ContactFilters, type ThreadDetail } from './queries';
import {
  CAMPAIGN_FORM_FIELDS,
  OUTREACH_CONTACT_FORM_FIELDS,
  campaignFormSchema,
  contactTypeSchema,
  draftSchema,
  emailSchema,
  followUpDaySchema,
  outreachContactFormSchema,
  outreachStageSchema,
  pitchRequestSchema,
  threadNotesSchema,
  type CampaignFormState,
  type OutreachContactFormState,
} from './schema';
import { scheduleOutreachMessage, sendOutreachMessage, type SendProblem } from './send';

// Server actions for Direct Promotion. Members and owners write; viewers can only read threads.

function revalidateOutreach(alsoGigs = false) {
  revalidatePath(DIRECT_ROUTE_PREFIX, 'layout');
  if (alsoGigs) revalidatePath(GIGS_TABS[0].href, 'layout'); // Booking contacts show on venue pages
}

function readValues<F extends string>(formData: FormData, fields: readonly F[]): Record<F, string> {
  return Object.fromEntries(fields.map((f) => [f, formString(formData, f)])) as Record<F, string>;
}

const idSchema = z.string().min(1).max(100);
const fail = (error: string) => ({ ok: false as const, error });
const denied = () => fail(VALIDATION_COPY.notAllowed);

// --- Contacts -----------------------------------------------------------------------------

export async function saveOutreachContactAction(_prev: OutreachContactFormState, formData: FormData): Promise<OutreachContactFormState> {
  const bandId = formString(formData, 'bandId');
  const contactId = formString(formData, 'contactId');
  const values = readValues(formData, OUTREACH_CONTACT_FORM_FIELDS);

  const access = await authorizeBand(bandId, 'member');
  if (!access) return { formError: VALIDATION_COPY.notAllowed, values };
  const parsed = outreachContactFormSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: firstErrorPerField(parsed.error), values };

  const result = await saveOutreachContact(bandId, parsed.data, { id: contactId || null });
  if (!result.ok) {
    if (result.error === 'duplicate') return { fieldErrors: { email: OUTREACH_COPY.duplicateEmail(result.existing.name) }, values };
    return { formError: result.error === 'limit' ? VALIDATION_COPY.tooManyContacts : VALIDATION_COPY.notFound, values };
  }
  revalidateOutreach(true);
  return { savedAt: Date.now(), contactId: result.id };
}

export async function deleteOutreachContactAction(bandId: string, contactId: string): Promise<ActionResult> {
  if (!(await authorizeBand(bandId, 'member'))) return denied();
  await prisma.contact.deleteMany({ where: { id: contactId, bandId } });
  revalidateOutreach(true);
  return { ok: true };
}

export async function setOptedOutAction(bandId: string, contactId: string, optedOut: boolean): Promise<ActionResult> {
  if (!(await authorizeBand(bandId, 'member'))) return denied();
  if (!(await setOptedOut(bandId, contactId, optedOut === true))) return fail(VALIDATION_COPY.notFound);
  revalidateOutreach();
  return { ok: true };
}

export type ContactImportPreview = {
  ok: true;
  total: number;
  ready: number;
  skipped: Record<ContactSkipReason, number>;
  sample: ContactDraft[];
  imported?: { created: number; duplicates: number; overLimit: number };
};

const mappingSchema = z.record(z.enum(CONTACT_IMPORT_FIELDS.map((f) => f.id) as [string, ...string[]]), z.string().max(200));

/**
 * Contact CSV import. `dryRun` returns a preview (counts, why rows are skipped, a sample);
 * otherwise saves the contacts. The CSV is read on the server, like the stats import.
 */
export async function importContactsAction(
  bandId: string,
  request: { csv: string; mapping: ContactMapping; defaultType: ContactType; dryRun: boolean },
): Promise<ContactImportPreview | { ok: false; error: string }> {
  if (!(await authorizeBand(bandId, 'member'))) return denied();
  const mapping = mappingSchema.safeParse(request.mapping);
  const defaultType = contactTypeSchema.safeParse(request.defaultType);
  if (!mapping.success || !defaultType.success || typeof request.csv !== 'string') return fail(VALIDATION_COPY.generic);
  if (request.csv.length > CONTACT_IMPORT_LIMITS.maxFileBytes) return fail(OUTREACH_COPY.importTooBig);
  if (!mapping.data.name && !mapping.data.organization) return fail(OUTREACH_COPY.importNeedsName);

  const table = parseCsv(request.csv, CONTACT_IMPORT_LIMITS.maxRows);
  const { contacts, skipped } = normalizeContactRows(table, mapping.data as ContactMapping, {
    defaultType: defaultType.data,
    existingEmails: await existingEmails(bandId),
  });
  const reasons: Record<ContactSkipReason, number> = { noName: 0, badEmail: 0, duplicate: 0 };
  for (const s of skipped) reasons[s.reason] += 1;
  const preview: ContactImportPreview = {
    ok: true,
    total: table.rows.length,
    ready: contacts.length,
    skipped: reasons,
    sample: contacts.slice(0, CONTACT_IMPORT_LIMITS.previewRows),
  };
  if (request.dryRun) return preview;
  const imported = await importContacts(bandId, contacts);
  revalidateOutreach(true);
  return { ...preview, imported };
}

// --- Campaigns ----------------------------------------------------------------------------

export async function saveCampaignAction(_prev: CampaignFormState, formData: FormData): Promise<CampaignFormState> {
  const bandId = formString(formData, 'bandId');
  const campaignId = formString(formData, 'campaignId');
  const values = readValues(formData, CAMPAIGN_FORM_FIELDS);

  const access = await authorizeBand(bandId, 'member');
  if (!access) return { formError: VALIDATION_COPY.notAllowed, values };
  const parsed = campaignFormSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: firstErrorPerField(parsed.error), values };

  const result = await saveCampaign(bandId, access.user.id, parsed.data, { id: campaignId || null });
  if (!result.ok) {
    const formError = { notFound: VALIDATION_COPY.notFound, release: VALIDATION_COPY.notFound, gig: VALIDATION_COPY.notFound, limit: VALIDATION_COPY.tooManyCampaigns }[result.error];
    return { formError, values };
  }
  revalidateOutreach();
  return { savedAt: Date.now(), campaignId: result.id };
}

export async function deleteCampaignAction(bandId: string, campaignId: string): Promise<ActionResult> {
  if (!(await authorizeBand(bandId, 'member'))) return denied();
  await prisma.campaign.deleteMany({ where: { id: campaignId, bandId } });
  revalidateOutreach();
  return { ok: true };
}

export async function setCampaignArchivedAction(bandId: string, campaignId: string, archived: boolean): Promise<ActionResult> {
  if (!(await authorizeBand(bandId, 'member'))) return denied();
  const { count } = await prisma.campaign.updateMany({ where: { id: campaignId, bandId }, data: { archived: archived === true } });
  if (count === 0) return fail(VALIDATION_COPY.notFound);
  revalidateOutreach();
  return { ok: true };
}

const filtersSchema = z.object({
  query: z.string().max(200).nullable(),
  type: contactTypeSchema.nullable(),
  genre: z.string().max(100).nullable(),
  location: z.string().max(200).nullable(),
  tag: z.string().max(100).nullable(),
});

/** Adds the picked contacts (or every contact matching `filters`) to a campaign. */
export async function addToCampaignAction(
  bandId: string,
  campaignId: string,
  who: { ids: string[] } | { filters: ContactFilters },
): Promise<{ ok: true; added: number; skipped: number } | { ok: false; error: string }> {
  if (!(await authorizeBand(bandId, 'member'))) return denied();
  let ids: string[];
  if ('ids' in who) {
    const parsed = z.array(idSchema).max(OUTREACH_LIMITS.addToCampaignMax).safeParse(who.ids);
    if (!parsed.success) return fail(OUTREACH_COPY.tooManyAtOnce(OUTREACH_LIMITS.addToCampaignMax));
    ids = parsed.data;
  } else {
    const parsed = filtersSchema.safeParse(who.filters);
    if (!parsed.success) return fail(VALIDATION_COPY.generic);
    ids = await matchingContactIds(bandId, parsed.data, OUTREACH_LIMITS.addToCampaignMax + 1);
    if (ids.length > OUTREACH_LIMITS.addToCampaignMax) return fail(OUTREACH_COPY.tooManyAtOnce(OUTREACH_LIMITS.addToCampaignMax));
  }
  const result = await addContactsToCampaign(bandId, campaignId, ids);
  if (!result.ok) return fail(result.error === 'full' ? VALIDATION_COPY.campaignFull : VALIDATION_COPY.notFound);
  revalidateOutreach();
  return { ok: true, added: result.added, skipped: result.skipped };
}

export type ContactPick = {
  id: string;
  name: string;
  type: ContactType;
  organization: string | null;
  location: string | null;
  hasEmail: boolean;
  optedOut: boolean;
};

/** Contacts for the "Add contacts" dialog: matching the search, not already in the campaign. */
export async function searchContactsAction(
  bandId: string,
  request: { query: string; type: ContactType | null; campaignId: string },
): Promise<{ ok: true; items: ContactPick[]; more: boolean } | { ok: false; error: string }> {
  if (!(await authorizeBand(bandId, 'member'))) return denied();
  const filters = filtersSchema.safeParse({ query: request.query || null, type: request.type, genre: null, location: null, tag: null });
  if (!filters.success) return fail(VALIDATION_COPY.generic);
  const rows = await prisma.contact.findMany({
    where: { ...contactWhere(bandId, filters.data), outreach: { none: { campaignId: request.campaignId } } },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    take: ADD_CONTACTS_SEARCH_LIMIT + 1,
    select: { id: true, name: true, type: true, organization: true, location: true, email: true, optedOut: true },
  });
  return {
    ok: true,
    more: rows.length > ADD_CONTACTS_SEARCH_LIMIT,
    items: rows.slice(0, ADD_CONTACTS_SEARCH_LIMIT).map(({ email, ...c }) => ({ ...c, hasEmail: Boolean(email) })),
  };
}

export async function removeFromCampaignAction(bandId: string, threadId: string): Promise<ActionResult> {
  if (!(await authorizeBand(bandId, 'member'))) return denied();
  await prisma.outreachThread.deleteMany({ where: { id: threadId, bandId } });
  revalidateOutreach();
  return { ok: true };
}

// --- One conversation ---------------------------------------------------------------------

/** A thread with all its messages (for the conversation dialog). Viewers too. */
export async function loadThreadAction(bandId: string, threadId: string): Promise<ThreadDetail | null> {
  if (!(await authorizeBand(bandId, 'viewer'))) return null;
  return getThread(bandId, threadId);
}

export async function setStageAction(bandId: string, threadId: string, stage: OutreachStage): Promise<ActionResult> {
  if (!(await authorizeBand(bandId, 'member'))) return denied();
  const parsed = outreachStageSchema.safeParse(stage);
  if (!parsed.success || !(await setThreadStage(bandId, threadId, parsed.data))) return fail(VALIDATION_COPY.notFound);
  revalidateOutreach();
  return { ok: true };
}

export async function setFollowUpAction(bandId: string, threadId: string, day: string): Promise<ActionResult> {
  if (!(await authorizeBand(bandId, 'member'))) return denied();
  const parsed = followUpDaySchema.safeParse(day);
  if (!parsed.success) return fail(VALIDATION_COPY.invalidDate);
  if (!(await setFollowUp(bandId, threadId, parsed.data))) return fail(VALIDATION_COPY.notFound);
  revalidateOutreach();
  return { ok: true };
}

export async function setThreadNotesAction(bandId: string, threadId: string, notes: string): Promise<ActionResult> {
  if (!(await authorizeBand(bandId, 'member'))) return denied();
  const parsed = threadNotesSchema.safeParse(notes);
  if (!parsed.success) return fail(VALIDATION_COPY.tooLong);
  if (!(await setThreadNotes(bandId, threadId, parsed.data))) return fail(VALIDATION_COPY.notFound);
  revalidateOutreach();
  return { ok: true };
}

export type DraftResult = { ok: true; id: string; subject: string; body: string } | { ok: false; error: string };

/** Saves the thread's draft (edits to an AI draft keep the "AI" mark off once a person has saved it). */
export async function saveDraftAction(
  bandId: string,
  threadId: string,
  draft: { kind: 'pitch' | 'follow_up'; subject: string; body: string; messageId: string | null },
): Promise<DraftResult> {
  const access = await authorizeBand(bandId, 'member');
  if (!access) return denied();
  const parsed = draftSchema.safeParse(draft);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? VALIDATION_COPY.generic);
  const result = await saveDraft(bandId, access.user.id, threadId, parsed.data, { messageId: draft.messageId });
  if (!result.ok) return fail(VALIDATION_COPY.notFound);
  revalidateOutreach();
  return { ok: true, id: result.id, subject: parsed.data.subject, body: parsed.data.body };
}

export async function deleteMessageAction(bandId: string, messageId: string): Promise<ActionResult> {
  if (!(await authorizeBand(bandId, 'member'))) return denied();
  if (!(await deleteMessage(bandId, messageId))) return fail(VALIDATION_COPY.notFound);
  revalidateOutreach();
  return { ok: true };
}

/** Writes this contact's pitch or follow-up with Claude and saves it as the thread's draft. */
export async function draftWithAiAction(
  bandId: string,
  threadId: string,
  request: { kind: 'pitch' | 'follow_up'; notes: string },
): Promise<DraftResult> {
  const access = await authorizeBand(bandId, 'member');
  if (!access) return denied();
  const parsed = pitchRequestSchema.safeParse(request);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? VALIDATION_COPY.generic);
  if ((await getBudgetStatus(bandId)).exhausted) return fail(AI_ERROR_COPY.budgetExhausted);

  const loaded = await loadOutreachMaterial(bandId, threadId, parsed.data);
  if (!loaded.ok) return fail(VALIDATION_COPY.notFound);
  if (loaded.optedOut) return fail(OUTREACH_COPY.optedOutNotice);
  try {
    const result = await generateOutreachEmail(loaded.material, (model, usage) =>
      recordUsage({ bandId, userId: access.user.id, task: 'outreach', model, usage }),
    );
    if (!result.ok) return result;
    const saved = await saveDraft(
      bandId,
      access.user.id,
      threadId,
      { kind: parsed.data.kind, subject: result.subject.slice(0, OUTREACH_LIMITS.subjectMaxLength), body: result.body.slice(0, OUTREACH_LIMITS.bodyMaxLength) },
      { aiDrafted: true },
    );
    if (!saved.ok) return fail(VALIDATION_COPY.notFound);
    revalidateOutreach();
    return { ok: true, id: saved.id, subject: result.subject, body: result.body };
  } catch (error) {
    return fail(aiErrorMessage(error));
  }
}

function sendError(problem: SendProblem | 'past' | 'tooFar', detail?: string): string {
  const text = SEND_ERROR_COPY[problem];
  return problem === 'rejected' && detail ? `${text} (${detail})` : text;
}

/** Sends a draft now from the app. */
export async function sendMessageAction(bandId: string, messageId: string): Promise<ActionResult> {
  if (!(await authorizeBand(bandId, 'member'))) return denied();
  const result = await sendOutreachMessage(messageId, bandId);
  revalidateOutreach();
  return result.ok ? { ok: true } : fail(sendError(result.error, result.detail));
}

/** Schedules a draft (`at`: an ISO date-time from the browser, in the user's time zone). */
export async function scheduleMessageAction(bandId: string, messageId: string, at: string): Promise<ActionResult> {
  if (!(await authorizeBand(bandId, 'member'))) return denied();
  const when = new Date(at);
  if (Number.isNaN(when.getTime())) return fail(VALIDATION_COPY.invalidDate);
  const result = await scheduleOutreachMessage(bandId, messageId, when);
  revalidateOutreach();
  return result.ok ? { ok: true } : fail(sendError(result.error));
}

export async function cancelScheduleAction(bandId: string, messageId: string): Promise<ActionResult> {
  if (!(await authorizeBand(bandId, 'member'))) return denied();
  if (!(await cancelSchedule(bandId, messageId))) return fail(VALIDATION_COPY.notFound);
  revalidateOutreach();
  return { ok: true };
}

/** "Mark as sent": the band sent it from their own email. */
export async function markSentAction(bandId: string, messageId: string): Promise<ActionResult> {
  if (!(await authorizeBand(bandId, 'member'))) return denied();
  if (!(await markSentManually(bandId, messageId))) return fail(VALIDATION_COPY.notFound);
  revalidateOutreach();
  return { ok: true };
}

export async function logReplyAction(
  bandId: string,
  threadId: string,
  reply: { subject: string; body: string; date: string },
): Promise<ActionResult> {
  const access = await authorizeBand(bandId, 'member');
  if (!access) return denied();
  const parsed = emailSchema.extend({ date: daySchema }).safeParse(reply);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? VALIDATION_COPY.generic);
  const result = await logReply(bandId, access.user.id, threadId, parsed.data);
  if (!result.ok) return fail(VALIDATION_COPY.notFound);
  revalidateOutreach();
  return { ok: true };
}

// --- From Gigs: save a booking pitch to Direct Promotion -----------------------------------

/**
 * Saves a booking pitch (Gigs → Draft pitch) as a draft in Direct Promotion, so it can be sent
 * and followed up there. Uses the gig's campaign (or the venue's booking campaign), creating it
 * if needed. Returns the campaign page to open.
 */
export async function saveBookingPitchAction(
  bandId: string,
  pitch: { venueId: string; gigId: string | null; contactId: string; subject: string; body: string },
): Promise<{ ok: true; href: string } | { ok: false; error: string }> {
  const access = await authorizeBand(bandId, 'member');
  if (!access) return denied();
  const email = emailSchema.safeParse(pitch);
  if (!email.success) return fail(email.error.issues[0]?.message ?? VALIDATION_COPY.generic);
  const [venue, gig, contact] = await Promise.all([
    prisma.venue.findFirst({ where: { id: pitch.venueId, bandId }, select: { id: true, name: true } }),
    pitch.gigId ? prisma.gig.findFirst({ where: { id: pitch.gigId, bandId }, select: { id: true, title: true } }) : null,
    prisma.contact.findFirst({ where: { id: pitch.contactId, bandId }, select: { id: true, optedOut: true } }),
  ]);
  if (!venue || !contact || (pitch.gigId && !gig)) return fail(VALIDATION_COPY.notFound);
  if (contact.optedOut) return fail(OUTREACH_COPY.optedOutNotice);

  const name = gig
    ? OUTREACH_COPY.bookingCampaignName(gigName({ title: gig.title, venueName: venue.name }))
    : OUTREACH_COPY.bookingCampaignName(venue.name);
  let campaign = await prisma.campaign.findFirst({
    where: gig ? { bandId, gigId: gig.id, archived: false } : { bandId, name, archived: false },
    orderBy: { updatedAt: 'desc' },
    select: { id: true },
  });
  if (!campaign) {
    const created = await saveCampaign(bandId, access.user.id, {
      name,
      goal: gig ? 'gig' : 'general',
      releaseId: null,
      gigId: gig?.id ?? null,
      brief: null,
      startDate: null,
      endDate: null,
    });
    if (!created.ok) return fail(created.error === 'limit' ? VALIDATION_COPY.tooManyCampaigns : VALIDATION_COPY.notFound);
    campaign = { id: created.id };
  }
  const added = await addContactsToCampaign(bandId, campaign.id, [contact.id]);
  if (!added.ok) return fail(added.error === 'full' ? VALIDATION_COPY.campaignFull : VALIDATION_COPY.notFound);
  const thread = await prisma.outreachThread.findFirst({ where: { campaignId: campaign.id, contactId: contact.id }, select: { id: true } });
  if (!thread) return fail(VALIDATION_COPY.generic);
  const saved = await saveDraft(bandId, access.user.id, thread.id, { kind: 'pitch', ...email.data }, { aiDrafted: true });
  if (!saved.ok) return fail(VALIDATION_COPY.generic);
  revalidateOutreach();
  return { ok: true, href: `${CAMPAIGN_ROUTE_PREFIX}/${campaign.id}?${CAMPAIGN_PARAMS.thread}=${thread.id}` };
}

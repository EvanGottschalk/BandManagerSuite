import { z } from 'zod';
import { AI_CHAT_LIMITS, AI_CONTEXT_LIMITS } from '@config/ai';
import { TOOL_DESCRIPTIONS, TOOL_FIELD_DESCRIPTIONS as F, TOOL_RESULT_TEXT } from '@config/ai_prompts';
import { CONTACT_LIMITS, CONTACT_TYPES } from '@config/contacts';
import {
  CAMPAIGN_GOALS,
  CAMPAIGN_PARAMS,
  CAMPAIGN_ROUTE_PREFIX,
  DIRECT_CONTACTS_ROUTE,
  LIST_SEPARATOR,
  OUTREACH_LIMITS,
  OUTREACH_PITCH,
} from '@config/outreach';
import type { CampaignGoal, ContactType } from '@/generated/prisma/enums';
import { todayString } from '@/lib/gigs/gigs';
import { normalizeTitle } from '@/lib/music/importer';
import { roleAtLeast } from '@/server/auth/access';
import { prisma } from '@/server/db/client';
import { daySchema } from '@/server/gigs/schema';
import { addContactsToCampaign, saveCampaign, saveDraft } from '@/server/outreach/campaigns';
import { saveOutreachContact } from '@/server/outreach/contacts';
import { loadOutreachMaterial } from '@/server/outreach/pitch';
import { contactWhere, getCampaign, listCampaigns } from '@/server/outreach/queries';
import { campaignFormSchema, outreachContactFormSchema } from '@/server/outreach/schema';
import { defineTool } from './types';

// Direct Promotion tools (Phase 6): look up contacts and campaigns, gather the facts for an
// email, and (after the user confirms) add contacts and campaigns and save drafts. Nothing here
// sends email: drafts wait for the user in the campaign's Review drafts.

const contactTypes = CONTACT_TYPES.map((t) => t.id) as [ContactType, ...ContactType[]];
const goals = CAMPAIGN_GOALS.map((g) => g.id) as [CampaignGoal, ...CampaignGoal[]];
const id = z.string().trim().min(1).max(AI_CHAT_LIMITS.idMaxChars);
const clip = (text: string | null, max: number) => (text && text.length > max ? `${text.slice(0, max)}…` : text);
const threadHref = (campaignId: string, threadId: string) => `${CAMPAIGN_ROUTE_PREFIX}/${campaignId}?${CAMPAIGN_PARAMS.thread}=${threadId}`;

/** A campaign by id or name (any case). Lists the band's campaigns when nothing matches. */
async function findCampaign(bandId: string, ref: string) {
  const campaigns = await prisma.campaign.findMany({
    where: { bandId },
    orderBy: { updatedAt: 'desc' },
    select: { id: true, name: true, archived: true },
  });
  const key = normalizeTitle(ref);
  const found = campaigns.find((c) => c.id === ref) ?? campaigns.find((c) => normalizeTitle(c.name) === key);
  if (found) return { ok: true as const, campaign: found };
  return {
    ok: false as const,
    error: {
      message: TOOL_RESULT_TEXT.campaignNotFound,
      campaigns: campaigns.filter((c) => !c.archived).slice(0, AI_CONTEXT_LIMITS.campaignsListed).map((c) => c.name),
    },
  };
}

export const searchContactsTool = defineTool({
  name: 'search_contacts',
  kind: 'read',
  description: TOOL_DESCRIPTIONS.search_contacts,
  schema: z.object({
    query: z.string().trim().max(OUTREACH_LIMITS.searchMaxLength).optional().describe(F.contactQuery),
    type: z.enum(contactTypes).optional().describe(F.contactType),
    genre: z.string().trim().max(OUTREACH_LIMITS.tagMaxLength).optional().describe(F.contactGenre),
    location: z.string().trim().max(OUTREACH_LIMITS.locationMaxLength).optional().describe(F.contactLocation),
    tag: z.string().trim().max(OUTREACH_LIMITS.tagMaxLength).optional().describe(F.contactTag),
    limit: z.number().int().min(1).max(AI_CONTEXT_LIMITS.contactsMax).optional().describe(F.contactsLimit),
  }),
  run: async (ctx, input) => {
    // Genres and tags are stored as typed; match them in any case.
    const all = await prisma.contact.findMany({ where: { bandId: ctx.bandId }, select: { genres: true, tags: true } });
    const exact = (value: string | undefined, pick: (c: { genres: string[]; tags: string[] }) => string[]) =>
      value ? (all.flatMap(pick).find((v) => v.toLowerCase() === value.toLowerCase()) ?? value) : null;
    const where = contactWhere(ctx.bandId, {
      query: input.query || null,
      type: input.type ?? null,
      genre: exact(input.genre, (c) => c.genres),
      location: input.location || null,
      tag: exact(input.tag, (c) => c.tags),
    });
    const limit = input.limit ?? AI_CONTEXT_LIMITS.contactsDefault;
    const [count, rows] = await Promise.all([
      prisma.contact.count({ where }),
      prisma.contact.findMany({
        where,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        take: limit,
        include: {
          venue: { select: { name: true } },
          outreach: { select: { stage: true, campaign: { select: { name: true } } } },
        },
      }),
    ]);
    if (rows.length === 0) return { status: 'ok', data: { note: TOOL_RESULT_TEXT.noContactsFound } };
    return {
      status: 'ok',
      data: {
        matching: count,
        shown: rows.length,
        contacts: rows.map((c) => ({
          id: c.id,
          name: c.name,
          type: c.type,
          organization: c.organization,
          location: c.location,
          genres: c.genres,
          tags: c.tags,
          hasEmail: Boolean(c.email),
          doNotContact: c.optedOut,
          venue: c.venue?.name ?? null,
          notes: clip(c.notes, AI_CONTEXT_LIMITS.contactNotesChars),
          campaigns: c.outreach.map((t) => ({ campaign: t.campaign.name, stage: t.stage })),
        })),
      },
    };
  },
});

export const getCampaignsTool = defineTool({
  name: 'get_campaigns',
  kind: 'read',
  description: TOOL_DESCRIPTIONS.get_campaigns,
  schema: z.object({
    includeArchived: z.boolean().optional().describe(F.includeArchived),
  }),
  run: async (ctx, input) => {
    const today = todayString();
    const lists = await Promise.all([
      listCampaigns(ctx.bandId, { archived: false, today }),
      input.includeArchived ? listCampaigns(ctx.bandId, { archived: true, today }) : Promise.resolve([]),
    ]);
    const campaigns = lists.flat().slice(0, AI_CONTEXT_LIMITS.campaignsListed);
    return {
      status: 'ok',
      data: {
        today,
        campaigns: campaigns.map((c) => ({
          id: c.id,
          name: c.name,
          goal: c.goal,
          release: c.releaseTitle,
          gig: c.gigLabel,
          dates: { start: c.startDate, end: c.endDate },
          archived: c.archived,
          stages: c.counts,
          draftsWaiting: c.drafts,
          scheduled: c.scheduled,
          followUpsDue: c.due,
          href: `${CAMPAIGN_ROUTE_PREFIX}/${c.id}`,
        })),
      },
    };
  },
});

export const getCampaignTool = defineTool({
  name: 'get_campaign',
  kind: 'read',
  description: TOOL_DESCRIPTIONS.get_campaign,
  schema: z.object({ campaign: z.string().trim().min(1).max(OUTREACH_LIMITS.campaignNameMaxLength).describe(F.campaign) }),
  run: async (ctx, input) => {
    const found = await findCampaign(ctx.bandId, input.campaign);
    if (!found.ok) return { status: 'error', data: found.error };
    const today = todayString();
    const c = await getCampaign(ctx.bandId, found.campaign.id, today);
    if (!c) return { status: 'error', data: TOOL_RESULT_TEXT.failed };
    return {
      status: 'ok',
      data: {
        today,
        id: c.id,
        name: c.name,
        goal: c.goal,
        release: c.releaseTitle,
        gig: c.gigLabel,
        brief: c.brief,
        dates: { start: c.startDate, end: c.endDate },
        archived: c.archived,
        href: `${CAMPAIGN_ROUTE_PREFIX}/${c.id}`,
        contacts: c.threads.slice(0, AI_CONTEXT_LIMITS.campaignThreads).map((t) => ({
          contactId: t.contactId,
          name: t.contactName,
          type: t.contactType,
          organization: t.organization,
          hasEmail: Boolean(t.email),
          doNotContact: t.optedOut,
          stage: t.stage,
          emailsSent: t.sent,
          lastSentAt: t.lastSentAt,
          followUpOn: t.followUpOn,
          notes: t.notes,
          waiting: t.draft
            ? {
                status: t.draft.status,
                kind: t.draft.kind,
                subject: t.draft.subject,
                body: clip(t.draft.body, AI_CONTEXT_LIMITS.messagePreviewChars),
              }
            : null,
        })),
      },
    };
  },
});

export const getOutreachFactsTool = defineTool({
  name: 'get_outreach_facts',
  kind: 'read',
  description: TOOL_DESCRIPTIONS.get_outreach_facts,
  schema: z.object({
    campaign: z.string().trim().min(1).max(OUTREACH_LIMITS.campaignNameMaxLength).describe(F.campaign),
    contactId: id.describe(F.contactId),
    kind: z.enum(['pitch', 'follow_up']).optional().describe(F.draftKind),
    notes: z.string().trim().max(OUTREACH_PITCH.notesMaxLength).optional().describe(F.outreachNotes),
  }),
  run: async (ctx, input) => {
    const found = await findCampaign(ctx.bandId, input.campaign);
    if (!found.ok) return { status: 'error', data: found.error };
    const thread = await prisma.outreachThread.findFirst({
      where: { bandId: ctx.bandId, campaignId: found.campaign.id, contactId: input.contactId },
      select: { id: true },
    });
    if (!thread) {
      const contact = await prisma.contact.findFirst({ where: { id: input.contactId, bandId: ctx.bandId }, select: { id: true } });
      return { status: 'error', data: contact ? TOOL_RESULT_TEXT.contactNotInCampaign : TOOL_RESULT_TEXT.contactIdNotFound };
    }
    const loaded = await loadOutreachMaterial(ctx.bandId, thread.id, { kind: input.kind ?? 'pitch', notes: input.notes ?? '' });
    if (!loaded.ok) return { status: 'error', data: TOOL_RESULT_TEXT.failed };
    if (loaded.optedOut) return { status: 'error', data: TOOL_RESULT_TEXT.contactOptedOut };
    // The band's profile is already in the chat context, so it's left out here.
    const facts: Partial<typeof loaded.material> = { ...loaded.material };
    delete facts.bandContext;
    return { status: 'ok', data: { instructions: TOOL_RESULT_TEXT.outreachFacts, hasEmail: Boolean(loaded.contactEmail), ...facts } };
  },
});

export const addContactTool = defineTool({
  name: 'add_contact',
  kind: 'write',
  description: TOOL_DESCRIPTIONS.add_contact,
  schema: z.object({
    type: z.enum(contactTypes).describe(F.newContactType),
    name: z.string().trim().min(1).max(CONTACT_LIMITS.nameMaxLength).describe(F.contactName),
    organization: z.string().trim().max(CONTACT_LIMITS.organizationMaxLength).optional().describe(F.organization),
    email: z.string().trim().max(CONTACT_LIMITS.emailMaxLength).optional().describe(F.email),
    website: z.string().trim().max(CONTACT_LIMITS.websiteMaxLength).optional().describe(F.website),
    location: z.string().trim().max(OUTREACH_LIMITS.locationMaxLength).optional().describe(F.location),
    genres: z.array(z.string().trim().max(OUTREACH_LIMITS.tagMaxLength)).max(OUTREACH_LIMITS.genresMax).optional().describe(F.genres),
    tags: z.array(z.string().trim().max(OUTREACH_LIMITS.tagMaxLength)).max(OUTREACH_LIMITS.tagsMax).optional().describe(F.tags),
    notes: z.string().trim().max(CONTACT_LIMITS.notesMaxLength).optional().describe(F.contactNotes),
  }),
  run: async (ctx, input) => {
    if (!roleAtLeast(ctx.role, 'member')) return { status: 'error', data: TOOL_RESULT_TEXT.notAllowed };
    // Same checks as the contact form.
    const parsed = outreachContactFormSchema.safeParse({
      type: input.type,
      name: input.name,
      organization: input.organization ?? '',
      email: input.email ?? '',
      phone: '',
      website: input.website ?? '',
      location: input.location ?? '',
      genres: (input.genres ?? []).join(LIST_SEPARATOR),
      tags: (input.tags ?? []).join(LIST_SEPARATOR),
      notes: input.notes ?? '',
      optedOut: '',
    });
    if (!parsed.success) return { status: 'error', data: { message: TOOL_RESULT_TEXT.invalidInput, issues: parsed.error.issues } };
    const saved = await saveOutreachContact(ctx.bandId, parsed.data);
    if (!saved.ok) {
      if (saved.error === 'duplicate') {
        return { status: 'error', data: { message: TOOL_RESULT_TEXT.duplicateEmail, contactId: saved.existing.id, name: saved.existing.name } };
      }
      return { status: 'error', data: saved.error === 'limit' ? TOOL_RESULT_TEXT.contactLimit : TOOL_RESULT_TEXT.failed };
    }
    return { status: 'ok', data: { saved: true, contactId: saved.id, href: `${DIRECT_CONTACTS_ROUTE}/${saved.id}` } };
  },
});

export const createCampaignTool = defineTool({
  name: 'create_campaign',
  kind: 'write',
  description: TOOL_DESCRIPTIONS.create_campaign,
  schema: z.object({
    name: z.string().trim().min(1).max(OUTREACH_LIMITS.campaignNameMaxLength).describe(F.campaignName),
    goal: z.enum(goals).describe(F.campaignGoal),
    release: z.string().trim().max(AI_CHAT_LIMITS.idMaxChars).optional().describe(F.campaignRelease),
    gigId: id.optional().describe(F.campaignGig),
    brief: z.string().trim().max(OUTREACH_LIMITS.briefMaxLength).optional().describe(F.campaignBrief),
    startDate: daySchema.optional().describe(F.day),
    endDate: daySchema.optional().describe(F.day),
  }),
  run: async (ctx, input) => {
    if (!roleAtLeast(ctx.role, 'member')) return { status: 'error', data: TOOL_RESULT_TEXT.notAllowed };
    let releaseId = '';
    if (input.goal === 'release' && input.release) {
      const releases = await prisma.release.findMany({ where: { bandId: ctx.bandId }, select: { id: true, title: true } });
      const key = normalizeTitle(input.release);
      const found = releases.find((r) => r.id === input.release) ?? releases.find((r) => normalizeTitle(r.title) === key);
      if (!found) return { status: 'error', data: TOOL_RESULT_TEXT.releaseNotFound };
      releaseId = found.id;
    }
    // Same checks as the campaign form (dates in order; the link matches the goal).
    const parsed = campaignFormSchema.safeParse({
      name: input.name,
      goal: input.goal,
      releaseId,
      gigId: input.goal === 'gig' ? (input.gigId ?? '') : '',
      brief: input.brief ?? '',
      startDate: input.startDate ?? '',
      endDate: input.endDate ?? '',
    });
    if (!parsed.success) return { status: 'error', data: { message: TOOL_RESULT_TEXT.invalidInput, issues: parsed.error.issues } };
    const saved = await saveCampaign(ctx.bandId, ctx.userId, parsed.data);
    if (!saved.ok) {
      const error = {
        limit: TOOL_RESULT_TEXT.campaignLimit,
        gig: TOOL_RESULT_TEXT.gigNotFound,
        release: TOOL_RESULT_TEXT.releaseNotFound,
        notFound: TOOL_RESULT_TEXT.failed,
      }[saved.error];
      return { status: 'error', data: error };
    }
    return { status: 'ok', data: { saved: true, campaignId: saved.id, href: `${CAMPAIGN_ROUTE_PREFIX}/${saved.id}` } };
  },
});

export const addToCampaignTool = defineTool({
  name: 'add_to_campaign',
  kind: 'write',
  description: TOOL_DESCRIPTIONS.add_to_campaign,
  schema: z.object({
    campaign: z.string().trim().min(1).max(OUTREACH_LIMITS.campaignNameMaxLength).describe(F.campaign),
    contactIds: z.array(id).min(1).max(OUTREACH_LIMITS.addToCampaignMax).describe(F.contactIds),
  }),
  run: async (ctx, input) => {
    if (!roleAtLeast(ctx.role, 'member')) return { status: 'error', data: TOOL_RESULT_TEXT.notAllowed };
    const found = await findCampaign(ctx.bandId, input.campaign);
    if (!found.ok) return { status: 'error', data: found.error };
    const result = await addContactsToCampaign(ctx.bandId, found.campaign.id, input.contactIds);
    if (!result.ok) return { status: 'error', data: result.error === 'full' ? TOOL_RESULT_TEXT.campaignFull : TOOL_RESULT_TEXT.failed };
    return {
      status: 'ok',
      data: { added: result.added, skipped: result.skipped, campaign: found.campaign.name, href: `${CAMPAIGN_ROUTE_PREFIX}/${found.campaign.id}` },
    };
  },
});

export const saveOutreachDraftTool = defineTool({
  name: 'save_outreach_draft',
  kind: 'write',
  description: TOOL_DESCRIPTIONS.save_outreach_draft,
  schema: z.object({
    campaign: z.string().trim().min(1).max(OUTREACH_LIMITS.campaignNameMaxLength).describe(F.campaign),
    contactId: id.describe(F.contactId),
    kind: z.enum(['pitch', 'follow_up']).describe(F.draftKind),
    subject: z.string().trim().min(1).max(OUTREACH_LIMITS.subjectMaxLength).describe(F.subject),
    body: z.string().trim().min(1).max(OUTREACH_LIMITS.bodyMaxLength).describe(F.body),
  }),
  run: async (ctx, input) => {
    if (!roleAtLeast(ctx.role, 'member')) return { status: 'error', data: TOOL_RESULT_TEXT.notAllowed };
    const found = await findCampaign(ctx.bandId, input.campaign);
    if (!found.ok) return { status: 'error', data: found.error };
    const contact = await prisma.contact.findFirst({
      where: { id: input.contactId, bandId: ctx.bandId },
      select: { id: true, optedOut: true },
    });
    if (!contact) return { status: 'error', data: TOOL_RESULT_TEXT.contactIdNotFound };
    if (contact.optedOut) return { status: 'error', data: TOOL_RESULT_TEXT.contactOptedOut };
    const added = await addContactsToCampaign(ctx.bandId, found.campaign.id, [contact.id]);
    if (!added.ok) return { status: 'error', data: added.error === 'full' ? TOOL_RESULT_TEXT.campaignFull : TOOL_RESULT_TEXT.failed };
    const thread = await prisma.outreachThread.findFirst({
      where: { campaignId: found.campaign.id, contactId: contact.id },
      select: { id: true },
    });
    if (!thread) return { status: 'error', data: TOOL_RESULT_TEXT.failed };
    const saved = await saveDraft(
      ctx.bandId,
      ctx.userId,
      thread.id,
      { kind: input.kind, subject: input.subject, body: input.body },
      { aiDrafted: true },
    );
    if (!saved.ok) return { status: 'error', data: TOOL_RESULT_TEXT.failed };
    return { status: 'ok', data: { saved: true, campaign: found.campaign.name, href: threadHref(found.campaign.id, thread.id) } };
  },
});

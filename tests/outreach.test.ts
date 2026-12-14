import { describe, expect, it } from 'vitest';
import {
  CHAT_CONTEXT_LABELS,
  OUTREACH_PROMPT_LABELS,
  OUTREACH_TYPE_GUIDANCE,
  OUTREACH_WRITE_INSTRUCTIONS,
  TOOL_RESULT_TEXT,
} from '@config/ai_prompts';
import { VALIDATION_COPY } from '@config/copy';
import { FOLLOW_UP_RULES, LIST_SEPARATOR, OUTREACH_EMAIL, OUTREACH_LIMITS } from '@config/outreach';
import { linkablePages } from '@/lib/ai/pages';
import { parsePitch } from '@/lib/gigs/pitch';
import { parseCsv } from '@/lib/music/csv';
import { detectContactMapping, normalizeContactRows, resolveContactType } from '@/lib/outreach/contactImport';
import {
  addDays,
  buildMailto,
  emptyStageCounts,
  followUpState,
  newCampaignHref,
  nextFollowUp,
  pipelineNumbers,
  splitList,
  stageAfterSend,
} from '@/lib/outreach/outreach';
import { buildOutreachPrompt, type OutreachMaterial } from '@/lib/outreach/pitch';
import { renderOutreach } from '@/server/ai/chat/context';
import { PERSONAS } from '@/server/ai/chat/personas';
import { executeTool, getTool, needsConfirmation } from '@/server/ai/tools';
import { fromHeader } from '@/server/outreach/email';
import { stageSummary, type OutreachContext } from '@/server/outreach/queries';
import {
  campaignFormSchema,
  draftSchema,
  followUpDaySchema,
  outreachContactFormSchema,
  pitchRequestSchema,
} from '@/server/outreach/schema';

describe('outreach stages and follow-ups', () => {
  it('moves a thread forward when an email goes out, never back', () => {
    expect(stageAfterSend('to_pitch', 'pitch')).toBe('pitched');
    expect(stageAfterSend('pitched', 'pitch')).toBe('pitched');
    expect(stageAfterSend('pitched', 'follow_up')).toBe('followed_up');
    expect(stageAfterSend('to_pitch', 'follow_up')).toBe('followed_up');
    expect(stageAfterSend('replied', 'follow_up')).toBe('replied');
    expect(stageAfterSend('won', 'pitch')).toBe('won');
    expect(stageAfterSend('pitched', 'reply')).toBe('pitched');
  });

  it('sets the next reminder from the rules, and stops after the last follow-up', () => {
    expect(addDays('2026-12-28', 7)).toBe('2027-01-04');
    expect(nextFollowUp('pitch', 0, '2026-12-01')).toBe(addDays('2026-12-01', FOLLOW_UP_RULES.daysAfterPitch));
    expect(nextFollowUp('follow_up', 1, '2026-12-01')).toBe(addDays('2026-12-01', FOLLOW_UP_RULES.daysAfterFollowUp));
    expect(nextFollowUp('follow_up', FOLLOW_UP_RULES.maxFollowUps, '2026-12-01')).toBeNull();
    expect(nextFollowUp('reply', 0, '2026-12-01')).toBeNull();
  });

  it('says how urgent a reminder is', () => {
    const today = '2026-12-14';
    expect(followUpState(null, today)).toBeNull();
    expect(followUpState('2026-12-10', today)).toBe('overdue');
    expect(followUpState(today, today)).toBe('today');
    expect(followUpState(addDays(today, FOLLOW_UP_RULES.dueSoonDays), today)).toBe('soon');
    expect(followUpState(addDays(today, FOLLOW_UP_RULES.dueSoonDays + 1), today)).toBe('later');
  });

  it('counts the pipeline', () => {
    const counts = { ...emptyStageCounts(), to_pitch: 4, pitched: 3, followed_up: 1, replied: 1, won: 1, lost: 0 };
    expect(pipelineNumbers(counts)).toEqual({ total: 10, contacted: 6, answered: 2, won: 1, replyRate: 33 });
    expect(pipelineNumbers({ ...emptyStageCounts(), to_pitch: 2 }).replyRate).toBeNull();
    expect(stageSummary(counts)).toBe('4 to_pitch, 3 pitched, 1 followed_up, 1 replied, 1 won');
  });

  it('splits list fields and builds links', () => {
    expect(splitList(' indie, Shoegaze ,indie,, dream pop', ',', 10, 40)).toEqual(['indie', 'Shoegaze', 'dream pop']);
    expect(splitList('a,b,c', ',', 2, 40)).toEqual(['a', 'b']);
    expect(splitList('abcdef', ',', 2, 3)).toEqual(['abc']);
    expect(buildMailto('a@b.co', 'Hi & hello', 'Line 1\nLine 2')).toBe('mailto:a%40b.co?subject=Hi%20%26%20hello&body=Line%201%0ALine%202');
    expect(newCampaignHref('release', 'r1')).toBe('/promotion/direct?new=release%3Ar1');
  });
});

describe('contact import', () => {
  it('matches columns by name', () => {
    expect(detectContactMapping(['Full Name', 'E-mail', 'Publication', 'Category', 'City', 'Genres', 'Misc'])).toEqual({
      name: 'Full Name',
      email: 'E-mail',
      organization: 'Publication',
      type: 'Category',
      location: 'City',
      genres: 'Genres',
    });
  });

  it('reads contact types from free text, whole words only', () => {
    expect(resolveContactType('Press', 'other')).toBe('press');
    expect(resolveContactType('Playlist curator', 'other')).toBe('playlist');
    expect(resolveContactType('Music journalist', 'other')).toBe('press');
    expect(resolveContactType('College radio DJs', 'other')).toBe('radio');
    expect(resolveContactType('Promoters', 'other')).toBe('promoter');
    expect(resolveContactType('Talent buyer', 'other')).toBe('booker');
    expect(resolveContactType('something odd', 'blog')).toBe('blog');
    expect(resolveContactType('', 'reviewer')).toBe('reviewer');
  });

  it('keeps good rows and says why the rest were left out', () => {
    const csv = [
      'Name,Email,Type,Outlet,Genres,Website',
      'Jamie Rivera,jamie@example.com,Press,Indie Weekly,"indie, dream pop",https://example.com',
      ',,,Night Radio,,',
      ',,,,,',
      'Bad Email,not-an-email,,,,',
      'Dupe,JAMIE@example.com,,,,',
      'Existing,old@example.com,,,,',
      'No Site,,Blog,,,javascript:alert(1)',
    ].join('\n');
    const table = parseCsv(csv, 100);
    const result = normalizeContactRows(table, detectContactMapping(table.headers), {
      defaultType: 'reviewer',
      existingEmails: new Set(['old@example.com']),
    });
    expect(result.contacts.map((c) => c.name)).toEqual(['Jamie Rivera', 'Night Radio', 'No Site']);
    expect(result.contacts[0]).toMatchObject({ type: 'press', organization: 'Indie Weekly', genres: ['indie', 'dream pop'], website: 'https://example.com' });
    expect(result.contacts[1]).toMatchObject({ type: 'reviewer', organization: null, email: null });
    expect(result.contacts[2]).toMatchObject({ type: 'blog', website: null });
    expect(result.skipped).toEqual([
      { row: 3, reason: 'noName' },
      { row: 4, reason: 'badEmail' },
      { row: 5, reason: 'duplicate' },
      { row: 6, reason: 'duplicate' },
    ]);
  });
});

describe('outreach forms', () => {
  const contact = {
    type: 'press',
    name: 'Jamie',
    organization: '',
    email: '',
    phone: '',
    website: '',
    location: 'Austin',
    genres: 'indie, Indie, shoegaze',
    tags: '',
    notes: '',
    optedOut: 'on',
  };

  it('reads the contact form with list fields and do-not-contact', () => {
    const parsed = outreachContactFormSchema.parse(contact);
    expect(parsed).toMatchObject({ genres: ['indie', 'shoegaze'], tags: [], optedOut: true, location: 'Austin', email: null });
    expect(outreachContactFormSchema.parse({ ...contact, optedOut: '' }).optedOut).toBe(false);
    const many = Array.from({ length: OUTREACH_LIMITS.genresMax + 3 }, (_, i) => `g${i}`).join(LIST_SEPARATOR);
    expect(outreachContactFormSchema.parse({ ...contact, genres: many }).genres).toHaveLength(OUTREACH_LIMITS.genresMax);
    expect(outreachContactFormSchema.safeParse({ ...contact, email: 'nope' }).success).toBe(false);
  });

  it('keeps only the link that matches the campaign goal, and checks dates', () => {
    const base = { name: 'Spring single', goal: 'release', releaseId: 'r1', gigId: 'g1', brief: '', startDate: '', endDate: '' };
    expect(campaignFormSchema.parse(base)).toMatchObject({ releaseId: 'r1', gigId: null, brief: null, startDate: null });
    expect(campaignFormSchema.parse({ ...base, goal: 'gig' })).toMatchObject({ releaseId: null, gigId: 'g1' });
    expect(campaignFormSchema.parse({ ...base, goal: 'general' })).toMatchObject({ releaseId: null, gigId: null });
    const backwards = campaignFormSchema.safeParse({ ...base, startDate: '2026-12-10', endDate: '2026-12-01' });
    expect(backwards.success).toBe(false);
    expect(backwards.error?.issues[0]?.message).toBe(VALIDATION_COPY.endBeforeStart);
    expect(campaignFormSchema.safeParse({ ...base, name: ' ' }).success).toBe(false);
  });

  it('checks drafts, AI requests, and follow-up days', () => {
    expect(draftSchema.safeParse({ kind: 'pitch', subject: 'Hi', body: 'Hello' }).success).toBe(true);
    expect(draftSchema.safeParse({ kind: 'reply', subject: 'Hi', body: 'Hello' }).success).toBe(false);
    expect(draftSchema.safeParse({ kind: 'pitch', subject: ' ', body: 'Hello' }).error?.issues[0]?.message).toBe(VALIDATION_COPY.subjectRequired);
    expect(pitchRequestSchema.safeParse({ kind: 'follow_up', notes: '' }).success).toBe(true);
    expect(followUpDaySchema.parse('')).toBeNull();
    expect(followUpDaySchema.parse('2026-12-20')).toBe('2026-12-20');
    expect(followUpDaySchema.safeParse('2026-02-30').success).toBe(false);
  });
});

describe('outreach pitch writer', () => {
  const material: OutreachMaterial = {
    kind: 'pitch',
    bandContext: 'Band: Night Delay',
    bandEmail: 'band@example.com',
    epkUrl: null,
    links: ['Spotify https://open.spotify.com/artist/x'],
    campaign: { name: 'Neon Rivers single', goal: 'release', brief: 'Out April 4.' },
    release: { title: 'Neon Rivers', type: 'single', date: '2027-04-04', tracks: ['Neon Rivers'], url: null },
    gig: null,
    contact: {
      name: 'Jamie',
      type: 'reviewer',
      typeLabel: 'Reviewer',
      organization: 'Indie Weekly',
      location: null,
      genres: ['indie'],
      notes: 'Liked our last EP',
    },
    music: { months: 12, streams: null, topTracks: [] },
    history: [],
    notes: '',
  };

  it('includes the facts, the approach for the contact type, and the instructions', () => {
    const prompt = buildOutreachPrompt(material);
    expect(prompt).toContain('Jamie (Reviewer, Indie Weekly)');
    expect(prompt).toContain(OUTREACH_TYPE_GUIDANCE.reviewer);
    expect(prompt).toContain(OUTREACH_PROMPT_LABELS.epkMissing);
    expect(prompt).toContain(OUTREACH_PROMPT_LABELS.noMusic);
    expect(prompt).toContain('Liked our last EP');
    expect(prompt).not.toContain(OUTREACH_PROMPT_LABELS.history);
    expect(prompt.endsWith(OUTREACH_WRITE_INSTRUCTIONS.pitch)).toBe(true);
  });

  it('adds earlier messages for a follow-up', () => {
    const prompt = buildOutreachPrompt({
      ...material,
      kind: 'follow_up',
      history: [{ kind: 'pitch', date: '2026-12-01', subject: 'New single', body: 'Hi Jamie' }],
    });
    expect(prompt).toContain(`### ${OUTREACH_PROMPT_LABELS.historyKind.pitch} (2026-12-01): New single`);
    expect(prompt.endsWith(OUTREACH_WRITE_INSTRUCTIONS.follow_up)).toBe(true);
    expect(parsePitch('Subject: New single\n\nHi Jamie,\nIt is out.')).toEqual({ subject: 'New single', body: 'Hi Jamie,\nIt is out.' });
  });
});

describe('outreach email', () => {
  it('cleans the From name', () => {
    expect(fromHeader('Night Delay', 'band@mail.example.com')).toBe('"Night Delay" <band@mail.example.com>');
    expect(fromHeader('Evil "Name" <x>\r\nBcc: a@b.c', 'a@b.co')).toBe('"Evil Name xBcc: a@b.c" <a@b.co>');
    expect(fromHeader(' "" ', 'a@b.co')).toBe(`"${OUTREACH_EMAIL.fromNameFallback}" <a@b.co>`);
  });
});

describe('outreach in the chat', () => {
  const ctx: OutreachContext = {
    contacts: 12,
    byType: [
      { type: 'press', count: 8 },
      { type: 'playlist', count: 4 },
    ],
    activeCampaigns: 1,
    campaigns: [{ id: 'c1', name: 'Neon Rivers', goal: 'release', counts: { ...emptyStageCounts(), to_pitch: 3, pitched: 2 } }],
    drafts: 2,
    scheduled: 0,
    failed: 1,
    sentRecently: 5,
    sentDays: 30,
    due: [{ threadId: 't1', contact: 'Jamie', campaign: 'Neon Rivers', followUpOn: '2026-12-10' }],
    dueCount: 1,
    emailOn: false,
  };

  it('summarizes contacts, campaigns, the queue, and follow-ups', () => {
    const text = renderOutreach(ctx);
    expect(text).toContain(`## ${CHAT_CONTEXT_LABELS.outreach}`);
    expect(text).toContain('8 press, 4 playlist');
    expect(text).toContain('Neon Rivers (release): 3 to_pitch, 2 pitched [id c1]');
    expect(text).toContain(CHAT_CONTEXT_LABELS.draftsWaiting(2));
    expect(text).toContain(CHAT_CONTEXT_LABELS.failedSends(1));
    expect(text).not.toContain(CHAT_CONTEXT_LABELS.scheduled(0));
    expect(text).toContain('- 2026-12-10: Jamie (Neon Rivers)');
    expect(text).toContain(CHAT_CONTEXT_LABELS.emailSending(false));
    const empty = renderOutreach({ ...ctx, contacts: 0, byType: [], activeCampaigns: 0, campaigns: [] });
    expect(empty).toContain(CHAT_CONTEXT_LABELS.outreachEmpty);
  });

  it('registers the tools; only writes need confirming, and the AI cannot send', () => {
    const reads = ['search_contacts', 'get_campaigns', 'get_campaign', 'get_outreach_facts'];
    const writes = ['add_contact', 'create_campaign', 'add_to_campaign', 'save_outreach_draft'];
    for (const name of [...reads, ...writes]) expect(getTool(name)).toBeDefined();
    for (const name of reads) expect(needsConfirmation(name)).toBe(false);
    for (const name of writes) expect(needsConfirmation(name)).toBe(true);
    const guide = PERSONAS.direct_promo!;
    expect(guide.slices).toContain('outreach');
    for (const name of guide.tools) expect(getTool(name)).toBeDefined();
    expect(guide.tools.some((t) => t.includes('send'))).toBe(false);
    expect(PERSONAS.band_manager!.tools).toContain('search_contacts');
    expect(PERSONAS.band_manager!.tools).not.toContain('save_outreach_draft');
  });

  it('keeps viewers from changing outreach and rejects bad input', async () => {
    const viewer = { bandId: 'b', userId: 'u', role: 'viewer' as const };
    const notAllowed = { status: 'error', data: TOOL_RESULT_TEXT.notAllowed };
    expect(await executeTool('add_contact', { type: 'press', name: 'Jamie' }, viewer)).toEqual(notAllowed);
    expect(await executeTool('create_campaign', { name: 'X', goal: 'general' }, viewer)).toEqual(notAllowed);
    expect(await executeTool('add_to_campaign', { campaign: 'X', contactIds: ['c1'] }, viewer)).toEqual(notAllowed);
    expect(
      await executeTool('save_outreach_draft', { campaign: 'X', contactId: 'c1', kind: 'pitch', subject: 'Hi', body: 'Hello' }, viewer),
    ).toEqual(notAllowed);
    const member = { ...viewer, role: 'member' as const };
    expect((await executeTool('add_contact', { type: 'fan', name: 'Jamie' }, member)).status).toBe('error');
    expect((await executeTool('add_to_campaign', { campaign: 'X', contactIds: [] }, member)).status).toBe('error');
    expect((await executeTool('save_outreach_draft', { campaign: 'X', contactId: 'c1', kind: 'reply', subject: 'a', body: 'b' }, member)).status).toBe('error');
  });

  it('can link to every Direct Promotion page', () => {
    const hrefs = linkablePages().map((p) => p.href);
    for (const href of ['/promotion/direct', '/promotion/direct/contacts', '/promotion/direct/follow-ups']) expect(hrefs).toContain(href);
  });
});

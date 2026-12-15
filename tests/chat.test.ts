import { describe, expect, it } from 'vitest';
import type { BetaContentBlock } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import {
  AI_BUDGET_CACHE_READ_WEIGHT,
  AI_BUDGET_WARNING_RATIO,
  AI_CHAT_LIMITS,
  MANAGER_NOTE_LIMITS,
} from '@config/ai';
import { CHAT_CONTEXT_LABELS, TOOL_RESULT_TEXT } from '@config/ai_prompts';
import { BUILT_THROUGH_PHASE, NAV_SECTIONS } from '@config/navigation';
import { parseEventLines, type ChatItem } from '@/lib/ai/chat';
import { applyEvent, mergeItems, pendingTools, startTurn } from '@/lib/ai/liveTurn';
import { comingSoonSections, linkablePages } from '@/lib/ai/pages';
import { computeCompleteness } from '@/lib/profile/completeness';
import { renderChatContext, type ChatContextData } from '@/server/ai/chat/context';
import {
  pendingToolUses,
  stripForStorage,
  toApiMessages,
  toChatItems,
  toolResultBlock,
  userText,
  type StoredRow,
} from '@/server/ai/chat/history';
import { threadTitle } from '@/server/ai/chat/run';
import { chatRequestSchema } from '@/server/ai/chat/schema';
import { apiToolsFor, executeTool, inputSchemaFor, getTool, needsConfirmation } from '@/server/ai/tools';
import { budgetStatus, budgetTokens, monthStart } from '@/server/ai/usage';

const text = (t: string) => ({ type: 'text', text: t });
const toolUse = (id: string, name: string, input: unknown = {}) => ({ type: 'tool_use', id, name, input });
const row = (id: string, role: 'user' | 'assistant', content: unknown[]): StoredRow => ({ id, role, content });
const ok = (id: string, data: unknown = 'x') => toolResultBlock(id, { status: 'ok', data });

describe('stripForStorage', () => {
  it('keeps text and tool calls, and drops thinking blocks', () => {
    const blocks = [
      { type: 'thinking', thinking: '', signature: 'sig' },
      { type: 'text', text: 'Hi', citations: null },
      { type: 'tool_use', id: 't1', name: 'list_media', input: { kind: 'photo' }, caller: { type: 'direct' } },
      { type: 'text', text: '' },
    ] as unknown as BetaContentBlock[];
    expect(stripForStorage(blocks)).toEqual([
      { type: 'text', text: 'Hi' },
      { type: 'tool_use', id: 't1', name: 'list_media', input: { kind: 'photo' } },
    ]);
  });
});

describe('toApiMessages', () => {
  it('merges consecutive same-role rows, keeping tool results first', () => {
    const rows = [
      row('1', 'user', [text('First')]),
      row('2', 'assistant', [toolUse('t1', 'save_manager_note')]),
      row('3', 'user', [toolResultBlock('t1', { status: 'skipped', data: TOOL_RESULT_TEXT.skipped }), text('Next')]),
      row('4', 'user', [text('Again')]),
    ];
    const messages = toApiMessages(rows, AI_CHAT_LIMITS.historyMaxChars);
    expect(messages.map((m) => m.role)).toEqual(['user', 'assistant', 'user']);
    const last = messages[2]!.content as { type: string }[];
    expect(last.map((b) => b.type)).toEqual(['tool_result', 'text', 'text']);
  });

  it('drops the oldest turns past the size limit and starts on a plain user message', () => {
    const long = 'x'.repeat(100);
    const rows = [
      row('1', 'user', [text(long)]),
      row('2', 'assistant', [toolUse('t1', 'list_media')]),
      row('3', 'user', [ok('t1', long)]),
      row('4', 'assistant', [text(long)]),
      row('5', 'user', [text('Latest')]),
    ];
    const messages = toApiMessages(rows, 150);
    expect(messages[0]!.role).toBe('user');
    expect(JSON.stringify(messages)).not.toContain('tool_result');
    expect(JSON.stringify(messages.at(-1))).toContain('Latest');
  });

  it('ignores malformed stored content', () => {
    expect(toApiMessages([row('1', 'user', [{ type: 'nope' }, 5, null])], 1000)).toEqual([]);
  });
});

describe('pendingToolUses / userText', () => {
  it('finds tool calls in a trailing assistant message only', () => {
    const rows = [row('1', 'user', [text('Hi')]), row('2', 'assistant', [text('Ok'), toolUse('t1', 'save_manager_note')])];
    expect(pendingToolUses(rows).map((t) => t.id)).toEqual(['t1']);
    expect(pendingToolUses([...rows, row('3', 'user', [ok('t1')])])).toEqual([]);
  });

  it('reads the text of a user message', () => {
    expect(userText([ok('t1'), text('Hello')])).toBe('Hello');
  });
});

describe('toChatItems', () => {
  it('attaches tool results to their calls and merges tool rounds into one bubble', () => {
    const rows = [
      row('1', 'user', [text('What is missing?')]),
      row('2', 'assistant', [toolUse('t1', 'get_profile_gaps')]),
      row('3', 'user', [ok('t1', { percent: 50 })]),
      row('4', 'assistant', [text('Add a logo.'), toolUse('t2', 'save_manager_note', { kind: 'goal', text: 'x' })]),
    ];
    const items = toChatItems(rows);
    expect(items.map((i) => i.kind)).toEqual(['user', 'assistant']);
    const parts = (items[1] as Extract<ChatItem, { kind: 'assistant' }>).parts;
    expect(parts[0]).toMatchObject({ type: 'tool', id: 't1', status: 'ok', data: { percent: 50 } });
    expect(parts[1]).toEqual({ type: 'text', text: 'Add a logo.' });
    expect(parts[2]).toMatchObject({ type: 'tool', id: 't2', status: 'pending' });
  });
});

describe('live turn', () => {
  const stored: ChatItem[] = [
    { kind: 'user', id: 'u1', text: 'Save it' },
    {
      kind: 'assistant',
      id: 'a1',
      parts: [{ type: 'tool', id: 't1', name: 'save_manager_note', input: {}, status: 'pending' }],
    },
  ];

  it('accumulates streamed text and tool calls', () => {
    let turn = startTurn('r1', 'Hello');
    turn = applyEvent(turn, { type: 'text', text: 'Hi ' });
    turn = applyEvent(turn, { type: 'text', text: 'there' });
    turn = applyEvent(turn, { type: 'tool_input', id: 't9', name: 'list_media', input: {}, status: 'running' });
    turn = applyEvent(turn, { type: 'tool_result', id: 't9', status: 'ok', data: [] });
    expect(turn.parts).toEqual([
      { type: 'text', text: 'Hi there' },
      { type: 'tool', id: 't9', name: 'list_media', input: {}, status: 'ok', data: [] },
    ]);
  });

  it('shows the live turn until the stored messages change, and applies resolved results', () => {
    const turn = applyEvent(startTurn('r2', null), { type: 'tool_result', id: 't1', status: 'ok', data: null });
    const merged = mergeItems(stored, 'r2', turn);
    expect(pendingTools(merged)).toEqual([]);
    expect(mergeItems(stored, 'r3', turn)).toBe(stored);
    expect(pendingTools(stored).map((p) => p.id)).toEqual(['t1']);
  });

  it('parses newline-delimited events and keeps a partial line', () => {
    const { events, rest } = parseEventLines('{"type":"text","text":"a"}\n{bad}\n{"type":"do');
    expect(events).toEqual([{ type: 'text', text: 'a' }]);
    expect(rest).toBe('{"type":"do');
  });
});

describe('budget', () => {
  it('counts cache reads at a reduced weight', () => {
    expect(budgetTokens({ inputTokens: 100, outputTokens: 50, cacheWriteTokens: 10, cacheReadTokens: 1000 })).toBe(
      Math.round(160 + 1000 * AI_BUDGET_CACHE_READ_WEIGHT),
    );
  });

  it('flags low and exhausted budgets', () => {
    expect(budgetStatus(AI_BUDGET_WARNING_RATIO * 100, 100)).toMatchObject({ low: true, exhausted: false });
    expect(budgetStatus(100, 100)).toMatchObject({ exhausted: true });
    expect(budgetStatus(0, 100)).toMatchObject({ low: false, exhausted: false });
  });

  it('starts the month on the 1st, UTC', () => {
    expect(monthStart(new Date('2026-12-09T15:00:00Z')).toISOString()).toBe('2026-12-01T00:00:00.000Z');
  });
});

describe('tools', () => {
  it('builds API definitions with object schemas', () => {
    const tools = apiToolsFor(['list_media', 'save_manager_note']) as { name: string; input_schema: { type: string } }[];
    expect(tools.map((t) => t.name)).toEqual(['list_media', 'save_manager_note']);
    for (const t of tools) expect(t.input_schema.type).toBe('object');
    expect(inputSchemaFor(getTool('list_media')!)).not.toHaveProperty('$schema');
  });

  it('asks for confirmation only before write tools', () => {
    expect(needsConfirmation('save_manager_note')).toBe(true);
    expect(needsConfirmation('list_media')).toBe(false);
    expect(needsConfirmation('link_to_page')).toBe(false);
  });

  it('rejects invalid input and unknown tools without throwing', async () => {
    const ctx = { bandId: 'b', userId: 'u', role: 'member' as const };
    const tooLong = 'x'.repeat(MANAGER_NOTE_LIMITS.textMaxLength + 1);
    expect((await executeTool('save_manager_note', { kind: 'goal', text: tooLong }, ctx)).status).toBe('error');
    expect((await executeTool('save_manager_note', { kind: 'wish', text: 'x' }, ctx)).status).toBe('error');
    expect(await executeTool('nope', {}, ctx)).toEqual({ status: 'error', data: TOOL_RESULT_TEXT.unknownTool });
  });

  it('links only to built pages', async () => {
    const ctx = { bandId: 'b', userId: 'u', role: 'viewer' as const };
    const result = await executeTool('link_to_page', { page: 'profile_media' }, ctx);
    expect(result).toMatchObject({ status: 'ok', data: { href: '/profile/media' } });
    // Every section is built since Phase 8, so an unknown page is the error case.
    expect((await executeTool('link_to_page', { page: 'mixing_desk' }, ctx)).status).toBe('error');
    expect(await executeTool('link_to_page', { page: 'social_calendar' }, ctx)).toMatchObject({ status: 'ok', data: { href: '/promotion/social/calendar' } });
    expect(await executeTool('link_to_page', { page: 'settings_band' }, ctx)).toMatchObject({ status: 'ok', data: { href: '/settings/band' } });
    const ids = linkablePages().map((p) => p.id);
    for (const s of NAV_SECTIONS.filter((n) => n.plannedPhase > BUILT_THROUGH_PHASE)) expect(ids).not.toContain(s.id);
    expect(comingSoonSections().length).toBe(NAV_SECTIONS.filter((n) => n.plannedPhase > BUILT_THROUGH_PHASE).length);
  });
});

describe('chat context', () => {
  const data: ChatContextData = {
    today: '2026-12-09',
    band: {
      name: 'Night Delay',
      tagline: null,
      genres: ['synth-pop'],
      location: 'Portland',
      formedYear: null,
      influences: null,
      goals: 'Tour the west coast',
      bioShort: null,
      bioLong: null,
      members: [],
    },
    contactEmail: null,
    links: { spotify: 'https://open.spotify.com/artist/x' },
    epkPublished: false,
    completeness: computeCompleteness({
      tagline: null,
      bioShort: null,
      bioLong: null,
      genres: ['synth-pop'],
      location: 'Portland',
      influences: null,
      goals: 'Tour the west coast',
      contactEmail: null,
      links: {},
      memberCount: 0,
      photoCount: 0,
      logoCount: 0,
    }),
    mediaCounts: [{ kind: 'photo', count: 3, inEpk: 1 }],
    notes: [{ kind: 'goal', text: 'Release an EP in spring.', date: '2026-12-01' }],
  };

  it('includes the band facts, media, notes, and app pages', () => {
    const textOut = renderChatContext(data, ['profile', 'media', 'notes', 'app']);
    expect(textOut).toContain('2026-12-09');
    expect(textOut).toContain('Tour the west coast');
    expect(textOut).toContain('Spotify https://open.spotify.com/artist/x');
    expect(textOut).toContain('photo: 3 (1');
    expect(textOut).toContain('Release an EP in spring.');
    expect(textOut).toContain(CHAT_CONTEXT_LABELS.comingSoon);
  });

  it('includes only the requested slices', () => {
    const textOut = renderChatContext(data, ['notes']);
    expect(textOut).not.toContain('Portland');
    expect(textOut).toContain('Release an EP in spring.');
  });
});

describe('chat requests', () => {
  it('validates the body', () => {
    const base = { bandId: 'b1', section: 'band_manager', threadId: null };
    expect(chatRequestSchema.safeParse({ ...base, input: { type: 'message', text: 'Hi' } }).success).toBe(true);
    expect(chatRequestSchema.safeParse({ ...base, input: { type: 'message', text: '   ' } }).success).toBe(false);
    expect(
      chatRequestSchema.safeParse({ ...base, input: { type: 'message', text: 'x'.repeat(AI_CHAT_LIMITS.messageMaxChars + 1) } })
        .success,
    ).toBe(false);
    expect(chatRequestSchema.safeParse({ ...base, section: 'other', input: { type: 'retry' } }).success).toBe(false);
    expect(chatRequestSchema.safeParse({ ...base, input: { type: 'confirm', decisions: { t1: true } } }).success).toBe(true);
  });

  it('makes one-line thread titles of bounded length', () => {
    expect(threadTitle('  Plan\n our   tour ')).toBe('Plan our tour');
    expect(threadTitle('x'.repeat(200)).length).toBe(AI_CHAT_LIMITS.titleMaxChars);
  });
});

import type { BetaContentBlock, BetaMessageParam } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import type { ChatItem, ChatPart, StoredToolResult } from '@/lib/ai/chat';

// Pure helpers for stored chat messages. No database or SDK calls, so they are unit-tested directly.

/** The content blocks we store. Thinking blocks are never stored (see stripForStorage). */
export type StoredBlock =
  | { type: 'text'; text: string }
  | { type: 'tool_use'; id: string; name: string; input: unknown }
  | { type: 'tool_result'; tool_use_id: string; content: string; is_error?: boolean };

export type StoredRow = { id: string; role: 'user' | 'assistant'; content: unknown };

export type PendingToolUse = { id: string; name: string; input: unknown };

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

/** Reads a row's JSON content defensively: unknown or malformed blocks are dropped. */
export function readBlocks(content: unknown): StoredBlock[] {
  if (!Array.isArray(content)) return [];
  return content.flatMap((b): StoredBlock[] => {
    if (!isRecord(b)) return [];
    if (b.type === 'text' && typeof b.text === 'string') return [{ type: 'text', text: b.text }];
    if (b.type === 'tool_use' && typeof b.id === 'string' && typeof b.name === 'string') {
      return [{ type: 'tool_use', id: b.id, name: b.name, input: b.input ?? {} }];
    }
    if (b.type === 'tool_result' && typeof b.tool_use_id === 'string' && typeof b.content === 'string') {
      return [
        { type: 'tool_result', tool_use_id: b.tool_use_id, content: b.content, ...(b.is_error ? { is_error: true } : {}) },
      ];
    }
    return [];
  });
}

/**
 * The parts of a response we keep. Thinking blocks are left out on purpose: the band context in the
 * system prompt changes between turns, and a replayed thinking block is only valid with the exact
 * prefix that produced it. Without them, the model simply answers without its earlier reasoning.
 */
export function stripForStorage(blocks: readonly BetaContentBlock[]): StoredBlock[] {
  return blocks.flatMap((b): StoredBlock[] => {
    if (b.type === 'text' && b.text) return [{ type: 'text', text: b.text }];
    if (b.type === 'tool_use') return [{ type: 'tool_use', id: b.id, name: b.name, input: b.input }];
    return [];
  });
}

export function toolResultBlock(toolUseId: string, result: StoredToolResult): StoredBlock {
  return {
    type: 'tool_result',
    tool_use_id: toolUseId,
    content: JSON.stringify(result),
    ...(result.status === 'error' ? { is_error: true } : {}),
  };
}

export function parseToolResult(content: string): StoredToolResult {
  try {
    const parsed: unknown = JSON.parse(content);
    if (isRecord(parsed) && typeof parsed.status === 'string') return parsed as StoredToolResult;
  } catch {
    // Fall through.
  }
  return { status: 'ok', data: content };
}

const blockChars = (b: StoredBlock): number =>
  b.type === 'text' ? b.text.length : b.type === 'tool_result' ? b.content.length : JSON.stringify(b.input).length;

const startsCleanly = (m: { role: string; blocks: StoredBlock[] }) =>
  m.role === 'user' && m.blocks.every((b) => b.type !== 'tool_result');

/**
 * Stored rows → API messages. Consecutive same-role rows are merged (e.g. a user message that
 * got no reply because of an error, followed by another). When the history is longer than
 * `maxChars`, the oldest messages are dropped, and the result always starts with a plain user
 * message so no tool_result is left without its tool_use.
 */
export function toApiMessages(rows: readonly StoredRow[], maxChars: number): BetaMessageParam[] {
  const merged: { role: 'user' | 'assistant'; blocks: StoredBlock[] }[] = [];
  for (const row of rows) {
    const blocks = readBlocks(row.content);
    if (blocks.length === 0) continue;
    const last = merged.at(-1);
    if (last && last.role === row.role) {
      // tool_result blocks must come first in a user message.
      last.blocks =
        row.role === 'user'
          ? [...last.blocks, ...blocks].sort((a, b) => Number(b.type === 'tool_result') - Number(a.type === 'tool_result'))
          : [...last.blocks, ...blocks];
    } else {
      merged.push({ role: row.role, blocks });
    }
  }

  let total = merged.reduce((sum, m) => sum + m.blocks.reduce((s, b) => s + blockChars(b), 0), 0);
  let start = 0;
  while (start < merged.length - 1 && total > maxChars) {
    total -= merged[start]!.blocks.reduce((s, b) => s + blockChars(b), 0);
    start++;
  }
  while (start < merged.length - 1 && !startsCleanly(merged[start]!)) start++;

  return merged.slice(start).map((m) => ({ role: m.role, content: m.blocks }) as BetaMessageParam);
}

/** Tool calls in the last message that have no result yet (the conversation is waiting on them). */
export function pendingToolUses(rows: readonly StoredRow[]): PendingToolUse[] {
  const last = rows.at(-1);
  if (!last || last.role !== 'assistant') return [];
  return readBlocks(last.content).flatMap((b) =>
    b.type === 'tool_use' ? [{ id: b.id, name: b.name, input: b.input }] : [],
  );
}

/** Text of a user message (for restoring the input box after a refusal). */
export function userText(content: unknown): string {
  return readBlocks(content)
    .flatMap((b) => (b.type === 'text' ? [b.text] : []))
    .join('\n');
}

/**
 * Stored rows → chat bubbles. Tool results (stored as user rows) attach to their tool call
 * instead of showing as messages; assistant rows separated only by tool results merge into
 * one bubble. A trailing tool call with no result is `pending`.
 */
export function toChatItems(rows: readonly StoredRow[]): ChatItem[] {
  const results = new Map<string, StoredToolResult>();
  for (const row of rows) {
    for (const b of readBlocks(row.content)) {
      if (b.type === 'tool_result') results.set(b.tool_use_id, parseToolResult(b.content));
    }
  }

  const items: ChatItem[] = [];
  for (const row of rows) {
    const blocks = readBlocks(row.content);
    if (row.role === 'user') {
      const text = blocks.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('\n');
      if (text) items.push({ kind: 'user', id: row.id, text });
      continue;
    }
    const parts: ChatPart[] = blocks.map((b): ChatPart => {
      if (b.type === 'tool_use') {
        const result = results.get(b.id);
        return result
          ? { type: 'tool', id: b.id, name: b.name, input: b.input, status: result.status, data: result.data }
          : { type: 'tool', id: b.id, name: b.name, input: b.input, status: 'pending' };
      }
      return { type: 'text', text: b.type === 'text' ? b.text : '' };
    });
    const last = items.at(-1);
    if (last?.kind === 'assistant') last.parts.push(...parts);
    else items.push({ kind: 'assistant', id: row.id, parts });
  }
  return items;
}
